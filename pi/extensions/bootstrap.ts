/**
 * Runtime lifecycle + Pi-session identity for the managed browser tools.
 *
 * This module only speaks the frozen HTTP v1 contract to the paired runtime
 * (`@tom-cat/pi-browser-runtime`, default 127.0.0.1:19989); it never imports
 * runtime JS. The runtime process, its wire contract, and its packaging are
 * owned elsewhere — see docs/exec/browser-runtime-contract.md — so this file
 * stays small: resolve identity, probe, launch once when local, release.
 */

import child_process from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import url from "node:url";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { BrowserCapabilities } from "@tom-cat/pi-browser-runtime/browser-protocol";
import {
  BrowserRuntimeClient,
  resolveRuntimeConfig,
  RuntimeRequestError,
  type RuntimeClientConfig,
} from "./runtime-client.ts";

// Cached state describes the shared runtime *process*, never a Pi session.
// It is re-resolved after reset() so a changed environment or a died daemon
// on the next tool use is honored (see reset() callers in index.ts run()).
let clientRef: BrowserRuntimeClient | null = null;
let capabilities: BrowserCapabilities | null = null;
// Deduplicate concurrent first-use launches per runtime endpoint (Pi runs tools in parallel).
const inflightStarts = new Map<string, Promise<BrowserCapabilities>>();
let generation = 0;

export const CAPABILITIES_PROBE_TIMEOUT_MS = 3000;
export const DEFAULT_RUNTIME_START_TIMEOUT_MS = 8000;

/** Allow local runtime auto-launch unless PI_BROWSER_AUTOSTART is explicitly off. */
export function browserAutoStartEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.PI_BROWSER_AUTOSTART ?? "").trim().toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "off" && raw !== "no";
}

export function getClient(): BrowserRuntimeClient {
  if (!clientRef) clientRef = new BrowserRuntimeClient(resolveRuntimeConfig());
  return clientRef;
}

export function boundCapabilities(): BrowserCapabilities | null {
  return capabilities;
}

/**
 * Drop memoized client/capabilities after a runtime-unreachable failure so the
 * next call re-resolves env and re-probes. An in-flight launch stays deduplicated
 * across all sessions; a generation bump stops its stale result from repopulating
 * this cache after a reset.
 */
export function reset(): void {
  generation++;
  clientRef = null;
  capabilities = null;
}

/**
 * Full Pi session UUID for the active session, read fresh every call. Throws
 * when there is no started session so a browser tool fails loudly rather than
 * binding to a stale or empty id.
 */
export function sessionId(ctx: ExtensionContext): string {
  const id = ctx.sessionManager?.getSessionId?.();
  if (!id) {
    throw new Error("no active Pi session id; the browser tools require a started session");
  }
  return id;
}

/**
 * Ensure the paired managed runtime is reachable, launching it once if needed.
 * Returns the negotiated capabilities. Concurrent callers share one launch, so
 * the launch promise is NOT bound to any single caller's signal — a caller that
 * cancels races the shared launch and bails for itself without killing the
 * daemon start other callers are still awaiting.
 */
export async function ensureRuntime(signal?: AbortSignal): Promise<BrowserCapabilities> {
  if (capabilities) return capabilities;
  const clientConfig = getClient().config;
  const key = `${clientConfig.baseUrl}\n${clientConfig.token ?? ""}`;
  let shared = inflightStarts.get(key);
  if (!shared) {
    let tracked: Promise<BrowserCapabilities>;
    tracked = doEnsureRuntime().finally(() => {
      if (inflightStarts.get(key) === tracked) inflightStarts.delete(key);
    });
    inflightStarts.set(key, tracked);
    shared = tracked;
  }
  if (!signal) return shared;
  // Race the shared launch against this caller's cancellation. The abort listener
  // is always removed once the race settles (either the launch won or the signal
  // fired) so it never leaks on the shared, long-lived signal object.
  const controller = new AbortController();
  try {
    return await Promise.race([shared, abortRace(signal, controller.signal)]);
  } finally {
    controller.abort();
  }
}

/**
 * Reject as soon as `signal` aborts; resolves never. `cleanup` (aborted by the
 * caller once the race is decided) removes the listener so it does not linger on
 * the shared signal.
 */
