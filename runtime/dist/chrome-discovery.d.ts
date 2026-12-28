/**
 * Chrome instance discovery for direct CDP connections.
 *
 * Probes the default CDP port (9222) via GET /json/version.
 * If Chrome responds with a valid webSocketDebuggerUrl, the instance is usable.
 *
 * Chrome 136+ with chrome://inspect debugging returns 404 on all HTTP endpoints
 * but still accepts WebSocket connections on /devtools/browser/*. In that case
 * (status 'blocked'), we return a synthetic wsUrl — the actual WS connection
 * (which may trigger Chrome's approval dialog) only happens when the user
 * explicitly runs a command, not during discovery.
 *
 * For non-default ports or remote hosts, pass an explicit endpoint with
 * --direct host:port or --direct ws://....
 */
export interface DiscoveredInstance {
    browser: string;
    port: number;
    wsUrl: string;
    profiles: Array<{
        name: string;
        email: string;
    }>;
    dataDir: string | null;
}
export interface ParsedActivePort {
    port: number;
    wsPath: string;
}
/**
 * Parse the contents of a DevToolsActivePort file.
 * Format: line 1 = port number, line 2 = /devtools/browser/{guid}
 */
export declare function parseDevToolsActivePort(contents: string): ParsedActivePort | null;
/**
 * Probe a port via GET /json/version.
 * Returns the webSocketDebuggerUrl and browser name, or null.
 */
export declare function probePort(port: number, hostname?: string): Promise<{
    wsUrl: string;
    browser: string;
} | null>;
/**
 * Discover Chrome on the default CDP port (9222).
 *
 * Probes /json/version. If Chrome responds with valid CDP JSON, returns the
 * instance with full browser info. If Chrome returns 404 (Chrome 136+ with
 * chrome://inspect debugging), returns a synthetic instance — the browser
 * version is unknown until an actual WS connection is made.
 */
export declare function discoverChromeInstances(): Promise<DiscoveredInstance[]>;
/** Append a session ID to a /devtools/browser/ ws URL to make it unique.
 *  If the URL already has a full GUID path (e.g. from /json/version), return as-is. */
export declare function appendSessionToWsUrl(wsUrl: string, sessionId: string): string;
/**
 * Resolve a --direct input value to a WebSocket URL.
 *
 * Accepts:
 * - ws:// or wss:// URL — returned as-is
 * - host:port — probes /json/version to get the webSocketDebuggerUrl
 *
 * Throws with a clear message if the endpoint can't be resolved.
 */
export declare function resolveDirectInput(input: string): Promise<string>;
//# sourceMappingURL=chrome-discovery.d.ts.map