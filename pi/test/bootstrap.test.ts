/**
 * Lifecycle tests for bootstrap.ts against a real local HTTP server. We exercise
 * identity resolution, probe semantics (free vs timeout vs unauthorized vs
 * foreign), reset(), local-vs-remote launch guard, and session.release wiring —
 * WITHOUT ever spawning a real runtime or Chrome. Launch is verified only via
 * resolveRuntimeEntry (pure) and the remote guard.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as bootstrap from "../extensions/bootstrap.ts";
import { BrowserRuntimeClient } from "../extensions/runtime-client.ts";
import { startResettingServer, startTestServer, validCapabilities, type TestServer } from "./test-server.ts";

let server: TestServer;
const savedEnv = { ...process.env };
const tempDirs: string[] = [];

function makeTempPackageRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-bootstrap-test-"));
  tempDirs.push(dir);
  return dir;
}

beforeEach(async () => {
  server = await startTestServer();
  bootstrap.reset();
});
afterEach(async () => {
  await server.close();
  process.env = { ...savedEnv };
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  bootstrap.reset();
});

function makeCtx(sessionId: string | undefined = "11111111-2222-3333-4444-555555555555") {
  return { sessionManager: { getSessionId: () => sessionId }, cwd: "/tmp" } as never;
}

function clientFor(s: TestServer): BrowserRuntimeClient {
  return new BrowserRuntimeClient({ baseUrl: s.baseUrl });
}

describe("sessionId", () => {
  it("returns the full session UUID read fresh each call", () => {
    expect(bootstrap.sessionId(makeCtx("uuid-abc"))).toBe("uuid-abc");
  });
  it("throws loudly when there is no active session", () => {
    const ctx = { sessionManager: { getSessionId: () => undefined }, cwd: "/tmp" } as never;
    expect(() => bootstrap.sessionId(ctx)).toThrow(/no active Pi session/);
  });
});

describe("probeCapabilities", () => {
  it("returns capabilities when a managed runtime answers", async () => {
    server.setHandler(() => ({ json: validCapabilities }));
    await expect(bootstrap.probeCapabilities(clientFor(server))).resolves.toEqual(validCapabilities);
  });
  it("returns null when the port is genuinely closed", async () => {
    const closed = await startResettingServer();
    await closed.close();
    const port = Number(new URL(closed.baseUrl).port);
    const dead = new BrowserRuntimeClient({ baseUrl: `http://127.0.0.1:${port}` });
    await expect(bootstrap.probeCapabilities(dead)).resolves.toBeNull();
  });

  it("treats a 401 as a hard error (never replace a token-protected process)", async () => {
    server.setHandler(() => ({ status: 401, json: {} }));
    await expect(bootstrap.probeCapabilities(clientFor(server))).rejects.toThrow(/rejected auth/);
  });
  it("treats a non-managed listener as a hard error", async () => {
    server.setHandler(() => ({ json: { hello: "not a runtime" } }));
    await expect(bootstrap.probeCapabilities(clientFor(server))).rejects.toThrow(/not a managed browser runtime/);
  });
});

describe("local runtime detection and launch env", () => {
  it("treats IPv4 loopback range as local, but not 127.* DNS names or https URLs", () => {
    expect(bootstrap.isLocalRuntimeBaseUrl("http://127.0.0.1:19989")).toBe(true);
    expect(bootstrap.isLocalRuntimeBaseUrl("http://127.0.0.2:21000")).toBe(true);
    expect(bootstrap.isLocalRuntimeBaseUrl("http://localhost:21000")).toBe(true);
    expect(bootstrap.isLocalRuntimeBaseUrl("http://[::1]:21000")).toBe(true);
    expect(bootstrap.isLocalRuntimeBaseUrl("http://127.evil.com:21000")).toBe(false);
    expect(bootstrap.isLocalRuntimeBaseUrl("https://127.0.0.1:21000")).toBe(false);
    expect(bootstrap.isLocalRuntimeBaseUrl("http://10.0.0.5:21000")).toBe(false);
  });

  it("passes the exact bare bind host and URL port to a spawned local runtime", () => {
    const env = bootstrap.resolveRuntimeLaunchEnv({
      baseUrl: "http://127.0.0.1:21000",
      env: {
        PATH: "/usr/bin",
        PI_BROWSER_HOST: "http://127.0.0.1:21000",
      },
    });
    expect(env.PATH).toBe("/usr/bin");
    expect(env.PI_BROWSER_HOST).toBe("127.0.0.1");
    expect(env.PI_BROWSER_PORT).toBe("21000");

    const ipv6 = bootstrap.resolveRuntimeLaunchEnv({ baseUrl: "http://[::1]:21001", env: {} });
    expect(ipv6.PI_BROWSER_HOST).toBe("::1");
    expect(ipv6.PI_BROWSER_PORT).toBe("21001");
  });
});

describe("resolveRuntimeEntry", () => {
  it("runs a .ts PI_BROWSER_RUNTIME_PATH through a resolved tsx CLI entry, not PATH", () => {
    const entry = bootstrap.resolveRuntimeEntry({ PI_BROWSER_RUNTIME_PATH: "/abs/runtime-cli.ts" });
    expect(entry.command).toBe(process.execPath);
    expect(entry.args[1]).toBe("/abs/runtime-cli.ts");
    expect(entry.args[0]).toMatch(/cli\.mjs$/);
    expect(fs.existsSync(entry.args[0])).toBe(true);
  });
  it("runs a .js PI_BROWSER_RUNTIME_PATH through node", () => {
    const entry = bootstrap.resolveRuntimeEntry({ PI_BROWSER_RUNTIME_PATH: "/abs/runtime-cli.js" });
    expect(entry.command).toBe(process.execPath);
    expect(entry.args).toEqual(["/abs/runtime-cli.js"]);
  });
  it("never falls back to npx (uses packaged bin or the pi-browser-runtime executable)", () => {
    const entry = bootstrap.resolveRuntimeEntry({});
    expect(entry.command).not.toBe("npx");
    // Either the packaged bin resolved (node + a path) or the PATH executable.
    if (entry.command === "pi-browser-runtime") {
      expect(entry.args).toEqual([]);
    } else {
      expect(entry.command).toBe(process.execPath);
      expect(entry.args[0]).toMatch(/pi-browser-runtime|bin-runtime/);
    }
  });
});

describe("resolveRuntimeEntryFromDir", () => {
  it("falls back to the repo monorepo packaged runtime bin when packageRoot has no bundled runtime", () => {
    const packageRoot = makeTempPackageRoot();
    const entry = bootstrap.resolveRuntimeEntryFromDir({ env: {}, packageRoot });
    expect(entry.command).toBe(process.execPath);
    expect(entry.args).toHaveLength(1);
    expect(entry.args[0]).toMatch(/bin-runtime\.js$/);
    expect(path.resolve(entry.args[0])).not.toContain(path.resolve(packageRoot));
  });

  it("prefers packageRoot/runtime/bin-runtime.js over the monorepo packaged runtime bin", () => {
    const packageRoot = makeTempPackageRoot();
    const runtimeDir = path.join(packageRoot, "runtime");
    fs.mkdirSync(runtimeDir, { recursive: true });
    const bundledBin = path.join(runtimeDir, "bin-runtime.js");
    fs.writeFileSync(bundledBin, "// fixture\n");

    expect(bootstrap.resolveRuntimeEntryFromDir({ env: {}, packageRoot })).toEqual({
      command: process.execPath,
      args: [bundledBin],
    });
  });

  it("still honors an explicit PI_BROWSER_RUNTIME_PATH over the bundled runtime", () => {
    const packageRoot = makeTempPackageRoot();
    const runtimeDir = path.join(packageRoot, "runtime");
    fs.mkdirSync(runtimeDir, { recursive: true });
    fs.writeFileSync(path.join(runtimeDir, "bin-runtime.js"), "// fixture\n");

    expect(
      bootstrap.resolveRuntimeEntryFromDir({
        env: { PI_BROWSER_RUNTIME_PATH: "/custom/rt.mjs" },
        packageRoot,
      }),
    ).toEqual({ command: process.execPath, args: ["/custom/rt.mjs"] });
  });

  it("resolveBundledRuntimeBin returns the bin path only when the file exists", () => {
    const packageRoot = makeTempPackageRoot();
    const bundledBin = path.join(packageRoot, "runtime", "bin-runtime.js");
    expect(bootstrap.resolveBundledRuntimeBin({ packageRoot })).toBeNull();

    fs.mkdirSync(path.dirname(bundledBin), { recursive: true });
    fs.writeFileSync(bundledBin, "// fixture\n");
    expect(bootstrap.resolveBundledRuntimeBin({ packageRoot })).toBe(bundledBin);
  });
});

describe("ensureRuntime", () => {
  it("returns capabilities from an already-listening runtime without launching", async () => {
    process.env.PI_BROWSER_HOST = server.baseUrl;
    server.setHandler(() => ({ json: validCapabilities }));
    await expect(bootstrap.ensureRuntime()).resolves.toEqual(validCapabilities);
    expect(bootstrap.boundCapabilities()).toEqual(validCapabilities);
  });

  it("memoizes capabilities and dedupes concurrent first-use launches", async () => {
    process.env.PI_BROWSER_HOST = server.baseUrl;
    server.setHandler(() => ({ json: validCapabilities }));
    const [a, b] = await Promise.all([bootstrap.ensureRuntime(), bootstrap.ensureRuntime()]);
    expect(a).toEqual(b);
    // One extra ensureRuntime after memoization does not re-probe.
    const before = server.requests.length;
    await bootstrap.ensureRuntime();
    expect(server.requests.length).toBe(before);
  });

  it("refuses local auto-launch for non-loopback or https configs without network access", () => {
    for (const baseUrl of ["http://runtime.invalid:20389", "http://10.0.0.5:21000", "https://127.0.0.1:21000"]) {
      expect(() => bootstrap.assertCanAutoLaunchRuntime({ config: { baseUrl } }), baseUrl).toThrow(/remote host/);
    }
    for (const baseUrl of ["http://127.0.0.1:21000", "http://127.0.0.2:21000", "http://[::1]:21000"]) {
      expect(() => bootstrap.assertCanAutoLaunchRuntime({ config: { baseUrl } }), baseUrl).not.toThrow();
    }
  });

  it("never auto-launches when PI_BROWSER_AUTOSTART is disabled", async () => {
    const closed = await startResettingServer();
    await closed.close();
    process.env.PI_BROWSER_HOST = closed.baseUrl;
    process.env.PI_BROWSER_AUTOSTART = "false";
    await expect(bootstrap.ensureRuntime()).rejects.toThrow(/auto-launch is disabled/);
    expect(bootstrap.boundCapabilities()).toBeNull();

    expect(bootstrap.browserAutoStartEnabled({ PI_BROWSER_AUTOSTART: "0" })).toBe(false);
    expect(bootstrap.browserAutoStartEnabled({ PI_BROWSER_AUTOSTART: "off" })).toBe(false);
    expect(bootstrap.browserAutoStartEnabled({})).toBe(true);
    expect(bootstrap.browserAutoStartEnabled({ PI_BROWSER_AUTOSTART: "true" })).toBe(true);
  });

  it("shares one in-flight probe across reset() and drops the stale generation's cache write", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.setHandler(async (req) => {
      if (req.url.endsWith("/capabilities")) {
        await gate;
        return { json: validCapabilities };
      }
      return { json: { ok: true } };
    });
    process.env.PI_BROWSER_HOST = server.baseUrl;

    const first = bootstrap.ensureRuntime();
    await vi.waitFor(() => expect(server.requests.length).toBe(1));
    bootstrap.reset();
    const second = bootstrap.ensureRuntime();
    expect(server.requests.filter((r) => r.url.endsWith("/capabilities"))).toHaveLength(1);

    release();
    await expect(Promise.all([first, second])).resolves.toEqual([validCapabilities, validCapabilities]);
    // Generation changed while the probe was in flight: do not repopulate the reset cache.
    expect(bootstrap.boundCapabilities()).toBeNull();

    await bootstrap.ensureRuntime();
    expect(bootstrap.boundCapabilities()).toEqual(validCapabilities);
    expect(server.requests.filter((r) => r.url.endsWith("/capabilities"))).toHaveLength(2);
  });

  it("lets a caller bail when its signal aborts during launch, without settling from its own abort", async () => {
    // Point at a slow server that never answers capabilities so the shared
    // launch stays in-flight; the caller's signal aborts and only that caller's
    // promise rejects. The shared launch is not bound to this signal.
    process.env.PI_BROWSER_HOST = server.baseUrl;
    server.setStreamHandler(() => {
      // never respond
    });
    const ac = new AbortController();
    const p = bootstrap.ensureRuntime(ac.signal);
    ac.abort(new Error("caller cancelled during launch"));
    await expect(p).rejects.toThrow(/launch cancelled/);
  });
});

describe("reset", () => {
  it("drops memoized capabilities and re-resolves the client", async () => {
    process.env.PI_BROWSER_HOST = server.baseUrl;
    server.setHandler(() => ({ json: validCapabilities }));
    await bootstrap.ensureRuntime();
    expect(bootstrap.boundCapabilities()).not.toBeNull();
    bootstrap.reset();
    expect(bootstrap.boundCapabilities()).toBeNull();
  });
});

describe("releaseSession", () => {
  it("does nothing when the runtime never started for this session", async () => {
    // No ensureRuntime call → no capabilities → release is a no-op (no request).
    await bootstrap.releaseSession(makeCtx(), "shutdown:x");
    expect(server.requests.length).toBe(0);
  });

  it("sends session.release scoped to this session once the runtime is up", async () => {
    process.env.PI_BROWSER_HOST = server.baseUrl;
    server.setHandler((req) => {
      const body = req.body as { requestId?: string; operation?: { kind?: string } };
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      return { json: { requestId: body.requestId, ok: true, data: {} } };
    });
    await bootstrap.ensureRuntime();
    await bootstrap.releaseSession(makeCtx("sess-1"), "shutdown:sess-1");
    const post = server.requests.find((r) => r.url === "/browser/v1/request");
    expect(post?.body).toMatchObject({ sessionId: "sess-1", operation: { kind: "session.release" } });
  });
});