function abortRace(signal: AbortSignal, cleanup: AbortSignal): Promise<never> {
  if (signal.aborted) return Promise.reject(new Error("browser runtime launch cancelled"));
  return new Promise<never>((_resolve, reject) => {
    const onAbort = (): void => {
      reject(new Error("browser runtime launch cancelled"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    cleanup.addEventListener(
      "abort",
      () => {
        signal.removeEventListener("abort", onAbort);
      },
      { once: true },
    );
  });
}

async function doEnsureRuntime(): Promise<BrowserCapabilities> {
  const startGeneration = generation;
  const client = getClient();
  const existing = await probeCapabilities(client);
  if (existing) {
    if (generation === startGeneration) capabilities = existing;
    return existing;
  }
  // Port is free. Only launch a runtime we own on a loopback address; a remote
  // PI_BROWSER_HOST is someone else's process and must never be spawned here.
  assertCanAutoLaunchRuntime({ config: client.config });
  await launchRuntime(client.config);
  const started = await waitForRuntime(client);
  if (generation === startGeneration) capabilities = started;
  return started;
}

/**
 * Probe the runtime once. Returns capabilities if a managed runtime answers, or
 * null ONLY when the port is genuinely free (connection refused). A timeout,
 * a token-protected (401), or a non-managed listener is a hard error — we must
 * never launch over, nor replace, a process we do not own. Equating a timeout
 * with a free port would risk double-spawning onto a slow-but-live runtime.
 */
export async function probeCapabilities(client: BrowserRuntimeClient): Promise<BrowserCapabilities | null> {
  try {
    return await client.getCapabilities();
  } catch (e) {
    if (!(e instanceof RuntimeRequestError)) throw e;
    if (e.category === "runtime-unreachable") {
      return null;
    }
    if (e.category === "timeout") {
      throw new Error(
        `${client.config.baseUrl} did not answer capabilities in time; refusing to launch a second runtime over a possibly-live one — retry, or free/point PI_BROWSER_PORT`,
        { cause: e },
      );
    }
    if (e.category === "unauthorized") {
      throw new Error(
        `the browser runtime at ${client.config.baseUrl} rejected auth (401); set a matching PI_BROWSER_TOKEN — refusing to replace a token-protected process`,
        { cause: e },
      );
    }
    throw new Error(
      `${client.config.baseUrl} is answering but is not a managed browser runtime (${e.category}); refusing to replace it — free the port or set PI_BROWSER_PORT`,
      { cause: e },
    );
  }
}

/** Loopback http baseUrl means the runtime is (or should be) local to this machine. */
export function isLocalRuntimeBaseUrl(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "http:") return false;
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (host === "localhost" || host === "::1" || host === "0:0:0:0:0:0:0:1") return true;
    const parts = host.split(".");
    return (
      parts.length === 4 &&
      parts[0] === "127" &&
      parts.every((part) => {
      return /^\d{1,3}$/.test(part) && Number(part) <= 255;
    })
    );
  } catch {
    return false;
  }
}

function isLocalRuntime(config: RuntimeClientConfig): boolean {
  return isLocalRuntimeBaseUrl(config.baseUrl);
}

/** Pure guard: only a loopback http runtime may be auto-launched locally. */
export function assertCanAutoLaunchRuntime({ config }: { config: RuntimeClientConfig }): void {
  if (!isLocalRuntime(config)) {
    throw new Error(
      `no browser runtime reachable at ${config.baseUrl}; it points at a remote host, so it must be started there (this extension only launches a local runtime)`,
    );
  }
}

/**
 * Pass the exact bare bind host and port from the probed baseUrl to the spawned
 * runtime, so a full `http://host:port` PI_BROWSER_HOST never diverges from the
 * runtime's PI_BROWSER_PORT default.
 */
export function resolveRuntimeLaunchEnv({ baseUrl, env }: { baseUrl: string; env: NodeJS.ProcessEnv }): NodeJS.ProcessEnv {
  const url = new URL(baseUrl);
  const bindHost = url.hostname.replace(/^\[|\]$/g, "");
  const port = Number(url.port || (url.protocol === "https:" ? "443" : "80"));
  return { ...env, PI_BROWSER_HOST: bindHost, PI_BROWSER_PORT: String(port) };
}

/**
 * Resolve how to launch the runtime. PI_BROWSER_RUNTIME_PATH (a runtime-cli
 * entry) wins — run through node, or tsx for a TypeScript source entry in dev
 * worktrees. Otherwise prefer a self-contained runtime bundled next to the Pi
 * package (`runtime/bin-runtime.js` under packageRoot), then the companion
 * `pi-browser-runtime` bin from the installed @tom-cat/pi-browser-runtime
 * package via import.meta.resolve (no PATH lookup). The PATH
 * `pi-browser-runtime` executable is a last resort. `npx playwriter@latest`
 * is intentionally never used.
 */
export function resolveRuntimeEntry(env: NodeJS.ProcessEnv = process.env): { command: string; args: string[] } {
  return resolveRuntimeEntryFromDir({
    env,
    packageRoot: path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), ".."),
  });
}

export function resolveRuntimeEntryFromDir({
  env,
  packageRoot,
}: {
  env: NodeJS.ProcessEnv;
  packageRoot: string;
}): { command: string; args: string[] } {
  const explicit = env.PI_BROWSER_RUNTIME_PATH;
  if (explicit) {
    const isTypeScript = /\.(ts|mts|cts)$/.test(explicit);
    if (!isTypeScript) return { command: process.execPath, args: [explicit] };
    return { command: process.execPath, args: [resolveTsxCliEntry(explicit), explicit] };
  }
  const bundled = resolveBundledRuntimeBin({ packageRoot });
  if (bundled) {
    return { command: process.execPath, args: [bundled] };
  }
  const packaged = resolvePackagedRuntimeBin();
  if (packaged) {
    return { command: process.execPath, args: [packaged] };
  }
  return { command: "pi-browser-runtime", args: [] };
}

