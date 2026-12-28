/**
 * Wire-contract tests for the BrowserRuntimeClient against a real local HTTP
 * server (no mocked fetch). Covers serialization, status-code mapping, runtime
 * response validation, output bounds, and cancellation semantics.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BrowserRuntimeClient,
  clampTimeout,
  MAX_REQUEST_TIMEOUT_MS,
  resolveRuntimeConfig,
  RuntimeRequestError,
  TRANSPORT_RESPONSE_GRACE_MS,
} from "../extensions/runtime-client.ts";
import { startResettingServer, startTestServer, validCapabilities, validProfile, type TestServer } from "./test-server.ts";

let server: TestServer;

beforeEach(async () => {
  server = await startTestServer();
});
afterEach(async () => {
  await server.close();
});

function client(token?: string): BrowserRuntimeClient {
  return new BrowserRuntimeClient({ baseUrl: server.baseUrl, token });
}

describe("resolveRuntimeConfig", () => {
  it("defaults to loopback:19989", () => {
    expect(resolveRuntimeConfig({})).toEqual({ baseUrl: "http://127.0.0.1:19989", token: undefined });
  });
  it("honors PI_BROWSER_PORT and PI_BROWSER_TOKEN", () => {
    expect(resolveRuntimeConfig({ PI_BROWSER_PORT: "20000", PI_BROWSER_TOKEN: "t" })).toEqual({
      baseUrl: "http://127.0.0.1:20000",
      token: "t",
    });
  });
  it("accepts a full URL host and a bare ipv6 host", () => {
    expect(resolveRuntimeConfig({ PI_BROWSER_HOST: "http://10.0.0.5:8080" }).baseUrl).toBe("http://10.0.0.5:8080");
    expect(resolveRuntimeConfig({ PI_BROWSER_HOST: "::1", PI_BROWSER_PORT: "9000" }).baseUrl).toBe("http://[::1]:9000");
  });
  it("rejects an out-of-range or non-numeric port", () => {
    for (const value of ["0", "nope", "0x10", "19989.5", "19989 "]) {
      expect(() => resolveRuntimeConfig({ PI_BROWSER_PORT: value })).toThrow(/PI_BROWSER_PORT/);
    }
  });
  it("rejects a PI_BROWSER_PORT that conflicts with an explicit URL port", () => {
    expect(
      resolveRuntimeConfig({ PI_BROWSER_HOST: "http://127.0.0.1:20000", PI_BROWSER_PORT: "20000" }).baseUrl,
    ).toBe("http://127.0.0.1:20000");
    expect(() =>
      resolveRuntimeConfig({ PI_BROWSER_HOST: "http://127.0.0.1:20000", PI_BROWSER_PORT: "20001" }),
    ).toThrow(/conflicts with port/);
  });
});

describe("clampTimeout", () => {
  it("caps at the max and drops invalid values", () => {
    expect(clampTimeout(999_999)).toBe(MAX_REQUEST_TIMEOUT_MS);
    expect(clampTimeout(5000)).toBe(5000);
    expect(clampTimeout(0)).toBeUndefined();
    expect(clampTimeout(-1)).toBeUndefined();
    expect(clampTimeout(undefined)).toBeUndefined();
  });
});

describe("getCapabilities", () => {
  it("parses a valid v1 capabilities body", async () => {
    server.setHandler(() => ({ json: validCapabilities }));
    await expect(client().getCapabilities()).resolves.toEqual(validCapabilities);
  });
  it("rejects a mismatched protocol version as protocol error", async () => {
    server.setHandler(() => ({ json: { ...validCapabilities, protocolVersion: 2 } }));
    await expect(client().getCapabilities()).rejects.toMatchObject({ category: "protocol" });
  });
  it("rejects a runtime that omits managed capabilities", async () => {
    server.setHandler(() => ({ json: { ...validCapabilities, managedGroups: false } }));
    await expect(client().getCapabilities()).rejects.toMatchObject({ category: "protocol" });
  });
  it("maps 401 to unauthorized", async () => {
    server.setHandler(() => ({ status: 401, json: { error: "nope" } }));
    await expect(client().getCapabilities()).rejects.toMatchObject({ category: "unauthorized", status: 401 });
  });
  it("sends the bearer token when configured", async () => {
    server.setHandler(() => ({ json: validCapabilities }));
    await client("secret").getCapabilities();
    expect(server.requests[0].headers.authorization).toBe("Bearer secret");
  });
  it("maps a closed port to runtime-unreachable without assuming port 1 is unbound", async () => {
    const closed = await startResettingServer();
    await closed.close();
    const port = Number(new URL(closed.baseUrl).port);
    const dead = new BrowserRuntimeClient({ baseUrl: `http://127.0.0.1:${port}` });
    await expect(dead.getCapabilities()).rejects.toMatchObject({ category: "runtime-unreachable" });
  });
  it("ignores unknown page operations but keeps the known ones and the feature matrix", async () => {
    // A peer that ships after this client (a future extension advertising an
    // operation this build has no code for) must not be able to fail the
    // connection just by advertising what it can do.
    const features = { extract: ["markdown", "text"], assets: ["urls", "save"], unknownFeature: ["v2"] };
    server.setHandler(() => ({
      json: {
        ...validCapabilities,
        supportedOperations: ["page.click", "page.extract", "tabs.create", "page.teleport"],
        features,
      },
    }));
    const caps = await client().getCapabilities();
    expect(caps.supportedOperations).toEqual(["page.click", "page.extract"]);
    expect(caps.features).toEqual(features);
  });
  it("keeps capability keys it does not know instead of rejecting the peer", async () => {
    const futureCapabilities = { ...validCapabilities, negotiationVersion: 2, limits: { tabs: 8 } };
    server.setHandler(() => ({ json: futureCapabilities }));
    await expect(client().getCapabilities()).resolves.toEqual(futureCapabilities);
  });
  it("rejects malformed supportedOperations or features shapes as protocol errors", async () => {
    const invalidCapabilities = [
      { supportedOperations: "page.click" },
      { supportedOperations: [123] },
      { supportedOperations: ["x".repeat(101)] },
      { supportedOperations: Array.from({ length: 33 }, () => { return "page.click"; }) },
      { features: "extract" },
      { features: ["extract"] },
      { features: { extract: "markdown" } },
      { features: { extract: [123] } },
      { features: { extract: ["x".repeat(101)] } },
      { features: { extract: Array.from({ length: 33 }, () => { return "markdown"; }) } },
      { features: { ["x".repeat(101)]: ["markdown"] } },
      { features: Object.fromEntries(Array.from({ length: 33 }, (_unused, i) => { return [`f${i}`, ["v"]]; })) },
    ];
    for (const invalid of invalidCapabilities) {
      server.setHandler(() => {
        return { json: { ...validCapabilities, ...invalid } };
      });
      await expect(client().getCapabilities()).rejects.toMatchObject({ category: "protocol" });
    }
  });
});

describe("listProfiles", () => {
  it("validates each profile including nested capabilities", async () => {
    server.setHandler(() => ({ json: { profiles: [validProfile] } }));
    const profiles = await client().listProfiles();
    expect(profiles).toHaveLength(1);
    expect(profiles[0].profileId).toBe("profile-1");
  });
  it("rejects a profile with broken nested capabilities", async () => {
    const bad = { ...validProfile, capabilities: { ...validCapabilities, explicitTabs: "yes" } };
    server.setHandler(() => ({ json: { profiles: [bad] } }));
    await expect(client().listProfiles()).rejects.toMatchObject({ category: "protocol" });
  });
  it("accepts Firefox backend capabilities alongside an older Chrome profile", async () => {
    const firefoxProfile = {
      ...validProfile,
      profileId: "profile-firefox",
      browser: "firefox",
      capabilities: {
        ...validCapabilities,
        backend: "webextension",
        inputMode: "dom",
        snapshotMode: "dom-aria",
        executeMode: "dom-compatible",
        evaluateWorld: "isolated",
        supportedOperations: ["page.snapshot", "page.evaluate"],
        limitations: ["DOM input cannot create trusted user events."],
      },
    };
    server.setHandler(() => {
      return { json: { profiles: [validProfile, firefoxProfile] } };
    });
    await expect(client().listProfiles()).resolves.toEqual([validProfile, firefoxProfile]);
  });
  it("tolerates unknown page operations and keeps features on a newer profile", async () => {
    const newerProfile = {
      ...validProfile,
      profileId: "profile-newer",
      capabilities: {
        ...validCapabilities,
        supportedOperations: ["page.snapshot", "page.extract", "page.teleport"],
        features: { extract: ["markdown"], unknownFeature: ["v2"] },
      },
    };
    server.setHandler(() => ({ json: { profiles: [newerProfile] } }));
    const profiles = await client().listProfiles();
    expect(profiles[0].capabilities.supportedOperations).toEqual(["page.snapshot", "page.extract"]);
    expect(profiles[0].capabilities.features).toEqual({ extract: ["markdown"], unknownFeature: ["v2"] });
  });
  it("rejects invalid or unbounded optional backend capabilities", async () => {
    // Operations this client has no code for (a future page operation, a control
    // operation) are deliberately not in this list: they are ignored, not
    // rejected — see the getCapabilities tests.
    const invalidCapabilities = [
      { backend: "remote-agent" },
      { inputMode: true },
      { snapshotMode: "cdp" },
      { executeMode: "unrestricted" },
      { evaluateWorld: "extension-background" },
      { existingTabControl: "yes" },
      { limitations: "DOM input" },
      { limitations: ["x".repeat(2_001)] },
      { limitations: Array.from({ length: 33 }, () => { return "bounded"; }) },
      { supportedOperations: "page.click" },
    ];
    for (const invalid of invalidCapabilities) {
      server.setHandler(() => {
        return { json: { profiles: [{ ...validProfile, capabilities: { ...validCapabilities, ...invalid } }] } };
      });
      await expect(client().listProfiles()).rejects.toMatchObject({ category: "protocol" });
    }
  });
});

describe("request", () => {
  it("POSTs a well-formed BrowserRequest and returns data on ok:true", async () => {
    server.setHandler((req) => ({
      json: { requestId: (req.body as { requestId: string }).requestId, ok: true, data: { group: group() } },
    }));
    const data = await client().request({
      requestId: "call-1",
      sessionId: "session-uuid",
      operation: { kind: "groups.create", profileId: "profile-1", name: "work" },
    });
    expect(data.group?.groupId).toBe("g1");
    const sent = server.requests[0];
    expect(sent.method).toBe("POST");
    expect(sent.url).toBe("/browser/v1/request");
    expect(sent.body).toMatchObject({
      requestId: "call-1",
      sessionId: "session-uuid",
      operation: { kind: "groups.create", profileId: "profile-1", name: "work" },
    });
  });

  it("throws an operation error carrying code + outcome on ok:false", async () => {
    server.setHandler((req) => ({
      json: {
        requestId: (req.body as { requestId: string }).requestId,
        ok: false,
        error: { code: "stale-snapshot", message: "snapshot expired", outcome: "not-started" },
      },
    }));
    await expect(
      client().request({ requestId: "c", sessionId: "s", operation: { kind: "page.click", tabId: "t", selector: "#x" } }),
    ).rejects.toMatchObject({ category: "operation", code: "stale-snapshot", outcome: "not-started" });
  });

  it("tolerates unknown result fields and the extended artifact shape", async () => {
    const artifacts = [
      {
        path: "artifacts/example.md",
        mimeType: "text/markdown",
        bytes: 1_024,
        label: "Example page",
        sourceUrl: "https://example.com/",
      },
    ];
    server.setHandler((req) => ({
      json: {
        requestId: (req.body as { requestId: string }).requestId,
        ok: true,
        data: { text: "hello", artifacts, futureField: { nested: [1, 2] } },
      },
    }));
    const data = await client().request({ requestId: "c", sessionId: "s", operation: { kind: "profiles.list" } });
    expect(Object.keys(data).sort()).toEqual(["artifacts", "futureField", "text"]);
    expect(data.artifacts).toEqual(artifacts);
    expect(data.text).toBe("hello");
  });

  it("rejects a response whose requestId does not echo the request", async () => {
    server.setHandler(() => ({ json: { requestId: "other", ok: true, data: {} } }));
    await expect(
      client().request({ requestId: "mine", sessionId: "s", operation: { kind: "profiles.list" } }),
    ).rejects.toMatchObject({ category: "protocol" });
  });

  it("rejects a success payload with a wrongly-typed images array", async () => {
    server.setHandler((req) => ({
      json: { requestId: (req.body as { requestId: string }).requestId, ok: true, data: { images: [{ data: 5 }] } },
    }));
    await expect(
      client().request({ requestId: "c", sessionId: "s", operation: { kind: "page.screenshot", tabId: "t" } }),
    ).rejects.toMatchObject({ category: "protocol" });
  });

  it("maps HTTP 400 to bad-request", async () => {
    server.setHandler(() => ({ status: 400, json: { error: "bad" } }));
    await expect(
      client().request({ requestId: "c", sessionId: "s", operation: { kind: "profiles.list" } }),
    ).rejects.toMatchObject({ category: "bad-request", status: 400 });
  });

  it("caps timeoutMs into the request body", async () => {
    server.setHandler((req) => ({
      json: { requestId: (req.body as { requestId: string }).requestId, ok: true, data: {} },
    }));
    await client().request({
      requestId: "c",
      sessionId: "s",
      operation: { kind: "profiles.list" },
      timeoutMs: 999_999,
    });
    expect((server.requests[0].body as { timeoutMs: number }).timeoutMs).toBe(MAX_REQUEST_TIMEOUT_MS);
  });

  it("accepts the frozen optional pageInfo/networkCapture metadata", async () => {
    server.setHandler((req) => ({
      json: {
        requestId: (req.body as { requestId: string }).requestId,
        ok: true,
        data: {
          pageInfo: { tabId: "ptab-1", url: "https://example.com/", title: "Example" },
          networkCapture: {
            status: "interrupted",
            captureId: "cap-9",
            retainedCount: 12,
            droppedCount: 3,
            reason: "worker-interrupted",
          },
        },
      },
    }));
    const data = await client().request({
      requestId: "c",
      sessionId: "s",
      operation: { kind: "page.network", tabId: "t", action: "list" },
    });
    expect(data.pageInfo).toEqual({ tabId: "ptab-1", url: "https://example.com/", title: "Example" });
    expect(data.networkCapture).toEqual({
      status: "interrupted",
      captureId: "cap-9",
      retainedCount: 12,
      droppedCount: 3,
      reason: "worker-interrupted",
    });
  });

  it("rejects malformed pageInfo/networkCapture metadata as protocol errors", async () => {
    const request = () =>
      client().request({ requestId: "c", sessionId: "s", operation: { kind: "profiles.list" } });
    server.setHandler((req) => ({
      json: {
        requestId: (req.body as { requestId: string }).requestId,
        ok: true,
        data: { networkCapture: { status: "gone", retainedCount: 1, droppedCount: 0 } },
      },
    }));
    await expect(request()).rejects.toMatchObject({ category: "protocol" });

    server.setHandler((req) => ({
      json: {
        requestId: (req.body as { requestId: string }).requestId,
        ok: true,
        data: { networkCapture: { status: "active", retainedCount: -1, droppedCount: 0 } },
      },
    }));
    await expect(request()).rejects.toMatchObject({ category: "protocol" });

    server.setHandler((req) => ({
      json: {
        requestId: (req.body as { requestId: string }).requestId,
        ok: true,
        data: { pageInfo: { tabId: "ptab-1" } },
      },
    }));
    await expect(request()).rejects.toMatchObject({ category: "protocol" });
  });

  it("surfaces outcome:unknown when a mutating request is aborted mid-flight", async () => {    // Never respond, so the caller's signal aborts the in-flight POST.
    server.setHandler(() => new Promise<never>(() => {}) as never);
    const ac = new AbortController();
    const p = client().request({
      requestId: "c",
      sessionId: "s",
      operation: { kind: "page.navigate", tabId: "t", url: "https://example.com" },
      signal: ac.signal,
    });
    ac.abort(new Error("user cancelled"));
    await expect(p).rejects.toMatchObject({ category: "timeout", outcome: "unknown" });
  });

  it("surfaces outcome:unknown when a mutating request aborts mid-BODY (headers already sent)", async () => {
    // Send headers + a partial chunk, then hang. The abort fires while the body
    // stream is being read — the boundary must still classify it as timeout
    // + outcome:unknown, not a raw AbortError leaking out.
    server.setStreamHandler((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"requestId":"c","ok":true,"da');
      // never end
    });
    const ac = new AbortController();
    const p = client().request({
      requestId: "c",
      sessionId: "s",
      operation: { kind: "page.click", tabId: "t", selector: "#go" },
      signal: ac.signal,
    });
    await new Promise((r) => setTimeout(r, 50));
    ac.abort(new Error("user cancelled mid-body"));
    await expect(p).rejects.toMatchObject({ category: "timeout", outcome: "unknown" });
  });

  it("does NOT attach an outcome when a read (capabilities) aborts mid-body", async () => {
    server.setStreamHandler((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"protocolVersi');
    });
    const ac = new AbortController();
    const p = client().getCapabilities({ signal: ac.signal });
    await new Promise((r) => setTimeout(r, 50));
    ac.abort(new Error("cancelled"));
    const err = await p.catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RuntimeRequestError);
    expect((err as RuntimeRequestError).category).toBe("timeout");
    expect((err as RuntimeRequestError).outcome).toBeUndefined();
  });

  it("classifies a slow HTTP error body that aborts as timeout+unknown for a mutating request", async () => {
    // Non-2xx status, but the error body itself stalls; aborting during that
    // read must still be treated as mutating timeout (the action may have run).
    server.setStreamHandler((_req, res) => {
      res.writeHead(500, { "Content-Type": "text/plain" });
      res.write("internal error deta");
    });
    const ac = new AbortController();
    const p = client().request({
      requestId: "c",
      sessionId: "s",
      operation: { kind: "page.fill", tabId: "t", selector: "#x", value: "v" },
      signal: ac.signal,
    });
    await new Promise((r) => setTimeout(r, 50));
    ac.abort(new Error("cancelled during error body"));
    await expect(p).rejects.toMatchObject({ category: "timeout", outcome: "unknown" });
  });

  it("surfaces a mid-body stream failure as a transport error, never a fake success", async () => {
    server.setStreamHandler((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"requestId":"c","ok":true,"da');
      res.destroy();
    });
    const err = await client()
      .request({ requestId: "c", sessionId: "s", operation: { kind: "page.click", tabId: "t", selector: "#x" } })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RuntimeRequestError);
    // Never reported as a business operation result; it is a transport failure.
    expect(["runtime-unreachable", "protocol"]).toContain((err as RuntimeRequestError).category);
  });

  it("waits past the operation deadline so the runtime can return its typed timeout", async () => {
    // The runtime answers after its own 30ms deadline with a typed error; the
    // client must not abort the socket at the same instant.
    server.setHandler(
      (req) =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                json: {
                  requestId: (req.body as { requestId: string }).requestId,
                  ok: false,
                  error: { code: "timeout", message: "operation timed out", outcome: "unknown" },
                },
              }),
            80,
          );
        }),
    );
    const started = Date.now();
    await expect(
      client().request({
        requestId: "c",
        sessionId: "s",
        operation: { kind: "page.click", tabId: "t", selector: "#x" },
        timeoutMs: 30,
      }),
    ).rejects.toMatchObject({ category: "operation", code: "timeout", outcome: "unknown" });
    expect(Date.now() - started).toBeLessThan(500);
  });

  it("keeps the transport grace finite and bounded", () => {
    expect(Number.isFinite(TRANSPORT_RESPONSE_GRACE_MS)).toBe(true);
    expect(TRANSPORT_RESPONSE_GRACE_MS).toBeGreaterThan(0);
    expect(TRANSPORT_RESPONSE_GRACE_MS).toBeLessThanOrEqual(30_000);
  });

  it("keeps a caller abort immediate through the response body read", async () => {
    server.setStreamHandler((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.write('{"requestId":"c","ok":true,"da');
      // never ends
    });
    const ac = new AbortController();
    const p = client().request({
      requestId: "c",
      sessionId: "s",
      operation: { kind: "page.click", tabId: "t", selector: "#x" },
      timeoutMs: 30_000,
      signal: ac.signal,
    });
    await new Promise((r) => setTimeout(r, 50));
    const started = Date.now();
    ac.abort(new Error("user cancelled mid-body"));
    await expect(p).rejects.toMatchObject({ category: "timeout", outcome: "unknown" });
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("cancel", () => {
  it("issues a request.cancel with a fresh id and swallows failures", async () => {
    server.setHandler((req) => ({
      json: { requestId: (req.body as { requestId: string }).requestId, ok: true, data: {} },
    }));
    await client().cancel({ sessionId: "s", requestId: "c:cancel", targetRequestId: "c" });
    expect(server.requests[0].body).toMatchObject({
      requestId: "c:cancel",
      operation: { kind: "request.cancel", targetRequestId: "c" },
    });
  });
});

function group() {
  return {
    groupId: "g1",
    sessionId: "s",
    profileId: "profile-1",
    name: "work",
    state: "ready",
    browserEpoch: "e1",
    revision: 1,
  };
}

// Type-only guard: RuntimeRequestError is exported and instanceof-checkable.
it("RuntimeRequestError is an Error subclass", () => {
  const e = new RuntimeRequestError("protocol", "x");
  expect(e).toBeInstanceOf(Error);
  expect(e.name).toBe("RuntimeRequestError");
});
