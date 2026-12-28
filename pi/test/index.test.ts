/**
 * Registration + end-to-end shaping tests for the extension factory. The
 * factory is invoked with a mock ExtensionAPI to capture tools/commands/hooks.
 * A real local HTTP server stands in for the runtime (via PI_BROWSER_HOST) so we
 * can assert that structured resources (groupId/tabId/snapshotId/evaluate value)
 * actually land in the tool `content` the LLM sees — not just in `details`.
 */
import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import factory, { FLEET_TOOL_NAMES } from "../extensions/index.ts";
import * as bootstrap from "../extensions/bootstrap.ts";
import { fillForm, MAX_FILL_FORM_FIELDS, validateFillFormFields, type FillFormValidation } from "../extensions/fill-form.ts";
import { PageContextStore } from "../extensions/page-context.ts";
import { BrowserRuntimeClient, MAX_REQUEST_TIMEOUT_MS } from "../extensions/runtime-client.ts";
import { startTestServer, validCapabilities, validProfile, type TestServer } from "./test-server.ts";

type ContentBlock = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
type Rendered = { render(width: number): string[] };
type RegisteredTool = {
  name: string;
  description: string;
  promptSnippet?: string;
  promptGuidelines?: string[];
  parameters: { properties?: Record<string, unknown> };
  execute: (
    toolCallId: string,
    params: Record<string, unknown>,
    signal: AbortSignal | undefined,
    onUpdate: undefined,
    ctx: unknown,
  ) => Promise<{ content: ContentBlock[]; details: Record<string, unknown> }>;
  renderCall?: (args: Record<string, unknown>, theme: unknown, context: { expanded: boolean }) => Rendered;
  renderResult?: (
    result: { content: ContentBlock[]; details: Record<string, unknown> },
    options: { expanded: boolean },
    theme: unknown,
    context: unknown,
  ) => Rendered;
};

// A theme that returns text unchanged, so renderer assertions read real content.
const renderTheme = { fg: (_color: string, text: string) => text, bold: (text: string) => text };

function renderCallText(tool: RegisteredTool, args: Record<string, unknown>, expanded: boolean): string {
  return tool.renderCall!(args, renderTheme, { expanded }).render(220).join("\n");
}

function renderResultText(
  tool: RegisteredTool,
  result: { content: ContentBlock[]; details: Record<string, unknown> },
  options: { expanded: boolean; isError?: boolean; args?: Record<string, unknown> },
): string {
  return tool
    .renderResult!(result, { expanded: options.expanded }, renderTheme, {
      isError: options.isError === true,
      args: options.args ?? {},
    })
    .render(220)
    .join("\n");
}

function makeMockPi(initialActiveTools: string[] = ["read", "bash"]) {
  const tools: RegisteredTool[] = [];
  const commands: string[] = [];
  const events: string[] = [];
  const handlers = new Map<string, (event: unknown, ctx: unknown) => unknown>();
  // Live loadout + registry, so the gateway's setActiveTools() call can be
  // asserted exactly: the loadout may only ever grow by the fleet.
  const setActiveToolsCalls: string[][] = [];
  let activeTools = [...initialActiveTools];
  const pi = {
    registerTool: vi.fn((tool: RegisteredTool) => {
      tools.push(tool);
    }),
    registerCommand: vi.fn((name: string) => {
      commands.push(name);
    }),
    on: vi.fn((event: string, handler: (event: unknown, ctx: unknown) => unknown) => {
      events.push(event);
      handlers.set(event, handler);
    }),
    getActiveTools: vi.fn(() => [...activeTools]),
    getAllTools: vi.fn(() => tools.map((tool) => ({ name: tool.name }))),
    setActiveTools: vi.fn((names: string[]) => {
      activeTools = [...names];
      setActiveToolsCalls.push([...names]);
    }),
  };
  return { pi, tools, commands, events, handlers, setActiveToolsCalls, activeTools: () => [...activeTools] };
}

function makeCtx(sessionId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee") {
  return { sessionManager: { getSessionId: () => sessionId }, cwd: "/tmp", model: { input: ["text"] } };
}

/** The 14 dormant page tools the `browser` gateway activates (single source in index.ts). */
const EXPECTED_FLEET_SIZE = 14;

/** A before_agent_start event carrying one request's tool loadout. */
function makeLoadoutEvent(selectedTools: string[]) {
  return { type: "before_agent_start", systemPromptOptions: { selectedTools: [...selectedTools] } };
}

function textOf(content: ContentBlock[]): string {
  return content
    .filter((c): c is { type: "text"; text: string } => c.type === "text")
    .map((c) => c.text)
    .join("\n");
}

/** A managed tab whose profile is the one the extract gate inspects. */
const extractTab = {
  tabId: "tab-1",
  groupId: "grp-1",
  sessionId: "s",
  profileId: "profile-1",
  url: "https://example.com/article",
  title: "Example article",
  state: "ready",
  browserEpoch: "e",
  revision: 1,
  chromeTabId: 7,
};

/** A profile advertising exactly the given page operations (or none at all). */
function profileWith(supportedOperations: string[] | undefined, browser = "chrome") {
  return {
    ...validProfile,
    browser,
    capabilities: {
      ...validCapabilities,
      ...(supportedOperations ? { supportedOperations } : {}),
    },
  };
}

/**
 * A webextension (Firefox) profile advertising the given asset modes; with no
 * `assetModes` it advertises no features at all, like a peer that predates the
 * matrix. Its page operations are advertised unless `supportedOperations` says
 * otherwise.
 */
function firefoxProfile({
  assetModes,
  supportedOperations = ["page.snapshot", "page.extract"],
}: {
  assetModes?: string[];
  supportedOperations?: string[];
}) {
  return {
    ...validProfile,
    browser: "firefox",
    capabilities: {
      ...validCapabilities,
      backend: "webextension",
      inputMode: "dom",
      snapshotMode: "dom-aria",
      executeMode: "dom-compatible",
      evaluateWorld: "isolated",
      supportedOperations,
      ...(assetModes ? { features: { extract: ["markdown"], assets: assetModes } } : {}),
    },
  };
}

describe("extension factory registration", () => {
  it("registers the browser gateway plus the 14 dormant tools, and no browser_save_as_pdf", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    expect(tools.map((t) => t.name).sort()).toEqual(["browser", ...FLEET_TOOL_NAMES].sort());
    expect(tools.some((t) => t.name === "browser_save_as_pdf")).toBe(false);
  });

  it("gives every tool a promptSnippet and renderers", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    for (const tool of tools) {
      expect(tool.promptSnippet, tool.name).toBeTruthy();
      expect(typeof tool.execute).toBe("function");
      expect(typeof tool.renderCall).toBe("function");
      expect(typeof tool.renderResult).toBe("function");
    }
  });

  /**
   * Guidelines are injected into the system prompt on every turn, so they stay
   * limited to cross-tool orchestration; single-tool semantics belong to the
   * tool description, which ships with the tool schema. A bloated or duplicated
   * guideline list is a regression, not a documentation preference.
   */
  it("keeps the resident guidelines small, unique, and tool-addressed", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const guidelines = tools.flatMap((tool) => tool.promptGuidelines ?? []);
    expect(guidelines.length).toBe(7);
    // The split is deliberate: one guideline each for the id chain and tabs, two
    // for the snapshot/ref loop plus the act-without-a-snapshot shortcut, one for
    // cancellation. Adding a tool with guidelines in one place and forgetting the
    // other is the regression here.
    const counts = new Map<string, number>();
    for (const tool of tools) {
      const count = tool.promptGuidelines?.length ?? 0;
      if (count > 0) counts.set(tool.name, count);
    }
    expect(Object.fromEntries(counts)).toEqual({
      browser_profiles: 1,
      browser_groups: 1,
      browser_tabs: 1,
      browser_snapshot: 3,
      browser_execute: 1,
    });
    expect(new Set(guidelines).size).toBe(guidelines.length);
    // 7 guidelines of measured resident text (1452 chars).
    expect(guidelines.join("").length).toBeLessThanOrEqual(1500);
    for (const guideline of guidelines) {
      expect(guideline, guideline).toMatch(/browser_[a-z]+/);
    }
  });

  it("keeps the cross-tool disciplines in the guidelines", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const guidelines = tools.flatMap((tool) => tool.promptGuidelines ?? []).join("\n");
    for (const discipline of [
      "profileId", // profiles -> groups -> tabs id chain
      "groupId",
      "tabId",
      "discover", // attach a tab the user already has open
      "attach",
      "sourceTabId", // a link that opened a new tab
      "activate",
      "snapshotId", // refs need the snapshot they came from
      "invalidates", // evaluate/execute invalidate the latest snapshot
      "observe", // observe -> act -> observe
      "outcome=unknown", // cancelled/timed out actions are never replayed
    ]) {
      expect(guidelines, `guidelines mention ${discipline}`).toContain(discipline);
    }
  });

  /**
   * Disciplines that moved out of the guidelines into a single tool's description
   * have no other home in the resident text: a silent drop is invisible until the
   * model misuses that tool, so assert the migrated words by name.
   */
  it("keeps the disciplines that moved out of the guidelines in the descriptions", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const descriptionOf = (name: string): string => {
      const tool = tools.find((candidate) => candidate.name === name);
      expect(tool, name).toBeTruthy();
      return tool!.description;
    };

    const tabs = descriptionOf("browser_tabs");
    expect(tabs).toContain("nextOffset");
    expect(tabs).toContain("release");

    // The word boundaries keep this from matching unrelated words like "backend".
    expect(descriptionOf("browser_navigate")).toMatch(/\bback\b/);

    expect(descriptionOf("browser_network")).toContain("start replaces");
  });

  /**
   * Descriptions ride in the provider's tools[] array on every request, so they
   * are resident text as well: each one states its own tool only, and the whole
   * set stays inside the measured envelope. Longer-form detail belongs to the
   * on-demand skill, not to the schema. The gateway's own description counts
   * here; the fleet only pays it when a session activates the tools.
   */
  it("keeps the tool descriptions within the resident budget", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    let total = 0;
    for (const tool of tools) {
      total += tool.description.length;
      expect(tool.description.length, tool.name).toBeLessThanOrEqual(520);
    }
    // 14 fleet descriptions (4305 chars) + the gateway (468) = 4773 chars.
    expect(total).toBeLessThanOrEqual(4800);
  });

  it("ships the browser-use skill with the frontmatter pi needs to register it", () => {
    const skill = fs.readFileSync(new URL("../skills/SKILL.md", import.meta.url), "utf8");
    const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/);
    expect(frontmatter).toBeTruthy();
    const lines = frontmatter![1];
    // pi falls back to the directory name without a name, and drops the skill
    // entirely when the description is missing or over the spec limit.
    expect(lines).toMatch(/^name:\s*browser-use\s*$/m);
    const description = lines.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? "";
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThanOrEqual(1024);
  });

  it("exposes a /browser-status command and a session_shutdown hook", () => {
    const { pi, commands, events } = makeMockPi();
    factory(pi as never);
    expect(commands).toContain("browser-status");
    expect(events).toContain("session_shutdown");
  });

  it("declares browser_click with selector + optional snapshotId (no auto .first ref)", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const click = tools.find((t) => t.name === "browser_click")!;
    expect(Object.keys(click.parameters.properties ?? {}).sort()).toEqual(["selector", "snapshotId", "tabId"].sort());
  });

  it("declares browser_snapshot with the tree window plus interactiveOnly", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const snapshot = tools.find((t) => t.name === "browser_snapshot")!;
    expect(Object.keys(snapshot.parameters.properties ?? {}).sort()).toEqual(
      ["full", "interactiveOnly", "search", "selector", "tabId"].sort(),
    );
  });

  /**
   * Acting tools take plain selectors, so a nameable control needs no snapshot
   * round-trip. The engines the runtime accepts belong to the acting tool's own
   * description; the orchestration ("skip the snapshot") belongs to the cross-tool
   * guidelines. Losing either half is invisible until the model pays for a
   * snapshot it did not need, or fails to find one it does.
   */
  it("documents plain Playwright selectors on the acting tools and the skip-snapshot rule in the guidelines", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const descriptionOf = (name: string): string => tools.find((tool) => tool.name === name)!.description;

    for (const name of ["browser_click", "browser_fill", "browser_fill_form"]) {
      expect(descriptionOf(name), name).toContain("role=button[name=");
      expect(descriptionOf(name), name).toContain("role=");
      expect(descriptionOf(name), name).toContain("on Chrome and Firefox; text=/internal:label= on Chrome only");
      expect(descriptionOf(name), name).not.toContain("CSS, text=, or role=");
    }
    for (const name of ["browser_click", "browser_fill"]) {
      expect(descriptionOf(name), name).toContain("no snapshot");
    }
    const snapshotGuidelines = tools.find((tool) => tool.name === "browser_snapshot")!.promptGuidelines!.join("\n");
    expect(snapshotGuidelines).toContain("Skip browser_snapshot");
    expect(snapshotGuidelines).toContain("snapshot→ref");
  });

  it("declares browser_extract with tabId plus the extraction window, images and export options", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const extract = tools.find((t) => t.name === "browser_extract")!;
    expect(Object.keys(extract.parameters.properties ?? {}).sort()).toEqual(
      ["format", "images", "limit", "offset", "path", "search", "tabId"].sort(),
    );
    const properties = extract.parameters.properties as Record<string, { enum?: readonly string[] }>;
    expect(properties.format.enum).toEqual(["markdown", "text", "html", "assets-manifest"]);
    expect(properties.images.enum).toEqual(["none", "urls", "save"]);
  });

  /**
   * The batch tool takes an array, and its size bound lives in the schema as
   * well as in the module: a drift between the two would either reject a legal
   * batch in Pi or let an unbounded one through to the runtime.
   */
  it("declares browser_fill_form with tabId plus a bounded fields array of {selector, value}", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const fillForm = tools.find((t) => t.name === "browser_fill_form")!;
    expect(Object.keys(fillForm.parameters.properties ?? {}).sort()).toEqual(["fields", "tabId"]);
    const fields = (fillForm.parameters.properties as Record<string, {
      type?: string;
      minItems?: number;
      maxItems?: number;
      items?: { required?: string[] };
    }>).fields;
    expect(fields.type).toBe("array");
    expect(fields.minItems).toBe(1);
    expect(fields.maxItems).toBe(MAX_FILL_FORM_FIELDS);
    expect(fields.items?.required).toEqual(["selector", "value"]);
    expect(fillForm.description).toContain(`max ${MAX_FILL_FORM_FIELDS}`);
    expect(fillForm.description).toContain("page.extract");
  });

  it("declares timeout and log limits matching the runtime contract", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const executeTimeout = (
      tools.find((t) => t.name === "browser_execute")!.parameters.properties as Record<string, { minimum?: number; description?: string }>
    ).timeout;
    expect(executeTimeout.minimum).toBe(1);
    expect(executeTimeout.description).toContain(String(MAX_REQUEST_TIMEOUT_MS));
    const logsLimit = (
      tools.find((t) => t.name === "browser_logs")!.parameters.properties as Record<string, { minimum?: number; maximum?: number }>
    ).limit;
    expect(logsLimit.minimum).toBe(1);
    expect(logsLimit.maximum).toBe(500);
    expect(FLEET_TOOL_NAMES).toHaveLength(EXPECTED_FLEET_SIZE);
    expect(new Set(FLEET_TOOL_NAMES).size).toBe(EXPECTED_FLEET_SIZE);
    const names = tools.map((t) => t.name);
    expect(names[0]).toBe("browser");
    expect([...names].slice(1).sort()).toEqual([...FLEET_TOOL_NAMES].sort());
  });
});