export function resolveBundledRuntimeBin({ packageRoot }: { packageRoot: string }): string | null {
  const candidate = path.join(packageRoot, "runtime", "bin-runtime.js");
  return fs.existsSync(candidate) ? candidate : null;
}

/**
 * Locate the runtime package's bin-runtime.js without importing runtime code.
 * import.meta.resolve on the ("./package.json") export gives us the package
 * root; the bin map then names the launcher script. Returns null if the package
 * is not installed in a resolvable location.
 */
function resolveTsxCliEntry(explicitEntry: string): string {
  const resolvers = [createRequire(path.resolve(explicitEntry)), createRequire(import.meta.url)];
  for (const requireFrom of resolvers) {
    try {
      return requireFrom.resolve("tsx/cli");
    } catch {
      // Try the next resolver base.
    }
  }
  throw new Error(
    `PI_BROWSER_RUNTIME_PATH=${explicitEntry} is a TypeScript entry but tsx could not be resolved from the target checkout or the Pi package; point to the built bin-runtime.js instead`,
  );
}

function resolvePackagedRuntimeBin(): string | null {
  try {
    const pkgUrl = import.meta.resolve("@tom-cat/pi-browser-runtime/package.json");
    const pkgPath = url.fileURLToPath(pkgUrl);
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { bin?: Record<string, string> | string };
    const binRel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.["pi-browser-runtime"];
    if (!binRel) return null;
    return url.fileURLToPath(new URL(binRel, pkgUrl));
  } catch {
    return null;
  }
}

/** Spawn the runtime detached so it outlives this tool call; never blocks on it. */
async function launchRuntime(config: RuntimeClientConfig): Promise<void> {
  if (!browserAutoStartEnabled()) {
    throw new Error(
      `no browser runtime reachable at ${config.baseUrl} and runtime auto-launch is disabled (PI_BROWSER_AUTOSTART); start pi-browser-runtime manually`,
    );
  }
  const entry = resolveRuntimeEntry();
  try {
    const child = child_process.spawn(entry.command, entry.args, {
      detached: true,
      stdio: "ignore",
      env: resolveRuntimeLaunchEnv({ baseUrl: config.baseUrl, env: process.env }),
    });
    child.unref();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        child.off("error", onError);
        child.on("error", () => {});
        resolve();
      }, 50);
      const onError = (err: Error) => {
        clearTimeout(timer);
        reject(err);
      };
      child.once("error", onError);
    });
  } catch (e) {
    const hint =
      entry.command === "pi-browser-runtime"
        ? "install @tom-cat/pi-browser-runtime (it provides the `pi-browser-runtime` bin), or set PI_BROWSER_RUNTIME_PATH to a bundled runtime/bin-runtime.js or built runtime-cli entry path"
        : `check PI_BROWSER_RUNTIME_PATH=${process.env.PI_BROWSER_RUNTIME_PATH ?? "(unset)"}`;
    throw new Error(`could not launch the browser runtime (${entry.command}) at ${config.baseUrl}: ${String(e)}; ${hint}`, {
      cause: e,
    });
  }
}

/** Poll the runtime until it answers capabilities, or fail with a clear timeout. */
async function waitForRuntime(
  client: BrowserRuntimeClient,
  timeoutMs = DEFAULT_RUNTIME_START_TIMEOUT_MS,
): Promise<BrowserCapabilities> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200));
    const remainingMs = Math.max(1, deadline - Date.now());
    try {
      return await client.getCapabilities({ timeoutMs: Math.min(CAPABILITIES_PROBE_TIMEOUT_MS, remainingMs) });
    } catch (e) {
      lastError = e;
      if (e instanceof RuntimeRequestError && (e.category === "unauthorized" || e.category === "protocol")) {
        throw new Error(`browser runtime came up but is not usable (${e.category})`, { cause: e });
      }
    }
  }
  throw new Error(
    `browser runtime did not become reachable at ${client.config.baseUrl} within ${timeoutMs}ms (${String(lastError)})`,
    { cause: lastError },
  );
}

/**
 * Release this session's runtime workers/CDP clients. This is the ONLY thing
 * session_shutdown does — it frees workers but never deletes groups/tabs or
 * touches persistent ownership, and never stops the shared runtime. Scoped to
 * this Pi session by its own sessionId; best-effort.
 */
export async function releaseSession(ctx: ExtensionContext, requestId: string): Promise<void> {
  if (!capabilities) return; // runtime never started for this session
  try {
    await getClient().request({
      requestId,
      sessionId: sessionId(ctx),
      operation: { kind: "session.release" },
      timeoutMs: 5000,
    });
  } catch {
    // Advisory: the runtime may already have dropped the session.
  }
}
