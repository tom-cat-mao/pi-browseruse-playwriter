/**
 * Minimal real HTTP server for wire-contract tests. No mocked fetch: tests spin
 * up an actual node:http listener on an ephemeral port and point the client /
 * bootstrap at it, exercising real serialization, status codes, and streaming.
 *
 * Handlers receive the parsed request and return either a raw
 * { status, body } (body is JSON.stringified unless already a string) so tests
 * can assert 400/401/200-ok:false paths and malformed bodies.
 */
import http from "node:http";
import net from "node:net";

export type RecordedRequest = {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: unknown;
};

export type HandlerResult = { status?: number; json?: unknown; raw?: string; contentType?: string };
// A handler may instead take over the raw response — used to test bodies that
// arrive in chunks and then hang (mid-body abort) or slow error bodies.
export type StreamHandler = (req: RecordedRequest, res: http.ServerResponse) => void;
export type Handler = (req: RecordedRequest) => HandlerResult | Promise<HandlerResult>;

export type TestServer = {
  baseUrl: string;
  port: number;
  requests: RecordedRequest[];
  setHandler: (handler: Handler) => void;
  setStreamHandler: (handler: StreamHandler | null) => void;
  close: () => Promise<void>;
};

export async function startTestServer(initial?: Handler): Promise<TestServer> {
  const requests: RecordedRequest[] = [];
  let handler: Handler =
    initial ??
    (() => {
      return { status: 404, json: { error: "no handler" } };
    });
  let streamHandler: StreamHandler | null = null;

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      chunks.push(c);
    });
    req.on("end", () => {
      void (async () => {
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const body = ((): unknown => {
          if (!rawBody) return undefined;
          try {
            return JSON.parse(rawBody) as unknown;
          } catch {
            return rawBody;
          }
        })();
        const recorded: RecordedRequest = {
          method: req.method ?? "GET",
          url: req.url ?? "/",
          headers: req.headers,
          body,
        };
        requests.push(recorded);
        if (streamHandler) {
          streamHandler(recorded, res);
          return;
        }
        const result = await handler(recorded);
        const status = result.status ?? 200;
        const payload = result.raw !== undefined ? result.raw : JSON.stringify(result.json ?? null);
        res.writeHead(status, { "Content-Type": result.contentType ?? "application/json" });
        res.end(payload);
      })();
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("failed to bind test server");
  }
  const port = address.port;

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    port,
    requests,
    setHandler: (h: Handler) => {
      handler = h;
    },
    setStreamHandler: (h: StreamHandler | null) => {
      streamHandler = h;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      }),
  };
}

/**
 * Ephemeral loopback TCP listener that destroys every connection immediately:
 * deterministic `runtime-unreachable` without assuming port 1 is unbound.
 */
export async function startResettingServer(): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.destroy();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("failed to bind resetting server");
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      }),
  };
}

/** A valid v1 capabilities object for the managed contract. */
export const validCapabilities = {
  protocolVersion: 1,
  managedGroups: true,
  persistentOwnership: true,
  explicitTabs: true,
  isolatedExecution: true,
};

/** A valid connected profile. */
export const validProfile = {
  profileId: "profile-1",
  browser: "chrome",
  label: "Default",
  connected: true,
  browserEpoch: "epoch-1",
  capabilities: validCapabilities,
};