/**
 * The `browser` gateway keeps the fleet dormant: the request loadout is the one
 * switch that removes a tool's schema, its <tools> snippet, and its <rules>
 * guidelines together, so these tests drive the real before_agent_start handler
 * that pi calls per request — and the gateway's execute, which restores the
 * fleet in the live loadout for the rest of that run. Each test uses its own
 * session id because the activation flag is session-scoped module state, and
 * each fixture session must start dormant.
 */
describe("browser tool dormancy (gateway activation)", () => {
  // Activation warms the shared runtime in the background, so every test here
  // points the runtime client at a fixture listener: a unit test must never probe
  // — let alone launch on — the real default port.
  let server: TestServer;
  const savedEnv = { ...process.env };

  beforeEach(async () => {
    server = await startTestServer(() => ({ json: validCapabilities }));
    process.env.PI_BROWSER_HOST = server.baseUrl;
    bootstrap.reset();
  });
  afterEach(async () => {
    await server.close();
    process.env = { ...savedEnv };
    bootstrap.reset();
  });

  function beforeAgentStartHandler() {
    const { pi, handlers } = makeMockPi();
    factory(pi as never);
    const handler = handlers.get("before_agent_start");
    expect(handler).toBeTruthy();
    return handler!;
  }

  it("filters the whole dormant fleet out of the loadout and keeps everything else", async () => {
    const handler = beforeAgentStartHandler();
    const event = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "browser_extra", "read", "bash"]);

    await handler(event, makeCtx("session-filter"));

    expect(event.systemPromptOptions.selectedTools).toEqual(["browser", "browser_extra", "read", "bash"]);
    for (const name of FLEET_TOOL_NAMES) {
      expect(event.systemPromptOptions.selectedTools, name).not.toContain(name);
    }
  });

  it("never re-enables a user-disabled fleet tool or restores tools it did not hide", async () => {
    const initial: string[] = FLEET_TOOL_NAMES.filter((name) => name !== "browser_click");
    initial.push("browser_extra", "browser", "read");
    const { pi, tools, handlers, activeTools } = makeMockPi(initial);
    factory(pi as never);

    const dormant = makeLoadoutEvent(initial);
    await handlers.get("before_agent_start")!(dormant, makeCtx("session-user-disabled"));
    expect(dormant.systemPromptOptions.selectedTools).toEqual(["browser_extra", "browser", "read"]);

    // This case models a harness where getActiveTools() stays the unfiltered live set;
    // the next branch models an active set mirroring the filtered loadout. In both cases
    // the gateway must not re-enable the user-disabled browser_click.
    expect(activeTools()).toEqual(initial);
    const gateway = tools.find((t) => t.name === "browser")!;
    await gateway.execute("call-restore-1", {}, undefined, undefined, makeCtx("session-user-disabled"));
    expect(activeTools()).toEqual(initial);

    // Harness variant where the live active set mirrors the filtered loadout:
    // gateway restores only what it hid, still excluding the user-disabled browser_click.
    const sessionId = "session-mirrored-disabled";
    const mirrored = makeLoadoutEvent(initial);
    const mock2 = makeMockPi(initial);
    factory(mock2.pi as never);
    await mock2.handlers.get("before_agent_start")!(mirrored, makeCtx(sessionId));
    mock2.pi.setActiveTools(mirrored.systemPromptOptions.selectedTools);
    const gateway2 = mock2.tools.find((t) => t.name === "browser")!;
    await gateway2.execute("call-restore-2", {}, undefined, undefined, makeCtx(sessionId));
    expect(mock2.activeTools()).toContain("browser_tabs");
    expect(mock2.activeTools()).toContain("browser_extra");
    expect(mock2.activeTools()).not.toContain("browser_click");
  });

  it("session_shutdown releases only that session and keeps the shared runtime cache", async () => {
    const { pi, handlers } = makeMockPi();
    factory(pi as never);
    await bootstrap.ensureRuntime();
    expect(bootstrap.boundCapabilities()).toEqual(validCapabilities);
    const before = server.requests.filter((r) => r.url.endsWith("/capabilities")).length;

    await handlers.get("session_shutdown")!({}, makeCtx("session-shutdown-cache"));

    expect(bootstrap.boundCapabilities()).toEqual(validCapabilities);
    await bootstrap.ensureRuntime();
    expect(server.requests.filter((r) => r.url.endsWith("/capabilities"))).toHaveLength(before);
  });

  /**
   * No session means no way back: the gateway throws without a session id, so
   * filtering such a loadout would hide the fleet for good. Both a harness that
   * omits `sessionManager` and one whose getSessionId() yields nothing keep the
   * tools resident.
   */
  it("never filters a loadout when there is no session id", async () => {
    const handler = beforeAgentStartHandler();
    const selected = [...FLEET_TOOL_NAMES, "browser", "read"];
    const contexts = [{}, { sessionManager: { getSessionId: () => undefined } }];

    for (const ctx of contexts) {
      const event = makeLoadoutEvent(selected);
      await handler(event, ctx);
      expect(event.systemPromptOptions.selectedTools).toEqual(selected);
    }
  });

  it("activates the fleet for the calling session only, and is idempotent", async () => {
    const { pi, tools, handlers } = makeMockPi();
    factory(pi as never);
    const handler = handlers.get("before_agent_start")!;
    const gateway = tools.find((t) => t.name === "browser")!;

    const dormant = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "read"]);
    await handler(dormant, makeCtx("session-active"));
    expect(dormant.systemPromptOptions.selectedTools).not.toContain("browser_tabs");

    const first = await gateway.execute("call-1", {}, undefined, undefined, makeCtx("session-active"));
    expect(textOf(first.content)).toContain("browser_* tools are now active.");
    expect(textOf(first.content)).toContain("browser_tabs discover+attach");

    // The same session now keeps the whole fleet in every later request.
    const active = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "read"]);
    await handler(active, makeCtx("session-active"));
    expect(active.systemPromptOptions.selectedTools).toEqual([...FLEET_TOOL_NAMES, "browser", "read"]);

    // Another session is untouched by that activation.
    const other = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "read"]);
    await handler(other, makeCtx("session-other"));
    expect(other.systemPromptOptions.selectedTools).toEqual(["browser", "read"]);

    const again = await gateway.execute("call-2", {}, undefined, undefined, makeCtx("session-active"));
    expect(textOf(again.content)).toBe("browser_* tools are already active.");
  });

  it("never filters when PI_BROWSER_TOOLS=always", async () => {
    const { pi, tools, handlers, setActiveToolsCalls } = makeMockPi();
    factory(pi as never);
    const gateway = tools.find((t) => t.name === "browser")!;
    vi.stubEnv("PI_BROWSER_TOOLS", "always");
    try {
      const event = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "read"]);
      await handlers.get("before_agent_start")!(event, makeCtx("session-always"));
      expect(event.systemPromptOptions.selectedTools).toEqual([...FLEET_TOOL_NAMES, "browser", "read"]);

      const result = await gateway.execute("call-1", {}, undefined, undefined, makeCtx("session-always"));
      expect(textOf(result.content)).toBe("browser_* tools are already active (PI_BROWSER_TOOLS=always).");
      expect(setActiveToolsCalls).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  /**
   * The gateway must not only arm the next request: the loadout that carried the
   * call was already filtered, so it has to restore the fleet in the live set —
   * appended to whatever was already on, never re-enabling a disabled tool.
   */
  it("puts the fleet back into the live loadout for the same run", async () => {
    const { pi, tools, setActiveToolsCalls, activeTools } = makeMockPi(["browser", "read", "bash"]);
    factory(pi as never);
    const gateway = tools.find((t) => t.name === "browser")!;

    const first = await gateway.execute("call-1", {}, undefined, undefined, makeCtx("session-live"));
    expect(textOf(first.content)).toContain("browser_* tools are now active.");
    expect(setActiveToolsCalls).toEqual([["browser", "read", "bash", ...FLEET_TOOL_NAMES]]);
    expect(activeTools()).toEqual(["browser", "read", "bash", ...FLEET_TOOL_NAMES]);

    // A repeat call is a no-op for the loadout as well as for the session flag.
    const again = await gateway.execute("call-2", {}, undefined, undefined, makeCtx("session-live"));
    expect(textOf(again.content)).toBe("browser_* tools are already active.");
    expect(setActiveToolsCalls).toHaveLength(1);
    expect(activeTools()).toEqual(["browser", "read", "bash", ...FLEET_TOOL_NAMES]);
  });

  /**
   * The activation flag is what keeps the filter quiet, so it must only be set
   * after the live loadout really took the fleet: a write that throws has to
   * leave the session dormant-but-retryable, never flagged with the tools still
   * hidden in the next request.
   */
  it("retries the activation after a loadout write throws", async () => {
    const { pi, tools, handlers, setActiveToolsCalls, activeTools } = makeMockPi(["browser", "read"]);
    factory(pi as never);
    const gateway = tools.find((t) => t.name === "browser")!;
    const ctx = makeCtx("session-retry");

    pi.setActiveTools.mockImplementationOnce(() => {
      throw new Error("loadout write failed");
    });
    await expect(gateway.execute("call-1", {}, undefined, undefined, ctx)).rejects.toThrow("loadout write failed");
    expect(setActiveToolsCalls).toEqual([]);

    // The flag stayed unset, so the session is still filtered …
    const dormant = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "read"]);
    await handlers.get("before_agent_start")!(dormant, ctx);
    expect(dormant.systemPromptOptions.selectedTools).toEqual(["browser", "read"]);

    // … and the retry finishes the job for the rest of the run.
    const retry = await gateway.execute("call-2", {}, undefined, undefined, ctx);
    expect(textOf(retry.content)).toContain("browser_* tools are now active.");
    expect(setActiveToolsCalls).toEqual([["browser", "read", ...FLEET_TOOL_NAMES]]);
    expect(activeTools()).toEqual(["browser", "read", ...FLEET_TOOL_NAMES]);
  });

  it("leaves an already-complete loadout untouched", async () => {
    const { pi, tools, setActiveToolsCalls } = makeMockPi(["browser", ...FLEET_TOOL_NAMES, "read"]);
    factory(pi as never);
    const gateway = tools.find((t) => t.name === "browser")!;

    await gateway.execute("call-1", {}, undefined, undefined, makeCtx("session-complete"));
    expect(setActiveToolsCalls).toEqual([]);
  });

  /**
   * Dormant is not free: whatever survives the filter is paid on every request
   * of a browser-less session, so the resident browser text (the gateway's
   * description + snippet + guidelines) gets its own ceiling.
   */
  it("keeps the dormant resident browser text small", async () => {
    const { pi, tools, handlers } = makeMockPi();
    factory(pi as never);
    const event = makeLoadoutEvent([...FLEET_TOOL_NAMES, "browser", "read", "bash"]);
    await handlers.get("before_agent_start")!(event, makeCtx("session-budget"));

    const resident = event.systemPromptOptions.selectedTools!;
    expect(resident).toContain("browser");
    const residentChars = tools
      .filter((tool) => resident.includes(tool.name))
      .reduce(
        (total, tool) =>
          total +
          tool.description.length +
          (tool.promptSnippet?.length ?? 0) +
          (tool.promptGuidelines ?? []).join("").length,
        0,
      );
    expect(residentChars).toBeLessThanOrEqual(600);
  });

  /**
   * Activation arms the fleet first and warms the runtime afterwards: the
   * gateway result must not wait for the probe, and the one warm-up per session
   * is never repeated by an idempotent activation.
   */
  it("warms the runtime in the background instead of blocking activation", async () => {
    let capabilitiesServed = false;
    server.setHandler(async (req) => {
      if (req.url.endsWith("/capabilities")) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        capabilitiesServed = true;
        return { json: validCapabilities };
      }
      return { json: {} };
    });
    const { pi, tools } = makeMockPi(["browser", "read"]);
    factory(pi as never);
    const gateway = tools.find((t) => t.name === "browser")!;
    const ctx = makeCtx("session-warm");

    const result = await gateway.execute("call-1", {}, undefined, undefined, ctx);

    expect(textOf(result.content)).toContain("browser_* tools are now active.");
    // The probe was still in flight when activation returned.
    expect(capabilitiesServed).toBe(false);
    await vi.waitFor(() => {
      expect(capabilitiesServed).toBe(true);
    });
    // The warm-up memoized its result, so a later test cannot observe a write
    // this one left in flight (the fixture is closed in afterEach).
    await vi.waitFor(() => {
      expect(bootstrap.boundCapabilities()).not.toBeNull();
    });
    await gateway.execute("call-2", {}, undefined, undefined, ctx);
    expect(server.requests.filter((r) => r.url.endsWith("/capabilities"))).toHaveLength(1);
  });

  /**
   * A broken runtime must not fail the activation that found it: the warm-up
   * swallows its own failure (no unhandled rejection) and memoizes nothing, so
   * the first real tool call still tries and reports the runtime's own error.
   */
  it("activates even when the runtime answers but is unusable", async () => {
    server.setHandler(() => ({ json: { hello: "not a runtime" } }));
    const { pi, tools } = makeMockPi(["browser", "read"]);
    factory(pi as never);
    const gateway = tools.find((t) => t.name === "browser")!;

    const result = await gateway.execute("call-1", {}, undefined, undefined, makeCtx("session-cold"));

    expect(textOf(result.content)).toContain("browser_* tools are now active.");
    await vi.waitFor(() => {
      expect(server.requests.filter((r) => r.url.endsWith("/capabilities"))).toHaveLength(1);
    });
    expect(bootstrap.boundCapabilities()).toBeNull();
  });
});

describe("tool execution shaping (real HTTP runtime)", () => {
  let server: TestServer;
  const savedEnv = { ...process.env };

  beforeEach(async () => {
    server = await startTestServer();
    process.env.PI_BROWSER_HOST = server.baseUrl;
    bootstrap.reset();
  });
  afterEach(async () => {
    await server.close();
    process.env = { ...savedEnv };
    bootstrap.reset();
  });

  function toolByName(name: string): RegisteredTool {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    return tools.find((t) => t.name === name)!;
  }

  function runtimeHandler(dataFor: (op: { kind: string }) => Record<string, unknown>) {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [validProfile] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      return { json: { requestId: body.requestId, ok: true, data: dataFor(body.operation) } };
    });
  }

  it("puts a created group's id into content so the LLM can use it", async () => {
    runtimeHandler(() => ({
      group: {
        groupId: "grp-42",
        sessionId: "s",
        profileId: "profile-1",
        name: "work",
        state: "ready",
        browserEpoch: "e",
        revision: 1,
      },
    }));
    const groups = toolByName("browser_groups");
    const res = await groups.execute(
      "call-1",
      { action: "create", profileId: "profile-1", name: "work" },
      undefined,
      undefined,
      makeCtx(),
    );
    expect(textOf(res.content)).toContain("grp-42");
    expect(res.details.group).toBeTruthy();
  });

  it("puts a created tab's id into content", async () => {
    runtimeHandler(() => ({
      tab: {
        tabId: "tab-7",
        groupId: "grp-42",
        sessionId: "s",
        profileId: "profile-1",
        url: "https://example.com",
        title: "Example",
        state: "ready",
        browserEpoch: "e",
        revision: 1,
        chromeTabId: 99,
      },
    }));
    const tabs = toolByName("browser_tabs");
    const res = await tabs.execute(
      "call-2",
      { action: "create", groupId: "grp-42", url: "https://example.com" },
      undefined,
      undefined,
      makeCtx(),
    );
    expect(textOf(res.content)).toContain("tab-7");
  });

  it("surfaces snapshotId and the tree text from a snapshot", async () => {
    runtimeHandler(() => ({ text: "- button \"Login\" [aria-ref=e5]", snapshotId: "snap-1" }));
    const snap = toolByName("browser_snapshot");
    const res = await snap.execute("call-3", { tabId: "tab-7" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    expect(t).toContain("snap-1");
    expect(t).toContain("aria-ref=e5");
  });

  it("passes interactiveOnly to page.snapshot and omits it when unset", async () => {
    runtimeHandler(() => ({ text: "- button \"Login\" [aria-ref=e5]", snapshotId: "snap-1" }));
    const snap = toolByName("browser_snapshot");

    await snap.execute("call-snap-1", { tabId: "tab-7", interactiveOnly: true }, undefined, undefined, makeCtx());
    expect(server.requests.find((r) => r.url === "/browser/v1/request")?.body).toMatchObject({
      operation: { kind: "page.snapshot", tabId: "tab-7", interactiveOnly: true },
    });

    await snap.execute("call-snap-2", { tabId: "tab-7" }, undefined, undefined, makeCtx());
    const posts = server.requests.filter((r) => r.url === "/browser/v1/request");
    // Unset means absent, never `interactiveOnly: false` on the wire.
    expect((posts.at(-1)?.body as { operation: unknown }).operation).toEqual({
      kind: "page.snapshot",
      tabId: "tab-7",
    });
  });

  it("surfaces an evaluate value into content", async () => {
    runtimeHandler(() => ({ value: { count: 3 } }));
    const evaluate = toolByName("browser_evaluate");
    const res = await evaluate.execute("call-4", { tabId: "tab-7", code: "return 3" }, undefined, undefined, makeCtx());
    expect(textOf(res.content)).toContain("\"count\":3");
  });

  it("injects the full session UUID and toolCallId into the wire request", async () => {
    runtimeHandler(() => ({ profiles: [validProfile] }));
    const profiles = toolByName("browser_profiles");
    await profiles.execute("call-5", {}, undefined, undefined, makeCtx("full-uuid-123"));
    const post = server.requests.find((r) => r.url === "/browser/v1/request");
    expect(post?.body).toMatchObject({ requestId: "call-5", sessionId: "full-uuid-123" });
  });
  it("puts Firefox backend capabilities and limitations in model-visible profile content", async () => {
    const capabilities = {
      ...validCapabilities,
      existingTabControl: true,
      backend: "webextension",
      inputMode: "dom",
      snapshotMode: "dom-aria",
      executeMode: "dom-compatible",
      evaluateWorld: "isolated",
      supportedOperations: ["page.snapshot", "page.evaluate"],
      limitations: ["DOM input cannot create trusted user events."],
    };
    runtimeHandler(() => {
      return { profiles: [{ ...validProfile, browser: "firefox", capabilities }] };
    });
    const profiles = toolByName("browser_profiles");
    const result = await profiles.execute("call-firefox-profile", {}, undefined, undefined, makeCtx());
    const content = JSON.parse(textOf(result.content));
    expect(content.profiles[0].capabilities).toEqual(capabilities);
    expect(renderResultText(profiles, result, { expanded: false })).toContain("DOM input");
  });
  it("bounds long capability limitations while retaining backend modes and profile identity", async () => {
    runtimeHandler(() => {
      return {
        profiles: [{
          ...validProfile,
          browser: "firefox",
          capabilities: {
            ...validCapabilities,
            backend: "webextension",
            inputMode: "dom",
            limitations: Array.from({ length: 32 }, () => { return "限制".repeat(800); }),
          },
        }],
      };
    });
    const profiles = toolByName("browser_profiles");
    const result = await profiles.execute("call-firefox-bounded", {}, undefined, undefined, makeCtx());
    const text = textOf(result.content);
    const content = JSON.parse(text);
    expect(content.profiles[0].profileId).toBe(validProfile.profileId);
    expect(content.profiles[0].capabilities).toMatchObject({
      backend: "webextension",
      inputMode: "dom",
      limitationsTruncated: true,
    });
    expect(Buffer.byteLength(text)).toBeLessThan(24_000);
  });

  it("does not launch the runtime when the caller signal is already aborted", async () => {
    runtimeHandler(() => ({}));
    const nav = toolByName("browser_navigate");
    const ac = new AbortController();
    ac.abort(new Error("cancelled"));
    await expect(
      nav.execute("call-6", { tabId: "tab-7", url: "https://x.com" }, ac.signal, undefined, makeCtx()),
    ).rejects.toThrow(/cancelled before it started/);
    expect(server.requests.length).toBe(0);
  });

  it("preserves runtime error code/outcome in the thrown message", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string };
      return {
        json: {
          requestId: body.requestId,
          ok: false,
          error: { code: "resource-not-found", message: "no such tab", outcome: "not-started" },
        },
      };
    });
    const nav = toolByName("browser_navigate");
    await expect(
      nav.execute("call-7", { tabId: "missing", url: "https://x.com" }, undefined, undefined, makeCtx()),
    ).rejects.toThrow(/resource-not-found/);
  });

  it("keeps snapshotId intact and emits an explicit truncation when an evaluate value is oversize", async () => {
    // A ~200k-char string value cannot fit the structured budget; the ids must
    // still be present + parseable and the value must be flagged as truncated
    // (never sliced into invalid JSON).
    const huge = "x".repeat(200_000);
    runtimeHandler(() => ({ snapshotId: "snap-keep", value: huge }));
    const evaluate = toolByName("browser_evaluate");
    const res = await evaluate.execute("call-8", { tabId: "t", code: "return big" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    // snapshotId survives as valid JSON on its own line.
    const idsLine = t.split("\n").find((l) => l.startsWith("{"))!;
    expect(() => JSON.parse(idsLine)).not.toThrow();
    expect(JSON.parse(idsLine).snapshotId).toBe("snap-keep");
    expect(t).toContain("value truncated");
    expect(res.details.value).toBe(huge); // details keeps the full value for the UI
  });

  it("bounds total content text so a giant snapshot plus logs cannot overflow", async () => {
    runtimeHandler(() => ({
      text: "T".repeat(500_000),
      logs: Array.from({ length: 500 }, (_v, i) => `line ${i} ${"L".repeat(500)}`),
      snapshotId: "snap-big",
    }));
    const snap = toolByName("browser_snapshot");
    const res = await snap.execute("call-9", { tabId: "t" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    // Total emitted text stays within the hard byte ceiling (plus small markers).
    expect(Buffer.byteLength(t, "utf8")).toBeLessThan(95_000);
    // The tiny structured id is never dropped.
    expect(t).toContain("snap-big");
    expect(t).toContain("page logs truncated");
    expect(res.details.logTruncated).toBe(true);
  });

  it("tells the model when browser_logs drops earlier lines from inline text", async () => {
    runtimeHandler(() => ({ logs: Array.from({ length: 80 }, (_v, i) => `log-line-${i}`) }));
    const logs = toolByName("browser_logs");
    const res = await logs.execute("call-logs-80", { tabId: "t", limit: 80 }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    expect(t).toContain("Page logs:\n");
    expect(t).toContain("log-line-79");
    expect(t).not.toContain("log-line-0\n");
    expect(t).toContain("page logs truncated");
    expect(res.details.logs).toHaveLength(80);
  });

  it("measures the budget in UTF-8 bytes for multibyte (Chinese) content", async () => {
    // 60k Chinese chars = ~180KB UTF-8; a char-based budget would wrongly let
    // this through. Assert the true byte size stays under the ceiling.
    runtimeHandler(() => ({ text: "中".repeat(60_000), snapshotId: "snap-cn" }));
    const snap = toolByName("browser_snapshot");
    const res = await snap.execute("call-10", { tabId: "t" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    expect(Buffer.byteLength(t, "utf8")).toBeLessThanOrEqual(90_000);
    expect(t).toContain("snap-cn");
  });

  it("truncates a huge group listing item-by-item into valid JSON with a count", async () => {
    // Thousands of groups with long Chinese names + long urls. The structured
    // block must stay parseable JSON, keep only what fits, and record how many
    // were dropped — never dump the full giant array or slice invalid JSON.
    const groups = Array.from({ length: 4000 }, (_v, i) => ({
      groupId: `g-${i}`,
      sessionId: "s",
      profileId: "profile-1",
      name: `分组名称非常长的中文测试${i}`,
      state: "ready",
      browserEpoch: "e",
      revision: 1,
    }));
    runtimeHandler(() => ({ groups }));
    const tool = toolByName("browser_groups");
    const res = await tool.execute("call-11", { action: "list" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    const jsonLine = t.split("\n").find((l) => l.startsWith("{"))!;
    const parsed = JSON.parse(jsonLine) as { groups: unknown[]; groupsTruncated?: number };
    expect(Array.isArray(parsed.groups)).toBe(true);
    expect(parsed.groups.length).toBeLessThan(4000);
    expect(parsed.groupsTruncated).toBe(4000 - parsed.groups.length);
    expect(Buffer.byteLength(jsonLine, "utf8")).toBeLessThanOrEqual(24_000);
    // details keeps the full listing for the UI.
    expect((res.details.groups as unknown[]).length).toBe(4000);
  });

  it("keeps snapshotId intact even when a listing is truncated", async () => {
    const tabs = Array.from({ length: 3000 }, (_v, i) => ({
      tabId: `t-${i}`,
      groupId: "g",
      sessionId: "s",
      profileId: "profile-1",
      url: `https://example.com/very/long/path/segment/${i}/${"x".repeat(80)}`,
      title: `标签页标题${i}`,
      state: "ready",
      browserEpoch: "e",
      revision: 1,
      chromeTabId: i,
    }));
    runtimeHandler(() => ({ tabs, snapshotId: "keep-me" }));
    const tool = toolByName("browser_tabs");
    const res = await tool.execute("call-12", { action: "list" }, undefined, undefined, makeCtx());
    const jsonLine = textOf(res.content).split("\n").find((l) => l.startsWith("{"))!;
    const parsed = JSON.parse(jsonLine) as { snapshotId?: string; tabs: unknown[]; tabsTruncated?: number };
    expect(parsed.snapshotId).toBe("keep-me");
    expect(parsed.tabs.length).toBeLessThan(3000);
    expect(parsed.tabsTruncated).toBeGreaterThan(0);
  });

  it("does not split an emoji when byte-truncating primary text", async () => {
    // A wall of 4-byte emoji whose UTF-8 size far exceeds the text budget: the
    // truncated content must stay valid (no U+FFFD replacement char from a lone
    // surrogate) while still landing under the byte ceiling.
    runtimeHandler(() => ({ text: "😀".repeat(40_000), snapshotId: "snap-emoji" }));
    const snap = toolByName("browser_snapshot");
    const res = await snap.execute("call-13", { tabId: "t" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    expect(Buffer.byteLength(t, "utf8")).toBeLessThanOrEqual(90_000);
    expect(t).not.toContain("\uFFFD");
    expect(t).toContain("snap-emoji");
  });

  it("keeps a single tab's ids parseable even with a huge title/url (clamps display fields)", async () => {
    // One tab whose title and url alone exceed the structured budget. The block
    // must still be valid JSON with tabId + snapshotId intact and stay <=24k.
    runtimeHandler(() => ({
      snapshotId: "snap-solo",
      tab: {
        tabId: "the-real-tab-id",
        groupId: "g",
        sessionId: "s",
        profileId: "profile-1",
        url: `https://example.com/${"路径".repeat(30_000)}`,
        title: "巨大标题".repeat(30_000),
        state: "ready",
        browserEpoch: "e",
        revision: 1,
        chromeTabId: 1,
      },
    }));
    const tool = toolByName("browser_tabs");
    const res = await tool.execute("call-14", { action: "create", groupId: "g", url: "https://x" }, undefined, undefined, makeCtx());
    const jsonLine = textOf(res.content).split("\n").find((l) => l.startsWith("{"))!;
    expect(Buffer.byteLength(jsonLine, "utf8")).toBeLessThanOrEqual(24_000);
    const parsed = JSON.parse(jsonLine) as { snapshotId?: string; tab: { tabId: string } };
    expect(parsed.tab.tabId).toBe("the-real-tab-id");
    expect(parsed.snapshotId).toBe("snap-solo");
  });

  it("stays within budget and parseable when profiles+groups+tabs are all huge together", async () => {
    const mk = (n: number, kind: string) =>
      Array.from({ length: n }, (_v, i) => ({
        sessionId: "s",
        profileId: `p-${kind}-${i}`,
        state: "ready",
        browserEpoch: "e",
        revision: 1,
      }));
    const profiles = mk(2000, "pf").map((b, i) => ({ ...b, profileId: `pf-${i}`, browser: "chrome", label: `标签${i}`, connected: true, capabilities: validCapabilities }));
    const groups = mk(2000, "g").map((b, i) => ({ ...b, groupId: `g-${i}`, name: `组名称${i}` }));
    const tabs = mk(2000, "t").map((b, i) => ({ ...b, tabId: `t-${i}`, groupId: "g", url: `https://e.com/${i}`, title: `标题${i}`, chromeTabId: i }));
    runtimeHandler(() => ({ profiles, groups, tabs, snapshotId: "combo" }));
    const tool = toolByName("browser_tabs");
    const res = await tool.execute("call-15", { action: "list" }, undefined, undefined, makeCtx());
    const jsonLine = textOf(res.content).split("\n").find((l) => l.startsWith("{"))!;
    // Whole combined structured block honors the byte budget and stays parseable.
    expect(Buffer.byteLength(jsonLine, "utf8")).toBeLessThanOrEqual(24_000);
    const parsed = JSON.parse(jsonLine) as Record<string, unknown>;
    expect(parsed.snapshotId).toBe("combo");
    // At least one list got truncated (they can't all fit) and JSON is valid.
    const truncatedKeys = Object.keys(parsed).filter((k) => k.endsWith("Truncated"));
    expect(truncatedKeys.length).toBeGreaterThan(0);
  });
  it("puts discovered existing tabs (with candidateId and window/active state) into content", async () => {
    runtimeHandler(() => ({
      text: "Discovered 2 existing tab(s) across 1 connected profile(s).",
      candidates: [
        {
          candidateId: "pcdt:profile-1:epoch-a:7",
          profileId: "profile-1",
          profileLabel: "work@example.com",
          browser: "chrome",
          browserEpoch: "epoch-a",
          windowId: 3,
          active: true,
          windowFocused: false,
          chromeTabId: 7,
          url: "https://billing.example.com/draft",
          title: "Invoice draft",
          managed: false,
          ownedByThisSession: false,
          attachable: true,
        },
        {
          candidateId: "pcdt:profile-1:epoch-a:9",
          profileId: "profile-1",
          profileLabel: "work@example.com",
          browser: "chrome",
          browserEpoch: "epoch-a",
          windowId: 4,
          active: true,
          windowFocused: true,
          chromeTabId: 9,
          url: "https://billing.example.com/archive",
          title: "Invoice archive",
          managed: false,
          ownedByThisSession: false,
          attachable: true,
        },
      ],
    }));
    const tool = toolByName("browser_tabs");
    const res = await tool.execute("call-16", { action: "discover", query: "invoice" }, undefined, undefined, makeCtx());
    const t = textOf(res.content);
    expect(t).toContain("pcdt:profile-1:epoch-a:7");
    expect(t).toContain("pcdt:profile-1:epoch-a:9");
    const jsonLine = t.split("\n").find((l) => l.startsWith("{"))!;
    const parsed = JSON.parse(jsonLine) as {
      candidates: Array<{ windowId: number; active: boolean; windowFocused: boolean; browser: string; profileLabel: string }>;
    };
    // Every window keeps its own active flag: nothing is collapsed into a
    // single "current tab". (Display order is active-first, focused-window
    // auxiliary — asserted by windowId, not array position.)
    const byWindow = new Map(parsed.candidates.map((c) => [c.windowId, c]));
    expect([byWindow.get(3)?.active, byWindow.get(3)?.windowFocused]).toEqual([true, false]);
    expect([byWindow.get(4)?.active, byWindow.get(4)?.windowFocused]).toEqual([true, true]);
    // Both are active; the focused window is the auxiliary tie-break.
    expect(parsed.candidates.map((c) => c.windowId)).toEqual([4, 3]);
    // Browser + profile label survive so two Chrome builds/profiles with the
    // same tab title can be told apart.
    expect(parsed.candidates.map((c) => [c.browser, c.profileLabel])).toEqual([
      ["chrome", "work@example.com"],
      ["chrome", "work@example.com"],
    ]);
    const post = server.requests.find((r) => r.url === "/browser/v1/request");
    expect(post?.body).toMatchObject({ operation: { kind: "tabs.discover", query: "invoice" } });
  });

  it("attach sends the candidateId and surfaces the real tabId it returns", async () => {
    runtimeHandler(() => ({
      tab: {
        tabId: "tab-existing-1",
        groupId: "grp-internal",
        sessionId: "s",
        profileId: "profile-1",
        url: "https://billing.example.com/draft",
        title: "Invoice draft",
        state: "ready",
        browserEpoch: "epoch-a",
        revision: 1,
        chromeTabId: 7,
        origin: "existing",
      },
    }));
    const tool = toolByName("browser_tabs");
    const res = await tool.execute(
      "call-17",
      { action: "attach", candidateId: "pcdt:profile-1:epoch-a:7" },
      undefined,
      undefined,
      makeCtx(),
    );
    expect(textOf(res.content)).toContain("tab-existing-1");
    const post = server.requests.find((r) => r.url === "/browser/v1/request");
    expect(post?.body).toMatchObject({ operation: { kind: "tabs.attach", candidateId: "pcdt:profile-1:epoch-a:7" } });
    await expect(
      tool.execute("call-18", { action: "attach" }, undefined, undefined, makeCtx()),
    ).rejects.toThrow(/candidateId/);
  });

  it("sends page.back for history back and never a goto to the old url", async () => {
    runtimeHandler(() => ({ text: "Went back to https://example.com/list", value: { url: "https://example.com/list", wentBack: true } }));
    const nav = toolByName("browser_navigate");
    const res = await nav.execute("call-19", { tabId: "tab-7", action: "back" }, undefined, undefined, makeCtx());
    const post = server.requests.find((r) => r.url === "/browser/v1/request");
    expect(post?.body).toMatchObject({ operation: { kind: "page.back", tabId: "tab-7" } });
    expect((post?.body as { operation: Record<string, unknown> }).operation.url).toBeUndefined();
    expect(textOf(res.content)).toContain("Went back");
  });

  it("activates an existing tab and lists child tabs by their source tab", async () => {
    runtimeHandler(() => ({ tab: { tabId: "tab-7", groupId: "g", sessionId: "s", profileId: "profile-1", url: "https://x", title: "X", state: "ready", browserEpoch: "e", revision: 1, chromeTabId: 1, sourceTabId: "tab-1" } }));
    const tool = toolByName("browser_tabs");
    await tool.execute("call-20", { action: "activate", tabId: "tab-7" }, undefined, undefined, makeCtx());
    const activate = server.requests.find((r) => r.url === "/browser/v1/request");
    expect(activate?.body).toMatchObject({ operation: { kind: "tabs.activate", tabId: "tab-7" } });

    await tool.execute("call-21", { action: "list", sourceTabId: "tab-1" }, undefined, undefined, makeCtx());
    const list = server.requests.filter((r) => r.url === "/browser/v1/request").at(-1);
    expect(list?.body).toMatchObject({ operation: { kind: "tabs.list", sourceTabId: "tab-1" } });
    // The source link is part of what the model sees, not just details.
    expect(textOf((await tool.execute("call-22", { action: "list", sourceTabId: "tab-1" }, undefined, undefined, makeCtx())).content)).toContain("tab-1");
  });

  // --- Pi-only discover pagination -----------------------------------------

  function discoverCandidates(count: number, activeIndex = -1) {
    return Array.from({ length: count }, (_v, i) => ({
      candidateId: `pcdt:profile-1:epoch-a:${i}`,
      profileId: "profile-1",
      profileLabel: "work@example.com",
      browser: "chrome",
      browserEpoch: "epoch-a",
      windowId: 3,
      active: i === activeIndex,
      windowFocused: i === activeIndex,
      chromeTabId: i,
      url: `https://example.com/tab/${i}`,
      title: `Tab ${i}`,
      managed: false,
      ownedByThisSession: false,
      attachable: true,
    }));
  }

  function structuredLine(text: string): Record<string, unknown> {
    const line = text.split("\n").find((l) => l.startsWith("{"));
    expect(line).toBeTruthy();
    return JSON.parse(line!) as Record<string, unknown>;
  }

  it("paginates discover locally: active first, total/returned/nextOffset/truncated, no new wire fields", async () => {
    runtimeHandler(() => ({
      text: "Discovered 145 existing tab(s) across 1 connected profile(s).",
      candidates: discoverCandidates(145, 144),
    }));
    const tool = toolByName("browser_tabs");
    const res = await tool.execute(
      "call-discover-page-1",
      { action: "discover", query: "tab", profileId: "profile-1", windowId: 3, includeManaged: false },
      undefined,
      undefined,
      makeCtx(),
    );
    const t = textOf(res.content);
    expect(t).toContain("total=145 returned=20 nextOffset=20 truncated=true");
    const parsed = structuredLine(t) as { candidates: Array<{ candidateId: string; active: boolean }> };
    expect(parsed.candidates).toHaveLength(20);
    // The active tab (last in runtime order) is surfaced before the byte budget.
    expect(parsed.candidates[0]).toMatchObject({ candidateId: "pcdt:profile-1:epoch-a:144", active: true });
    expect(res.details.discover).toMatchObject({
      total: 145,
      offset: 0,
      returned: 20,
      nextOffset: 20,
      truncated: true,
    });
    // Existing discover semantics are forwarded; offset/limit are Pi-only.
    const post = server.requests.find((r) => r.url === "/browser/v1/request");
    const op = (post?.body as { operation: Record<string, unknown> }).operation;
    expect(op).toMatchObject({
      kind: "tabs.discover",
      query: "tab",
      profileId: "profile-1",
      windowId: 3,
      includeManaged: false,
    });
    expect("offset" in op).toBe(false);
    expect("limit" in op).toBe(false);
  });

  it("walks every discover page without losing a single candidate id", async () => {
    const candidates = discoverCandidates(145);
    runtimeHandler(() => ({ candidates }));
    const tool = toolByName("browser_tabs");
    const seen: string[] = [];
    let offset = 0;
    for (let guard = 0; guard < 20; guard++) {
      const res = await tool.execute(
        `call-walk-${offset}`,
        { action: "discover", offset, limit: 20 },
        undefined,
        undefined,
        makeCtx(),
      );
      const parsed = structuredLine(textOf(res.content)) as { candidates: Array<{ candidateId: string }> };
      seen.push(...parsed.candidates.map((c) => c.candidateId));
      const page = res.details.discover as { nextOffset: number | null; truncated: boolean };
      if (!page.truncated) break;
      offset = page.nextOffset!;
    }
    expect(seen).toHaveLength(145);
    expect(new Set(seen).size).toBe(145);
    expect(new Set(seen)).toEqual(new Set(candidates.map((c) => c.candidateId)));
  });

  it("cuts an oversized discover page on bytes and points nextOffset at the first unseen entry", async () => {
    const multibyte = "超长标题用于字节预算测试".repeat(5_000); // far beyond one field clamp
    // Every candidate carries the huge multibyte title, so the requested page
    // cannot fit the byte budget and must be cut mid-page.
    const candidates = discoverCandidates(40).map((candidate) => ({ ...candidate, title: multibyte }));
    runtimeHandler(() => ({ candidates }));
    const tool = toolByName("browser_tabs");
    const first = await tool.execute("call-cut-1", { action: "discover", limit: 20 }, undefined, undefined, makeCtx());
    const firstText = textOf(first.content);
    const parsed = structuredLine(firstText) as { candidates: Array<{ candidateId: string }> };
    const page = first.details.discover as { returned: number; nextOffset: number; truncated: boolean };
    expect(page.returned).toBeGreaterThan(0);
    expect(page.returned).toBeLessThan(20);
    // nextOffset counts what was actually returned, not the requested page size.
    expect(page.nextOffset).toBe(page.returned);
    expect(page.truncated).toBe(true);
    expect(Buffer.byteLength(firstText, "utf8")).toBeLessThan(95_000);
    // The next page begins exactly at the first candidate that did not fit.
    expect(parsed.candidates.at(-1)!.candidateId).toBe(candidates[page.returned - 1].candidateId);
    const next = await tool.execute(
      "call-cut-2",
      { action: "discover", offset: page.nextOffset, limit: 20 },
      undefined,
      undefined,
      makeCtx(),
    );
    const nextParsed = structuredLine(textOf(next.content)) as { candidates: Array<{ candidateId: string }> };
    expect(nextParsed.candidates[0].candidateId).toBe(candidates[page.nextOffset].candidateId);
  });

  // --- human-facing renderers (invoked, not just present) -------------------

  function allTools(): RegisteredTool[] {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    return tools;
  }

  function toolOf(tools: RegisteredTool[], name: string): RegisteredTool {
    const tool = tools.find((t) => t.name === name);
    expect(tool, name).toBeTruthy();
    return tool!;
  }

  it("renders a compact call line and bounds expanded call arguments", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const nav = tools.find((t) => t.name === "browser_navigate")!;
    const folded = renderCallText(nav, { tabId: "ptab-mtwn3svh-5illhh1cdkl18", action: "back" }, false);
    expect(folded).toContain("back");
    expect(folded).not.toContain("ptab-mtwn3svh-5illhh1cdkl18");
    const expanded = renderCallText(
      nav,
      { tabId: "tab-1", action: "goto", url: `https://example.com/${"x".repeat(20_000)}` },
      true,
    );
    expect(Buffer.byteLength(expanded, "utf8")).toBeLessThan(6_000);

    // Raw values interpolated by a call summary are sanitized too.
    const groups = tools.find((t) => t.name === "browser_groups")!;
    const groupCall = renderCallText(
      groups,
      { action: "create", name: "\u001b[31mwork\u001b[0m\nsecond line" },
      false,
    );
    expect(groupCall).not.toContain("\u001b");
    expect(groupCall).toContain("work second line");
    const groupCallExpanded = renderCallText(groups, { action: "create", name: "\u001b[31mwork" }, true);
    expect(groupCallExpanded).not.toContain("\u001b");
    expect(groupCallExpanded).toContain("work");
  });

  it("sanitizes raw group/profile values at the folded-summary choke point", async () => {
    runtimeHandler((op) => {
      if (op.kind === "groups.create") {
        return {
          group: {
            groupId: "grp-1",
            sessionId: "s",
            profileId: "p",
            name: "\u001b[31mwork\u001b[0m\nsecond line",
            state: "ready",
            browserEpoch: "e",
            revision: 1,
          },
        };
      }
      return {
        profiles: [
          {
            profileId: "p",
            browser: "\u001b[32mchrome\u001b[0m",
            label: "Work \u001b]0;x\u0007profile",
            connected: true,
            browserEpoch: "e",
            capabilities: validCapabilities,
          },
        ],
      };
    });
    const tools = allTools();
    const groups = toolOf(tools, "browser_groups");
    const group = await groups.execute(
      "call-g",
      { action: "create", profileId: "p", name: "work" },
      undefined,
      undefined,
      makeCtx(),
    );
    const groupLines = renderResultText(groups, group, { expanded: false });
    expect(groupLines).not.toContain("\u001b");
    expect(groupLines).toContain("work second line");
    expect(groupLines.split("\n")).toHaveLength(2);

    const hugeGroup = {
      content: [{ type: "text" as const, text: "ok" }],
      details: { group: { groupId: "grp-2", name: "名".repeat(3_000), profileId: "p", state: "ready" } },
    };
    const hugeLine = renderResultText(groups, hugeGroup, { expanded: false });
    expect(Buffer.byteLength(hugeLine.split("\n")[0], "utf8")).toBeLessThan(700);

    const profiles = toolOf(tools, "browser_profiles");
    const profile = await profiles.execute("call-p", {}, undefined, undefined, makeCtx());
    const profileLine = renderResultText(profiles, profile, { expanded: false });
    expect(profileLine).not.toContain("\u001b");
    expect(profileLine).toContain("chrome");
  });

  it("shows complete bounded multiline errors expanded and an affordance collapsed", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const nav = tools.find((t) => t.name === "browser_navigate")!;
    const errorText = [
      "strict mode violation: selector header resolved to 2 elements",
      "\u001b[31msecond line with raw ESC\u001b[0m",
      "native select failed",
      "code=timeout · outcome=unknown",
    ].join("\n");
    const result = { content: [{ type: "text" as const, text: errorText }], details: {} };
    const expanded = renderResultText(nav, result, { expanded: true, isError: true });
    expect(expanded).not.toContain("\u001b");
    expect(expanded).toContain("second line with raw ESC");
    expect(expanded).toContain("native select failed");
    expect(expanded).toContain("outcome=unknown");
    const collapsed = renderResultText(nav, result, { expanded: false, isError: true });
    expect(collapsed).toContain("strict mode violation");
    expect(collapsed).not.toContain("native select failed");
    expect(collapsed).toMatch(/inspect output/);

    const huge = { content: [{ type: "text" as const, text: `head line\n${"E".repeat(300_000)}` }], details: {} };
    const hugeExpanded = renderResultText(nav, huge, { expanded: true, isError: true });
    expect(Buffer.byteLength(hugeExpanded, "utf8")).toBeLessThan(20_000);
    expect(hugeExpanded).toContain("head line");
  });

  it("strips real ANSI/control sequences and keeps opaque ids intact", async () => {
    runtimeHandler(() => ({
      text: `- button "Save" [aria-ref=e5]\n\u001b[31mred\u001b[0m warning \u001b]0;injected title\u0007 tail\nliteral \\u001b stays text`,
      snapshotId: "managed:ptab-mtwn3svh-5illhh1cdkl18:2:3:uuid",
    }));
    const snapshot = toolByName("browser_snapshot");
    const result = await snapshot.execute(
      "call-ansi",
      { tabId: "ptab-mtwn3svh-5illhh1cdkl18" },
      undefined,
      undefined,
      makeCtx(),
    );
    const expanded = renderResultText(snapshot, result, { expanded: true });
    expect(expanded).not.toContain("\u001b");
    expect(expanded).not.toContain("injected title");
    expect(expanded).toContain("red warning");
    expect(expanded).toContain("literal \\u001b stays text");
    expect(expanded).toContain("managed:ptab-mtwn3svh-5illhh1cdkl18:2:3:uuid");
    const folded = renderResultText(snapshot, result, { expanded: false });
    expect(folded).not.toContain("\u001b");
    expect(folded).toMatch(/…/);
  });

  it("sanitizes value string leaves before serializing so raw ESC is not shown as \\u001b junk", () => {
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const evaluate = tools.find((t) => t.name === "browser_evaluate")!;
    const rawEsc = {
      content: [{ type: "text" as const, text: "ok" }],
      details: { value: { nested: "\u001b[31mred\u001b[0m" } },
    };
    const folded = renderResultText(evaluate, rawEsc, { expanded: false, args: { tabId: "t" } });
    expect(folded).not.toContain("\u001b");
    expect(folded).toContain("red");
    const expanded = renderResultText(evaluate, rawEsc, { expanded: true, args: { tabId: "t" } });
    expect(expanded).not.toContain("\u001b");
    expect(expanded).toContain("red");

    // A literal backslash-u string is data, not a control sequence: preserved.
    const literal = {
      content: [{ type: "text" as const, text: "ok" }],
      details: { value: { lit: "\\u001b" } },
    };
    const literalOut = renderResultText(evaluate, literal, { expanded: true, args: { tabId: "t" } });
    expect(literalOut).toContain("\\\\u001b");
    expect(literalOut).not.toContain("\u001b");
  });

  it("bounds expanded success detail instead of dumping unlimited raw details", async () => {
    runtimeHandler(() => ({ text: "X".repeat(500_000), snapshotId: "snap-bounded" }));
    const snapshot = toolByName("browser_snapshot");
    const result = await snapshot.execute("call-big", { tabId: "tab-1" }, undefined, undefined, makeCtx());
    const expanded = renderResultText(snapshot, result, { expanded: true });
    expect(Buffer.byteLength(expanded, "utf8")).toBeLessThan(20_000);
    expect(expanded).toContain("snap-bounded");
  });

  it("shows browser_execute value and logs instead of a bare ok", async () => {
    runtimeHandler(() => ({ value: { rows: 3 }, logs: ["[log] one", "[error] boom"] }));
    const execute = toolByName("browser_execute");
    const result = await execute.execute(
      "call-exec",
      { tabId: "tab-1", code: "return { rows: 3 }" },
      undefined,
      undefined,
      makeCtx(),
    );
    const folded = renderResultText(execute, result, { expanded: false, args: { tabId: "tab-1" } });
    expect(folded).toContain("value");
    expect(folded).toContain("rows");
    expect(folded).toContain("2 log line(s)");
    expect(textOf(result.content)).toContain("\"rows\":3");
  });

  it("labels a filtered network list with matches and total retained, and keeps list a bare array", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string; operation: { kind: string; action?: string } };
      if (body.operation.action === "stop") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              value: { captureId: "cap-1", entries: [{ url: "https://a.example" }] },
              networkCapture: {
                status: "stopped",
                captureId: "cap-1",
                retainedCount: 7,
                droppedCount: 2,
                reason: "worker-interrupted",
              },
            },
          },
        };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: {
            value: [{ url: "https://a.example" }],
            networkCapture: { status: "active", retainedCount: 5, droppedCount: 0 },
          },
        },
      };
    });
    const tools = allTools();
    const network = toolOf(tools, "browser_network");
    const stopped = await network.execute(
      "call-stop",
      { tabId: "tab-1", action: "stop" },
      undefined,
      undefined,
      makeCtx(),
    );
    const stopFolded = renderResultText(network, stopped, { expanded: false, args: { action: "stop" } });
    expect(stopFolded).toContain("stopped");
    expect(stopFolded).toContain("7 retained");
    expect(stopFolded).toContain("2 dropped");
    expect(textOf(stopped.content)).toContain("network capture: status=stopped");
    expect(stopped.details.networkCapture).toMatchObject({ status: "stopped", retainedCount: 7, droppedCount: 2 });

    const listed = await network.execute(
      "call-list",
      { tabId: "tab-1", action: "list", filter: "a.example" },
      undefined,
      undefined,
      makeCtx(),
    );
    expect(Array.isArray(listed.details.value)).toBe(true);
    expect(textOf(listed.content)).toContain("\"value\":[");
    const listFolded = renderResultText(network, listed, { expanded: false, args: { action: "list" } });
    // One matching entry, five retained: the row must not claim five matches.
    expect(listFolded).toContain("1 request(s)");
    expect(listFolded).toContain("of 5 retained");
    expect(listFolded).not.toContain("5 request(s)");
  });

  it("shows the legacy network stop object count without metadata", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string };
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: {
            value: {
              captureId: "cap-legacy",
              entries: [{ url: "https://a.example" }, { url: "https://b.example" }, { url: "https://c.example" }],
            },
          },
        },
      };
    });
    const network = toolByName("browser_network");
    const result = await network.execute(
      "call-stop-legacy",
      { tabId: "tab-1", action: "stop" },
      undefined,
      undefined,
      makeCtx(),
    );
    const folded = renderResultText(network, result, { expanded: false, args: { action: "stop" } });
    expect(folded).toContain("stopped");
    expect(folded).toContain("3 retained");
  });

  it("caches observed page context per Pi session and never shows another session's title", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.create") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              tab: {
                tabId: "tab-ctx",
                groupId: "g",
                sessionId: "s",
                profileId: "p",
                url: "https://billing.example.com/draft",
                title: "Invoice draft",
                state: "ready",
                browserEpoch: "e",
                revision: 1,
                chromeTabId: 7,
              },
            },
          },
        };
      }
      return { json: { requestId: body.requestId, ok: true, data: {} } };
    });
    const tools = allTools();
    const tabs = toolOf(tools, "browser_tabs");
    const click = toolOf(tools, "browser_click");
    await tabs.execute(
      "call-create",
      { action: "create", groupId: "g", url: "https://billing.example.com/draft" },
      undefined,
      undefined,
      makeCtx("session-a"),
    );
    const clickA = await click.execute(
      "call-click-a",
      { tabId: "tab-ctx", selector: "#go" },
      undefined,
      undefined,
      makeCtx("session-a"),
    );
    const foldedA = renderResultText(click, clickA, {
      expanded: false,
      args: { tabId: "tab-ctx", selector: "#go" },
    });
    expect(foldedA).toContain("Invoice draft");
    expect(foldedA).toContain("billing.example.com");

    const clickB = await click.execute(
      "call-click-b",
      { tabId: "tab-ctx", selector: "#go" },
      undefined,
      undefined,
      makeCtx("session-b"),
    );
    const foldedB = renderResultText(click, clickB, {
      expanded: false,
      args: { tabId: "tab-ctx", selector: "#go" },
    });
    expect(foldedB).not.toContain("Invoice draft");
    expect(foldedB).not.toContain("billing.example.com");
  });

  it("session_shutdown drops only the shutting-down session's page context", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string; sessionId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.create") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              tab: {
                tabId: "tab-shared",
                groupId: "g",
                sessionId: body.sessionId,
                profileId: "p",
                url: `https://${body.sessionId}.example/`,
                title: body.sessionId === "session-a" ? "A title" : "B title",
                state: "ready",
                browserEpoch: "e",
                revision: 1,
                chromeTabId: 7,
              },
            },
          },
        };
      }
      return { json: { requestId: body.requestId, ok: true, data: {} } };
    });
    const { pi, tools, handlers } = makeMockPi();
    factory(pi as never);
    const tabs = tools.find((t) => t.name === "browser_tabs")!;
    const click = tools.find((t) => t.name === "browser_click")!;
    for (const sessionId of ["session-a", "session-b"]) {
      await tabs.execute(
        `call-create-${sessionId}`,
        { action: "create", groupId: "g", url: `https://${sessionId}.example/` },
        undefined,
        undefined,
        makeCtx(sessionId),
      );
    }
    const clickArgs = { tabId: "tab-shared", selector: "#go" };
    const clickA = await click.execute("call-click-a", clickArgs, undefined, undefined, makeCtx("session-a"));
    const clickB = await click.execute("call-click-b", clickArgs, undefined, undefined, makeCtx("session-b"));
    expect(renderResultText(click, clickA, { expanded: false, args: clickArgs })).toContain("A title");
    expect(renderResultText(click, clickB, { expanded: false, args: clickArgs })).toContain("B title");

    const shutdown = handlers.get("session_shutdown");
    expect(shutdown).toBeTruthy();
    await shutdown!({}, makeCtx("session-a"));

    // A's context is gone; B's title is retained.
    const afterA = renderResultText(click, clickA, { expanded: false, args: clickArgs });
    expect(afterA).not.toContain("A title");
    expect(afterA).not.toContain("session-a.example");
    expect(renderResultText(click, clickB, { expanded: false, args: clickArgs })).toContain("B title");
  });

  it("prefers the row's own page facts over cached context and updates the cache", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.create") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              tab: {
                tabId: "tab-p",
                groupId: "g",
                sessionId: "s",
                profileId: "p",
                url: "https://old.example/",
                title: "Old title",
                state: "ready",
                browserEpoch: "e",
                revision: 1,
                chromeTabId: 1,
              },
            },
          },
        };
      }
      if (body.operation.kind === "page.snapshot") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              text: "tree",
              snapshotId: "snap-p",
              pageInfo: { tabId: "tab-p", url: "https://new.example/", title: "New title" },
            },
          },
        };
      }
      return { json: { requestId: body.requestId, ok: true, data: {} } };
    });
    const { pi, tools } = makeMockPi();
    factory(pi as never);
    const tabs = tools.find((t) => t.name === "browser_tabs")!;
    const snapshot = tools.find((t) => t.name === "browser_snapshot")!;
    const click = tools.find((t) => t.name === "browser_click")!;
    await tabs.execute(
      "call-create-p",
      { action: "create", groupId: "g", url: "https://old.example/" },
      undefined,
      undefined,
      makeCtx("session-p"),
    );
    const snap = await snapshot.execute("call-snap-p", { tabId: "tab-p" }, undefined, undefined, makeCtx("session-p"));
    const snapRow = renderResultText(snapshot, snap, { expanded: false, args: { tabId: "tab-p" } });
    expect(snapRow).toContain("New title");
    expect(snapRow).not.toContain("Old title");
    // The observation also refreshed the cache for later rows without page facts.
    const clickResult = await click.execute(
      "call-click-p",
      { tabId: "tab-p", selector: "#go" },
      undefined,
      undefined,
      makeCtx("session-p"),
    );
    const clickRow = renderResultText(click, clickResult, {
      expanded: false,
      args: { tabId: "tab-p", selector: "#go" },
    });
    expect(clickRow).toContain("New title");
  });

  it("uses pageInfo for later rows without any extra browser request", async () => {
    let requestCount = 0;
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      const body = req.body as { requestId: string; operation: { kind: string } };
      requestCount++;
      if (body.operation.kind === "page.snapshot") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              text: "tree",
              snapshotId: "snap-pi",
              pageInfo: { tabId: "tab-pi", url: "https://news.example.com/a", title: "Latest news" },
            },
          },
        };
      }
      return { json: { requestId: body.requestId, ok: true, data: {} } };
    });
    const tools = allTools();
    const snapshot = toolOf(tools, "browser_snapshot");
    const click = toolOf(tools, "browser_click");
    const snap = await snapshot.execute("call-snap", { tabId: "tab-pi" }, undefined, undefined, makeCtx("session-pi"));
    expect(renderResultText(snapshot, snap, { expanded: false, args: { tabId: "tab-pi" } })).toContain("Latest news");
    const clickResult = await click.execute(
      "call-click",
      { tabId: "tab-pi", selector: "#go" },
      undefined,
      undefined,
      makeCtx("session-pi"),
    );
    const folded = renderResultText(click, clickResult, {
      expanded: false,
      args: { tabId: "tab-pi", selector: "#go" },
    });
    expect(folded).toContain("Latest news");
    expect(requestCount).toBe(2);
  });

  it("puts observed pageInfo into model-visible content and keeps value shape unchanged", async () => {
    runtimeHandler(() => ({
      value: { n: 1 },
      pageInfo: { tabId: "ptab-url", url: "https://news.example.com/a", title: "Latest news" },
    }));
    const evaluate = toolByName("browser_evaluate");
    const result = await evaluate.execute(
      "call-pageinfo",
      { tabId: "ptab-url", code: "return 1" },
      undefined,
      undefined,
      makeCtx(),
    );
    const parsed = structuredLine(textOf(result.content)) as {
      pageInfo?: { tabId: string; url: string; title?: string };
      value: unknown;
    };
    expect(parsed.pageInfo?.tabId).toBe("ptab-url");
    expect(parsed.pageInfo?.url).toBe("https://news.example.com/a");
    expect(parsed.value).toEqual({ n: 1 });
    expect(result.details.value).toEqual({ n: 1 });
  });

  it("shows the back action instead of an empty URL", async () => {
    runtimeHandler(() => ({ text: "Went back to https://example.com/list" }));
    const nav = toolByName("browser_navigate");
    const result = await nav.execute("call-back", { tabId: "tab-7", action: "back" }, undefined, undefined, makeCtx());
    const folded = renderResultText(nav, result, { expanded: false, args: { tabId: "tab-7", action: "back" } });
    expect(folded).toContain("✓ back");
  });

  it("keeps the screenshot image block and shows the saved path", async () => {
    runtimeHandler(() => ({
      images: [{ data: "aGVsbG8=", mimeType: "image/png" }],
      artifacts: [{ path: "/tmp/shot.png", mimeType: "image/png" }],
    }));
    const screenshot = toolByName("browser_screenshot");
    const ctx = { ...makeCtx(), model: { input: ["text", "image"] } };
    const result = await screenshot.execute(
      "call-shot",
      { tabId: "tab-1", path: "/tmp/shot.png" },
      undefined,
      undefined,
      ctx,
    );
    expect(result.content.some((c) => c.type === "image")).toBe(true);
    const folded = renderResultText(screenshot, result, { expanded: false, args: { tabId: "tab-1" } });
    expect(folded).toContain("/tmp/shot.png");
  });

  it("falls back to a short opaque id when no page context is known", async () => {
    runtimeHandler(() => ({
      tab: {
        tabId: "ptab-mtwn3svh-5illhh1cdkl18",
        groupId: "g",
        sessionId: "s",
        profileId: "p",
        url: "",
        title: "",
        state: "ready",
        browserEpoch: "e",
        revision: 1,
        chromeTabId: 1,
      },
    }));
    const tabs = toolByName("browser_tabs");
    const result = await tabs.execute(
      "call-create",
      { action: "create", groupId: "g", url: "about:blank" },
      undefined,
      undefined,
      makeCtx(),
    );
    const folded = renderResultText(tabs, result, { expanded: false, args: { action: "create" } });
    expect(folded).toContain("created");
    expect(folded).toContain("…illhh1cdkl18");
    const expanded = renderResultText(tabs, result, { expanded: true, args: { action: "create" } });
    expect(expanded).toContain("ptab-mtwn3svh-5illhh1cdkl18");
  });

  it("sends page.extract for the given tab and defaults the format to markdown", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.snapshot", "page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: { text: "# Example\n\nline two", value: { format: "markdown", truncated: false, totalBytes: 15 } },
        },
      };
    });
    const extract = toolByName("browser_extract");
    const result = await extract.execute("call-extract", { tabId: "tab-1" }, undefined, undefined, makeCtx());
    const operations = server.requests
      .filter((r) => r.url === "/browser/v1/request")
      .map((r) => (r.body as { operation: { kind: string } }).operation);
    expect(operations.map((op) => op.kind)).toEqual(["tabs.list", "page.extract"]);
    expect(operations[1]).toEqual({ kind: "page.extract", tabId: "tab-1", format: "markdown" });
    expect(textOf(result.content)).toContain("line two");
  });

  it("refuses browser_extract up front when the tab's profile does not advertise page.extract", async () => {
    const operations: string[] = [];
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) {
        return { json: { profiles: [profileWith(["page.snapshot", "page.evaluate"], "firefox")] } };
      }
      const body = req.body as { requestId: string; operation: { kind: string } };
      operations.push(body.operation.kind);
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return { json: { requestId: body.requestId, ok: true, data: { text: "reached the browser" } } };
    });
    const extract = toolByName("browser_extract");
    await expect(
      extract.execute("call-gate", { tabId: "tab-1" }, undefined, undefined, makeCtx()),
    ).rejects.toThrow(/does not advertise page\.extract/);
    // The gate is a read-only precheck: the extraction itself is never sent.
    expect(operations).toEqual(["tabs.list"]);
  });

  it("does not block browser_extract when the profile advertises no operation list", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(undefined)] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: { text: "extracted anyway", value: { format: "markdown", truncated: false, totalBytes: 16 } },
        },
      };
    });
    const extract = toolByName("browser_extract");
    const result = await extract.execute("call-no-list", { tabId: "tab-1" }, undefined, undefined, makeCtx());
    expect(textOf(result.content)).toContain("extracted anyway");
  });

  it("leaves an unknown tabId to the runtime instead of the capability gate", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: false,
          error: { code: "resource-not-found", message: "tab tab-1 not found", outcome: "not-started" },
        },
      };
    });
    const extract = toolByName("browser_extract");
    await expect(
      extract.execute("call-missing-tab", { tabId: "tab-1" }, undefined, undefined, makeCtx()),
    ).rejects.toThrow(/code=resource-not-found/);
  });

  it("reports the extract window, page metadata and the written artifact in model content", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: {
            text: "# Example\n\nline two",
            value: {
              format: "markdown",
              truncated: true,
              totalBytes: 52_311,
              title: "Example article",
              metadata: { siteName: "example.com", author: "A. Writer" },
            },
            artifacts: [
              {
                path: "/tmp/ex-artifacts/example-article.md",
                mimeType: "text/markdown",
                bytes: 52_311,
                label: "Example article",
              },
            ],
          },
        },
      };
    });
    const extract = toolByName("browser_extract");
    const result = await extract.execute(
      "call-extract-artifact",
      {
        tabId: "tab-1",
        format: "markdown",
        search: "line",
        offset: 10,
        limit: 20,
        path: "/tmp/ex-artifacts/example-article.md",
      },
      undefined,
      undefined,
      makeCtx(),
    );
    const post = server.requests
      .filter((r) => r.url === "/browser/v1/request")
      .map((r) => (r.body as { operation: unknown }).operation)
      .find((operation) => (operation as { kind: string }).kind === "page.extract");
    expect(post).toEqual({
      kind: "page.extract",
      tabId: "tab-1",
      format: "markdown",
      search: "line",
      offset: 10,
      limit: 20,
      path: "/tmp/ex-artifacts/example-article.md",
    });

    const text = textOf(result.content);
    expect(text).toContain("# Example");
    expect(text).toContain("format=markdown");
    expect(text).toContain('title="Example article"');
    expect(text).toContain("site=example.com");
    expect(text).toContain("author=A. Writer");
    expect(text).toContain("52311 bytes of extracted content");
    expect(text).toContain('window search="line" offset=10 limit=20');
    expect(text).toContain("truncated=true");
    expect(text).toContain("a window of the extraction, not the whole document");
    expect(text).toContain("artifacts: /tmp/ex-artifacts/example-article.md (text/markdown, 52311 bytes)");

    const folded = renderResultText(extract, result, { expanded: false, args: { tabId: "tab-1" } });
    expect(folded).toContain("markdown · 3 line(s)");
    expect(folded).toContain("# Example");
    expect(folded).toContain('"Example article"');
    expect(folded).toContain("site=example.com");
    expect(folded).toContain("truncated");
    expect(folded).toContain("/tmp/ex-artifacts/example-article.md (52311 bytes)");
    const expanded = renderResultText(extract, result, { expanded: true, args: { tabId: "tab-1" } });
    expect(expanded).toContain("line two");
  });

  it("marks a complete extraction as not truncated", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: { text: "whole document", value: { format: "text", truncated: false, totalBytes: 14 } },
        },
      };
    });
    const extract = toolByName("browser_extract");
    const result = await extract.execute(
      "call-complete",
      { tabId: "tab-1", format: "text" },
      undefined,
      undefined,
      makeCtx(),
    );
    const text = textOf(result.content);
    expect(text).toContain("format=text");
    expect(text).toContain("truncated=false");
    expect(text).not.toContain("a window of the extraction");
  });

  it("sends format assets-manifest with the requested images mode", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: { value: { format: "assets-manifest", truncated: false, totalBytes: 0, assets: [] } },
        },
      };
    });
    const extract = toolByName("browser_extract");
    await extract.execute(
      "call-assets-manifest",
      { tabId: "tab-1", format: "assets-manifest", images: "urls" },
      undefined,
      undefined,
      makeCtx(),
    );
    const post = server.requests
      .filter((r) => r.url === "/browser/v1/request")
      .map((r) => (r.body as { operation: unknown }).operation)
      .find((operation) => (operation as { kind: string }).kind === "page.extract");
    expect(post).toEqual({ kind: "page.extract", tabId: "tab-1", format: "assets-manifest", images: "urls" });
  });

  it("omits the images mode on the wire when it is none", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: { text: "no images", value: { format: "markdown", truncated: false, totalBytes: 10 } },
        },
      };
    });
    const extract = toolByName("browser_extract");
    await extract.execute(
      "call-images-none",
      { tabId: "tab-1", images: "none" },
      undefined,
      undefined,
      makeCtx(),
    );
    const post = server.requests
      .filter((r) => r.url === "/browser/v1/request")
      .map((r) => (r.body as { operation: unknown }).operation)
      .find((operation) => (operation as { kind: string }).kind === "page.extract");
    expect(post).toEqual({ kind: "page.extract", tabId: "tab-1", format: "markdown" });
  });

  it("refuses an images mode the Firefox profile does not advertise, before anything is downloaded", async () => {
    const operations: string[] = [];
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [firefoxProfile({ assetModes: ["urls"] })] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      operations.push(body.operation.kind);
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return { json: { requestId: body.requestId, ok: true, data: { text: "reached the browser" } } };
    });
    const extract = toolByName("browser_extract");
    const failure = await extract
      .execute("call-gate-save", { tabId: "tab-1", images: "save" }, undefined, undefined, makeCtx())
      .then(
        () => undefined,
        (error: Error) => error,
      );
    expect(failure?.message).toContain('does not advertise the asset mode "save"');
    // The profile is named so the model can tell which browser build to fix.
    expect(failure?.message).toContain("Default (firefox, profile-1)");
    expect(failure?.message).toContain("advertised asset modes: urls");
    // The gate is a read-only precheck: nothing is downloaded, nothing is sent.
    expect(operations).toEqual(["tabs.list"]);
  });

  it("sends the images mode to a Firefox profile that advertises it", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) {
        return { json: { profiles: [firefoxProfile({ assetModes: ["urls", "save"] })] } };
      }
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: {
            text: "saved",
            value: { format: "markdown", truncated: false, totalBytes: 5, failedAssets: [] },
          },
        },
      };
    });
    const extract = toolByName("browser_extract");
    const result = await extract.execute(
      "call-gate-ok",
      { tabId: "tab-1", images: "save" },
      undefined,
      undefined,
      makeCtx(),
    );
    const post = server.requests
      .filter((r) => r.url === "/browser/v1/request")
      .map((r) => (r.body as { operation: unknown }).operation)
      .find((operation) => (operation as { kind: string }).kind === "page.extract");
    expect(post).toEqual({ kind: "page.extract", tabId: "tab-1", format: "markdown", images: "save" });
    // An empty failedAssets is a report, not a warning: nothing to warn about.
    expect(textOf(result.content)).not.toContain("failed assets");
  });

  it("leaves images:none ungated on a Firefox profile that advertises no features", async () => {
    const operations: string[] = [];
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [firefoxProfile({})] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      operations.push(body.operation.kind);
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: { text: "extracted", value: { format: "markdown", truncated: false, totalBytes: 9 } },
        },
      };
    });
    const extract = toolByName("browser_extract");
    await extract.execute("call-none-ungated", { tabId: "tab-1" }, undefined, undefined, makeCtx());
    expect(operations).toEqual(["tabs.list", "page.extract"]);
  });

  it("leaves the images mode to the runtime when the tab's profile is not listed", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [] } };
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: false,
          error: {
            code: "unsupported-capability",
            message: "images save is not supported by this backend",
            outcome: "not-started",
          },
        },
      };
    });
    const extract = toolByName("browser_extract");
    // No capabilities to judge from: the request goes out and the runtime's own
    // unsupported-capability answer is what the model sees.
    await expect(
      extract.execute("call-relay-fallback", { tabId: "tab-1", images: "save" }, undefined, undefined, makeCtx()),
    ).rejects.toThrow(/code=unsupported-capability/);
  });

  it("reports the image manifest for format assets-manifest and for images:urls", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) return { json: { profiles: [profileWith(["page.extract"])] } };
      const body = req.body as { requestId: string; operation: { kind: string; format?: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      if (body.operation.format === "assets-manifest") {
        return {
          json: {
            requestId: body.requestId,
            ok: true,
            data: {
              value: {
                format: "assets-manifest",
                truncated: false,
                totalBytes: 0,
                assetCount: 3,
                // The manifest entries carry the intrinsic size under the wire
                // names both workers emit (collectPageAssets in the Chrome
                // worker, readAssetManifest in the Firefox worker).
                assets: [
                  {
                    src: "https://example.com/a.png",
                    currentSrc: "https://example.com/a.png",
                    srcset: "",
                    alt: "Chart",
                    naturalWidth: 640,
                    naturalHeight: 480,
                  },
                  {
                    src: "https://example.com/b.png",
                    currentSrc: "",
                    srcset: "",
                    alt: "",
                    naturalWidth: 0,
                    naturalHeight: 0,
                  },
                  {
                    // srcset-only image: no src attribute; the listing falls
                    // back to the rendered candidate in currentSrc.
                    src: "",
                    currentSrc: "https://example.com/c-2x.png",
                    srcset: "https://example.com/c.png 1x, https://example.com/c-2x.png 2x",
                    alt: "Srcset only",
                    naturalWidth: 0,
                    naturalHeight: 0,
                  },
                ],
              },
            },
          },
        };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: {
            text: "# Example\n\n![Chart](https://example.com/img-0.png)",
            value: {
              format: "markdown",
              truncated: false,
              totalBytes: 41,
              assetCount: 8,
              assets: Array.from({ length: 8 }, (_, i) => {
                return { src: `https://example.com/img-${i}.png`, naturalWidth: 0, naturalHeight: 0 };
              }),
            },
          },
        },
      };
    });
    const extract = toolByName("browser_extract");

    const manifest = await extract.execute(
      "call-manifest",
      { tabId: "tab-1", format: "assets-manifest" },
      undefined,
      undefined,
      makeCtx(),
    );
    const manifestText = textOf(manifest.content);
    expect(manifestText).toContain("format=assets-manifest");
    expect(manifestText).toContain(
      'assets: 3 image(s) · https://example.com/a.png alt="Chart" 640x480 · https://example.com/b.png · https://example.com/c-2x.png alt="Srcset only"',
    );
    // naturalWidth/naturalHeight are what the runtime sends: reading width/height
    // instead left every entry without a size. A zero pair means the image
    // reported no loaded dimensions, so no size is printed at all.
    expect(manifestText).not.toContain("0x0");
    const manifestRow = renderResultText(extract, manifest, {
      expanded: false,
      args: { tabId: "tab-1", format: "assets-manifest" },
    });
    // The manifest IS the payload here, so the row carries the listing.
    expect(manifestRow).toContain("assets-manifest · assets: 3 image(s) · https://example.com/a.png");

    const urls = await extract.execute(
      "call-urls",
      { tabId: "tab-1", images: "urls" },
      undefined,
      undefined,
      makeCtx(),
    );
    const urlsText = textOf(urls.content);
    expect(urlsText).toContain("images=urls");
    expect(urlsText).toContain("assets: 8 image(s) · https://example.com/img-0.png");
    expect(urlsText).toContain("… 3 more");
    const urlsRow = renderResultText(extract, urls, { expanded: false, args: { tabId: "tab-1", images: "urls" } });
    expect(urlsRow).toContain("markdown · 3 line(s)");
    expect(urlsRow).toContain("8 image(s)");
  });

  it("says a truncated manifest is truncated instead of presenting the listing as the whole page", async () => {
    runtimeHandler(() => ({
      text: "3 images found (listing the first ones)",
      value: {
        format: "assets-manifest",
        truncated: false,
        totalBytes: 120,
        assetCount: 3,
        assetsTruncated: true,
        assets: [
          { src: "https://example.com/img-0.png", alt: "Hero", naturalWidth: 1200, naturalHeight: 630 },
          { src: "https://example.com/img-1.png", alt: "", naturalWidth: 0, naturalHeight: 0 },
          { src: "https://example.com/img-2.png", alt: "", naturalWidth: 0, naturalHeight: 0 },
        ],
      },
    }));
    const extract = toolByName("browser_extract");
    const result = await extract.execute(
      "call-truncated-manifest",
      { tabId: "tab-1", format: "assets-manifest" },
      undefined,
      undefined,
      makeCtx(),
    );
    const text = textOf(result.content);
    expect(text).toContain(
      'assets: 3 image(s) (manifest truncated at 3 — the page has more images than this listing) · ' +
        'https://example.com/img-0.png alt="Hero" 1200x630 · https://example.com/img-1.png · https://example.com/img-2.png',
    );
    // The raw counters stay in the structured value for the model to read.
    expect(JSON.stringify(result.details.value)).toContain('"assetsTruncated":true');

    const row = renderResultText(extract, result, {
      expanded: false,
      args: { tabId: "tab-1", format: "assets-manifest" },
    });
    expect(row).toContain("manifest truncated at 3");
  });

  it("reports how many images a save run left over the per-request limit when it returns no manifest", async () => {
    // The relay writes the bytes, strips `savedAssets`, and may hand the model
    // the counters without an `assets` array to read.
    runtimeHandler(() => ({
      text: "# Example\n\n![Hero](/home/u/.pi-browser-use/artifacts/hero.png)",
      value: {
        format: "markdown",
        truncated: false,
        totalBytes: 60,
        assetCount: 40,
        assetsNotFetched: 20,
      },
      artifacts: [
        {
          path: "/home/u/.pi-browser-use/artifacts/hero.png",
          mimeType: "image/png",
          bytes: 1024,
          label: "Hero",
          sourceUrl: "https://example.com/img-0.png",
        },
      ],
    }));
    const extract = toolByName("browser_extract");
    const result = await extract.execute(
      "call-save-limit",
      { tabId: "tab-1", images: "save" },
      undefined,
      undefined,
      makeCtx(),
    );
    const text = textOf(result.content);
    expect(text).toContain("images=save");
    expect(text).toContain(
      "assets: 40 image(s) (20 image(s) not attempted — over the per-request save limit)",
    );
    expect(text).not.toContain("failed assets");

    const row = renderResultText(extract, result, { expanded: false, args: { tabId: "tab-1", images: "save" } });
    expect(row).toContain("40 image(s)");
  });

  it("lists saved image artifacts with their alt text and warns about failed images", async () => {
    server.setHandler((req) => {
      if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
      if (req.url.endsWith("/profiles")) {
        return { json: { profiles: [firefoxProfile({ assetModes: ["urls", "save"] })] } };
      }
      const body = req.body as { requestId: string; operation: { kind: string } };
      if (body.operation.kind === "tabs.list") {
        return { json: { requestId: body.requestId, ok: true, data: { tabs: [extractTab] } } };
      }
      return {
        json: {
          requestId: body.requestId,
          ok: true,
          data: {
            text: "# Example\n\n![Chart](/home/u/.pi-browser-use/artifacts/chart.png)",
            value: {
              format: "markdown",
              truncated: false,
              totalBytes: 120,
              assetCount: 1,
              assets: [
                {
                  src: "https://example.com/a.png",
                  currentSrc: "https://example.com/a.png",
                  srcset: "",
                  alt: "Chart",
                  naturalWidth: 640,
                  naturalHeight: 480,
                },
              ],
              failedAssets: [{ src: "https://example.com/broken.png", reason: "HTTP 403" }],
            },
            artifacts: [
              {
                path: "/home/u/.pi-browser-use/artifacts/chart.png",
                mimeType: "image/png",
                bytes: 2048,
                label: "Chart",
                sourceUrl: "https://example.com/a.png",
              },
            ],
          },
        },
      };
    });
    const extract = toolByName("browser_extract");
    const result = await extract.execute(
      "call-save",
      { tabId: "tab-1", images: "save" },
      undefined,
      undefined,
      makeCtx(),
    );
    const text = textOf(result.content);
    expect(text).toContain("images=save");
    expect(text).toContain('assets: 1 image(s) · https://example.com/a.png alt="Chart" 640x480');
    expect(text).toContain(
      'artifacts: /home/u/.pi-browser-use/artifacts/chart.png (image/png, 2048 bytes) "Chart"',
    );
    expect(text).toContain(
      "failed assets: 1 image(s) not saved · https://example.com/broken.png (HTTP 403) — the text keeps their original remote URLs",
    );
    expect(text).toContain("![Chart](/home/u/.pi-browser-use/artifacts/chart.png)");

    const folded = renderResultText(extract, result, { expanded: false, args: { tabId: "tab-1", images: "save" } });
    expect(folded).toContain("markdown · 3 line(s)");
    expect(folded).toContain("1 image(s)");
    expect(folded).toContain("chart.png (2048 bytes)");
    expect(folded).toContain("1 failed");

    const expanded = renderResultText(extract, result, { expanded: true, args: { tabId: "tab-1", images: "save" } });
    expect(expanded).toContain(
      'artifact: /home/u/.pi-browser-use/artifacts/chart.png (image/png, 2048 bytes) "Chart"',
    );
  });

  it("bounds the artifact descriptors printed in model content", async () => {
    runtimeHandler(() => ({
      text: "saved",
      value: { format: "markdown", truncated: false, totalBytes: 5 },
      artifacts: Array.from({ length: 12 }, (_, i) => {
        return { path: `/artifacts/img-${i}.png`, mimeType: "image/png", bytes: 100 + i, label: `image ${i}` };
      }),
    }));
    const extract = toolByName("browser_extract");
    const result = await extract.execute("call-many-artifacts", { tabId: "tab-1" }, undefined, undefined, makeCtx());
    const text = textOf(result.content);
    expect(text).toContain("/artifacts/img-9.png");
    expect(text).toContain("… 2 more");
    expect(text).not.toContain("img-10.png");
  });

  it("projects the extract and assets feature matrix into profile content and hides unrelated keys", async () => {
    runtimeHandler(() => ({
      profiles: [
        {
          ...validProfile,
          browser: "firefox",
          capabilities: {
            ...validCapabilities,
            supportedOperations: ["page.snapshot", "page.extract"],
            features: { extract: ["markdown", "text"], assets: ["urls"], unknownFeature: ["v2"] },
          },
        },
      ],
    }));
    const profiles = toolByName("browser_profiles");
    const result = await profiles.execute("call-features", {}, undefined, undefined, makeCtx());
    const content = JSON.parse(textOf(result.content)) as {
      profiles: Array<{ capabilities: Record<string, unknown> }>;
    };
    expect(content.profiles[0].capabilities.features).toEqual({
      extract: ["markdown", "text"],
      assets: ["urls"],
    });
    expect(content.profiles[0].capabilities.supportedOperations).toEqual(["page.snapshot", "page.extract"]);
  });

  it("keeps the compact profile shape when a peer advertises no features", async () => {
    runtimeHandler(() => ({ profiles: [profileWith(["page.snapshot"])] }));
    const profiles = toolByName("browser_profiles");
    const result = await profiles.execute("call-no-features", {}, undefined, undefined, makeCtx());
    const content = JSON.parse(textOf(result.content)) as {
      profiles: Array<{ capabilities: Record<string, unknown> }>;
    };
    expect(content.profiles[0].capabilities).not.toHaveProperty("features");
  });

  /**
   * browser_fill_form is the one tool that composes several runtime ops. It must
   * resolve EVERY strict selector before the first fill, give each op its own
   * requestId (the relay dedups by sessionId+requestId and rejects a reused id
   * with a different payload), and report per-field outcomes — including the
   * fields it never reached.
   */
  describe("browser_fill_form", () => {
    type WireOp = {
      requestId: string;
      operation: { kind: string; selector?: string; value?: string; snapshotId?: string };
    };
    type FieldOutcome = { selector: string; status: string; error?: string };
    type Report = {
      status: string;
      filled: number;
      failed: number;
      notAttempted: number;
      issue?: string;
      fields: FieldOutcome[];
    };

    const batchTabId = "tab-batch";
    const batchPageInfo = { tabId: batchTabId, url: "https://example.com/signup", title: "Sign up" };

    /** Wire runtime for the batch: per-selector resolution and fill verdicts. */
    function batchHandler({
      resolveFailure,
      resolveError,
      fillFailure,
    }: {
      resolveFailure?: (selector: string) => string | undefined;
      /** A batch-level refusal of the probe itself (e.g. unsupported-capability). */
      resolveError?: { code: string; message: string; outcome?: "not-started" | "unknown" };
      fillFailure?: (
        selector: string,
      ) => { message: string; code?: string; outcome?: "not-started" | "unknown" } | undefined;
    } = {}) {
      server.setHandler((req) => {
        if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
        if (req.url.endsWith("/profiles")) return { json: { profiles: [validProfile] } };
        const body = req.body as WireOp;
        const selector = body.operation.selector ?? "";
        if (body.operation.kind === "page.extract") {
          if (resolveError) {
            return {
              json: {
                requestId: body.requestId,
                ok: false,
                error: {
                  code: resolveError.code,
                  message: resolveError.message,
                  outcome: resolveError.outcome ?? "not-started",
                },
              },
            };
          }
          const message = resolveFailure?.(selector);
          if (message) {
            return {
              json: {
                requestId: body.requestId,
                ok: false,
                error: { code: "execution-failed", message, outcome: "not-started" },
              },
            };
          }
          return {
            json: {
              requestId: body.requestId,
              ok: true,
              data: { text: '<input id="a">', pageInfo: batchPageInfo },
            },
          };
        }
        if (body.operation.kind === "page.fill") {
          const failure = fillFailure?.(selector);
          if (failure) {
            return {
              json: {
                requestId: body.requestId,
                ok: false,
                error: {
                  code: failure.code ?? "execution-failed",
                  message: failure.message,
                  outcome: failure.outcome ?? "not-started",
                },
              },
            };
          }
          return {
            json: {
              requestId: body.requestId,
              ok: true,
              data: { text: "Filled the selected element", value: { url: batchPageInfo.url }, pageInfo: batchPageInfo },
            },
          };
        }
        return {
          json: {
            requestId: body.requestId,
            ok: false,
            error: { code: "invalid-request", message: `unexpected ${body.operation.kind}`, outcome: "not-started" },
          },
        };
      });
    }

    /** The page ops actually sent, in wire order. */
    function wireOps(): WireOp[] {
      return server.requests
        .filter((request) => request.url === "/browser/v1/request")
        .map((request) => request.body as WireOp);
    }

    function wireKinds(): string[] {
      return wireOps().map((op) => op.operation.kind);
    }

    /** The batch report is the text block after the one-line summary. */
    function reportOf(content: ContentBlock[]): Report {
      const texts = content.filter((c): c is { type: "text"; text: string } => c.type === "text");
      return JSON.parse(texts[1].text) as Report;
    }

    function fieldsOf(...selectors: string[]): Array<{ selector: string; value: string }> {
      return selectors.map((selector) => {
        return { selector, value: `value for ${selector}` };
      });
    }

    function textBlocks(content: ContentBlock[]): string[] {
      return content.filter((c): c is { type: "text"; text: string } => c.type === "text").map((c) => c.text);
    }

    it("resolves every selector before the first fill, one unique requestId per op", async () => {
      batchHandler();
      const tool = toolByName("browser_fill_form");
      const selectors = ["#name", 'role=textbox[name="Email"]', "text=Company"];
      const result = await tool.execute(
        "call-fill-form",
        { tabId: batchTabId, fields: fieldsOf(...selectors) },
        undefined,
        undefined,
        makeCtx(),
      );

      expect(wireKinds()).toEqual(["page.extract", "page.extract", "page.extract", "page.fill", "page.fill", "page.fill"]);
      const ops = wireOps();
      expect(new Set(ops.map((op) => op.requestId)).size).toBe(ops.length);
      expect(ops.filter((op) => op.operation.kind === "page.fill").map((op) => op.operation.selector)).toEqual(selectors);
      // Plain selectors only: no op of the batch may carry a snapshotId.
      expect(ops.every((op) => op.operation.snapshotId === undefined)).toBe(true);

      const report = reportOf(result.content);
      expect(report.status).toBe("filled");
      expect(report.filled).toBe(3);
      expect(report.failed).toBe(0);
      expect(report.notAttempted).toBe(0);
      expect(report.fields.map((field) => field.status)).toEqual(["filled", "filled", "filled"]);
      expect(textBlocks(result.content)[0]).toContain("Filled all 3 field(s)");
      // The report carries selectors and outcomes, never the field values.
      expect(textOf(result.content)).not.toContain("value for #name");
      expect(result.details.pageInfo).toEqual(batchPageInfo);
    });

    it("fills NOTHING and reports every unresolved selector when any selector fails", async () => {
      batchHandler({
        resolveFailure: (selector) => {
          if (selector === "#missing") return "Timeout 5000ms exceeded waiting for locator('#missing')";
          if (selector === ".ambiguous") return "strict mode violation: locator('.ambiguous') resolved to 2 elements";
          return undefined;
        },
      });
      const tool = toolByName("browser_fill_form");
      const result = await tool.execute(
        "call-reject",
        { tabId: batchTabId, fields: fieldsOf("#ok", "#missing", ".ambiguous") },
        undefined,
        undefined,
        makeCtx(),
      );

      expect(wireKinds()).toEqual(["page.extract", "page.extract", "page.extract"]);
      const report = reportOf(result.content);
      expect(report.status).toBe("rejected");
      expect(report.filled).toBe(0);
      expect(report.failed).toBe(2);
      expect(report.notAttempted).toBe(1);
      expect(report.fields.map((field) => field.status)).toEqual(["not-attempted", "failed", "failed"]);
      // Every failing selector is reported, with the runtime's own code/outcome.
      expect(report.fields[1].error).toContain("#missing");
      expect(report.fields[1].error).toContain("code=execution-failed");
      expect(report.fields[2].error).toContain("resolved to 2 elements");
      const text = textBlocks(result.content)[0];
      expect(text).toContain("Nothing was filled");
      expect(text).toContain("2 of 3 selector(s) did not resolve");
      // The summary already opens with "Nothing was filled": the issue must not
      // repeat it.
      expect(report.issue).toBe("2 of 3 selector(s) did not resolve to exactly one element");
    });

    it("rejects snapshot refs before sending a single page op", async () => {
      batchHandler();
      const tool = toolByName("browser_fill_form");
      const result = await tool.execute(
        "call-refs",
        { tabId: batchTabId, fields: fieldsOf("#plain", "aria-ref=e3", "  @e5") },
        undefined,
        undefined,
        makeCtx(),
      );

      expect(wireOps()).toEqual([]);
      const report = reportOf(result.content);
      expect(report.status).toBe("rejected");
      expect(report.issue).toContain("snapshot refs are not supported");
      expect(report.issue).toContain("aria-ref=e3");
      expect(report.issue).toContain("@e5");
      expect(report.fields).toHaveLength(3);
      expect(report.fields.every((field) => field.status === "not-attempted")).toBe(true);
      expect(textBlocks(result.content)[0]).toContain("Nothing was filled");
    });

    it("stops at the first failed fill and reports filled / failed / not attempted", async () => {
      batchHandler({
        fillFailure: (selector) => {
          return selector === "#email" ? { message: "Element is not editable" } : undefined;
        },
      });
      const tool = toolByName("browser_fill_form");
      const result = await tool.execute(
        "call-stop",
        { tabId: batchTabId, fields: fieldsOf("#name", "#email", "#phone") },
        undefined,
        undefined,
        makeCtx(),
      );

      // The third field is never sent: the page is no longer the state its
      // selector was resolved against.
      expect(wireKinds()).toEqual(["page.extract", "page.extract", "page.extract", "page.fill", "page.fill"]);
      const report = reportOf(result.content);
      expect(report.status).toBe("partial");
      expect(report.filled).toBe(1);
      expect(report.failed).toBe(1);
      expect(report.notAttempted).toBe(1);
      expect(report.fields.map((field) => field.status)).toEqual(["filled", "failed", "not-attempted"]);
      expect(report.fields[1].error).toContain("not editable");
      const text = textBlocks(result.content)[0];
      expect(text).toContain("stopped at field 2");
      expect(text).toContain("the 1 field(s) after it were not attempted");
    });

    it("carries outcome=unknown through and says the fill may have partially applied", async () => {
      batchHandler({
        fillFailure: () => {
          return { message: "request aborted before a response arrived", code: "outcome-unknown", outcome: "unknown" };
        },
      });
      const tool = toolByName("browser_fill_form");
      const result = await tool.execute(
        "call-unknown",
        { tabId: batchTabId, fields: fieldsOf("#a") },
        undefined,
        undefined,
        makeCtx(),
      );

      const report = reportOf(result.content);
      expect(report.status).toBe("failed");
      expect(report.filled).toBe(0);
      expect(report.fields[0].error).toContain("code=outcome-unknown");
      expect(report.fields[0].error).toContain("outcome=unknown");
      expect(textBlocks(result.content)[2]).toContain("may have partially applied");
      expect(result.details.partiallyApplied).toBe(true);
    });

    it("refuses an empty batch, an oversize batch and an empty selector without a page op", async () => {
      batchHandler();
      const tool = toolByName("browser_fill_form");
      const oversize = Array.from({ length: 31 }, (_unused, index) => {
        return { selector: `#field-${index}`, value: "x" };
      });
      const cases: Array<{ toolCallId: string; fields: unknown[]; expected: string }> = [
        { toolCallId: "call-empty", fields: [], expected: "at least one" },
        { toolCallId: "call-oversize", fields: oversize, expected: "limited to 30" },
        { toolCallId: "call-blank", fields: [{ selector: "   ", value: "x" }], expected: "empty selector" },
      ];

      for (const testCase of cases) {
        const result = await tool.execute(
          testCase.toolCallId,
          { tabId: batchTabId, fields: testCase.fields },
          undefined,
          undefined,
          makeCtx(),
        );
        const report = reportOf(result.content);
        expect(report.status, testCase.toolCallId).toBe("rejected");
        expect(report.issue, testCase.toolCallId).toContain(testCase.expected);
      }
      expect(wireOps()).toEqual([]);
    });

    it("fails the call on a transport failure during resolution instead of blaming every selector", async () => {
      server.setHandler((req) => {
        if (req.url.endsWith("/capabilities")) return { json: validCapabilities };
        if (req.url.endsWith("/profiles")) return { json: { profiles: [validProfile] } };
        return { status: 503, json: { error: "unavailable" } };
      });
      const tool = toolByName("browser_fill_form");

      await expect(
        tool.execute(
          "call-transport",
          { tabId: batchTabId, fields: fieldsOf("#a", "#b") },
          undefined,
          undefined,
          makeCtx(),
        ),
      ).rejects.toThrow(/filled nothing: resolving field 1 \("#a"\) failed/);
      // The batch stops at the first transport failure: no second resolve, no fill.
      expect(wireKinds()).toEqual(["page.extract"]);
    });

    it("fails the call when the probe itself is unsupported instead of blaming every selector", async () => {
      batchHandler({
        resolveError: {
          code: "unsupported-capability",
          message: "Firefox profile does not support page.extract",
          outcome: "not-started",
        },
      });
      const tool = toolByName("browser_fill_form");

      await expect(
        tool.execute(
          "call-unsupported",
          { tabId: batchTabId, fields: fieldsOf("#a", "#b") },
          undefined,
          undefined,
          makeCtx(),
        ),
      ).rejects.toThrow(
        /filled nothing: resolving field 1 \("#a"\) failed — Firefox profile does not support page\.extract · code=unsupported-capability · outcome=not-started.*page\.extract, which browser_fill_form needs.*browser_fill per field/,
      );
      // The refusal is about the probe, not the selectors: one attempt, no fill,
      // and no per-field blame hiding the real cause.
      expect(wireKinds()).toEqual(["page.extract"]);
    });

    it("stops the resolve pass at its batch budget and blames only the fields it never probed", async () => {
      const probeDelayMs = 250;
      // Every probe costs at least 250ms, so a 600ms budget trips before the
      // sixth field instead of burning 30 selector timeouts on a broken batch.
      server.setHandler(async (req) => {
        const body = req.body as WireOp;
        if (body.operation.kind === "page.extract") {
          await new Promise((resolve) => {
            setTimeout(resolve, probeDelayMs);
          });
          return {
            json: { requestId: body.requestId, ok: true, data: { text: '<input id="a">', pageInfo: batchPageInfo } },
          };
        }
        return {
          json: { requestId: body.requestId, ok: true, data: { text: "Filled", pageInfo: batchPageInfo } },
        };
      });

      // Driven through the exported batch: the budget is internal, not a
      // tool-schema knob.
      const result = await fillForm({
        client: new BrowserRuntimeClient({ baseUrl: server.baseUrl }),
        sessionId: "session-budget",
        cwd: undefined,
        signal: undefined,
        toolCallId: "call-budget",
        tabId: batchTabId,
        fields: fieldsOf("#a", "#b", "#c", "#d", "#e", "#f"),
        resolveBudgetMs: 600,
      });

      const report = reportOf(result.content);
      // Timing: probes at ~0/250/500ms, the next check trips at ~750ms.
      const extracts = wireKinds().filter((kind) => kind === "page.extract");
      expect(extracts.length).toBeGreaterThan(0);
      expect(extracts.length).toBeLessThan(6);
      expect(wireKinds()).not.toContain("page.fill");
      expect(report.status).toBe("rejected");
      expect(report.filled).toBe(0);
      // One probe per field the budget did not cut off: the un-probed tail is
      // blamed with the budget, the probed prefix stays un-attempted.
      expect(report.notAttempted).toBe(extracts.length);
      const stopped = report.fields.filter((field) => {
        return field.status === "failed";
      });
      expect(stopped).toHaveLength(6 - extracts.length);
      for (const field of stopped) {
        expect(field.error).toContain("resolution stopped early: exceeded the 0.6s batch resolve budget");
      }
    });

    it("passes the remaining resolve budget as each probe's timeoutMs", async () => {
      const timeouts: Array<number | undefined> = [];
      server.setHandler(async (req) => {
        const body = req.body as WireOp & { timeoutMs?: number };
        if (body.operation.kind === "page.extract") {
          timeouts.push(body.timeoutMs);
          await new Promise((resolve) => setTimeout(resolve, 40));
          return {
            json: { requestId: body.requestId, ok: true, data: { text: '<input id="a">', pageInfo: batchPageInfo } },
          };
        }
        return {
          json: { requestId: body.requestId, ok: true, data: { text: "Filled", pageInfo: batchPageInfo } },
        };
      });

      await fillForm({
        client: new BrowserRuntimeClient({ baseUrl: server.baseUrl }),
        sessionId: "session-budget-timeout",
        cwd: undefined,
        signal: undefined,
        toolCallId: "call-budget-timeout",
        tabId: batchTabId,
        fields: fieldsOf("#a", "#b", "#c"),
        resolveBudgetMs: 600,
      });

      expect(timeouts).toHaveLength(3);
      expect(timeouts[0]).toBeLessThanOrEqual(600);
      expect(timeouts[0]).toBeGreaterThan(400);
      expect(timeouts[1]!).toBeLessThan(timeouts[0]!);
      expect(timeouts[2]!).toBeLessThan(timeouts[1]!);
    });

    it("renders the batch row and the folded call line from its report", async () => {
      batchHandler({
        fillFailure: (selector) => {
          return selector === "#email" ? { message: "Element is not editable" } : undefined;
        },
      });
      const tool = toolByName("browser_fill_form");
      const result = await tool.execute(
        "call-render",
        { tabId: batchTabId, fields: fieldsOf("#name", "#email", "#phone") },
        undefined,
        undefined,
        makeCtx(),
      );

      const row = renderResultText(tool, result, { expanded: false, args: { tabId: batchTabId } });
      expect(row).toContain("filled 1/3 field(s)");
      const call = renderCallText(tool, { tabId: batchTabId, fields: fieldsOf("#name", "#email") }, false);
      expect(call).toContain("2 field(s)");
    });
  });
});

/**
 * Field validation runs before any runtime call, so it is testable on its own:
 * refs, empty selectors and size are refused with a reason that names what was
 * wrong instead of a bare "invalid".
 */
describe("fill-form field validation", () => {
  function problemOf(result: FillFormValidation): string {
    if (result.ok) throw new Error("expected the batch to be rejected");
    return result.problem;
  }

  it("accepts plain strict selectors, including empty values and engine selectors", () => {
    expect(
      validateFillFormFields({
        fields: [
          { selector: "#a", value: "x" },
          { selector: 'role=textbox[name="Email"]', value: "" },
          { selector: "text=Sign in", value: "x" },
          { selector: "internal:label=Phone", value: "x" },
        ],
      }),
    ).toEqual({ ok: true });
  });

  it("rejects every snapshot-ref form and names them, keeping plain selectors out of it", () => {
    const problem = problemOf(
      validateFillFormFields({
        fields: [
          { selector: "aria-ref=e3", value: "x" },
          { selector: "  @e5", value: "x" },
        ],
      }),
    );
    expect(problem).toContain("snapshot refs are not supported");
    expect(problem).toContain("aria-ref=e3");
    expect(problem).toContain("@e5");
    expect(problem).toContain("every fill invalidates the latest snapshot");
  });

  it("rejects an empty batch and one over the per-call size", () => {
    expect(problemOf(validateFillFormFields({ fields: [] }))).toContain("at least one");
    const oversize = Array.from({ length: MAX_FILL_FORM_FIELDS + 1 }, (_unused, index) => {
      return { selector: `#field-${index}`, value: "x" };
    });
    expect(problemOf(validateFillFormFields({ fields: oversize }))).toContain(`limited to ${MAX_FILL_FORM_FIELDS}`);
    expect(
      validateFillFormFields({
        fields: Array.from({ length: MAX_FILL_FORM_FIELDS }, (_unused, index) => {
          return { selector: `#field-${index}`, value: "x" };
        }),
      }),
    ).toEqual({ ok: true });
  });

  it("rejects an empty selector by its 1-based position", () => {
    const problem = problemOf(
      validateFillFormFields({
        fields: [
          { selector: "#a", value: "x" },
          { selector: "   ", value: "x" },
          { selector: "#c", value: "x" },
        ],
      }),
    );
    expect(problem).toContain("field(s) 2 have an empty selector");
  });
});

describe("PageContextStore bounds and isolation", () => {
  const page = (tabId: string) => ({ tabId, url: `https://example.com/${tabId}`, title: `T ${tabId}` });

  it("evicts the oldest tab at the per-session cap", () => {
    const store = new PageContextStore();
    for (let i = 0; i < 70; i++) store.observe("s1", page(`tab-${i}`));
    expect(store.lookup("s1", "tab-0")).toBeUndefined();
    expect(store.lookup("s1", "tab-5")).toBeUndefined();
    expect(store.lookup("s1", "tab-6")).toBeDefined();
    expect(store.lookup("s1", "tab-69")?.title).toBe("T tab-69");
  });

  it("caps the number of sessions and never crosses them", () => {
    const store = new PageContextStore();
    for (let i = 0; i < 20; i++) store.observe(`session-${i}`, page("tab"));
    expect(store.lookup("session-0", "tab")).toBeUndefined();
    expect(store.lookup("session-19", "tab")?.url).toContain("tab");
    expect(store.lookup("unrelated", "tab")).toBeUndefined();
  });

  it("clears one session without touching another", () => {
    const store = new PageContextStore();
    store.observe("a", page("tab"));
    store.observe("b", page("tab"));
    store.clear("a");
    expect(store.lookup("a", "tab")).toBeUndefined();
    expect(store.lookup("b", "tab")).toBeDefined();
  });
});
