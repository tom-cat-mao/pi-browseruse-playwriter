export declare const EXTENSION_IDS: string[];
export declare const FORK_EXTENSION_IDS: string[];
export declare const ALLOWED_EXTENSION_IDS: string[];
export declare const DEFAULT_BROWSER_RUNTIME_PORT = 19989;
export declare const DEFAULT_BROWSER_DATA_DIR: string;
export type BrowserRuntimeConfig = {
    host: string;
    port: number;
    token?: string;
    dataDir: string;
    logFilePath: string;
    cdpLogFilePath: string;
};
export declare function formatHostForUrl(host: string): string;
export declare function isLoopbackHost(host: string): boolean;
export declare function relayRequiresToken({ host, token }: {
    host: string;
    token?: string;
}): boolean;
/**
 * Resolve the managed runtime startup config from PI_BROWSER_* env vars.
 * The managed runtime never shares the legacy 19988 port or ~/.playwriter
 * data dir, so both can run side by side without cross-talk.
 */
export declare function resolveBrowserRuntimeConfig({ env, }?: {
    env?: Record<string, string | undefined>;
}): BrowserRuntimeConfig;
/**
 * Parse a relay host string into HTTP and WebSocket base URLs.
 * Supports both plain hostnames (appends port) and full URLs (uses as-is).
 *
 * Examples:
 *   "192.168.1.10"                        → http://192.168.1.10:19988, ws://192.168.1.10:19988
 *   "https://my-machine-tunnel.traforo.dev" → https://my-machine-tunnel.traforo.dev, wss://my-machine-tunnel.traforo.dev
 */
export declare function parseRelayHost(host: string, port?: number): {
    httpBaseUrl: string;
    wsBaseUrl: string;
};
export declare function getCdpUrl({ port, host, token, extensionId, }?: {
    port?: number;
    host?: string;
    token?: string;
    extensionId?: string | null;
}): string;
export declare function shouldAutoEnablePlaywriter(): boolean;
export declare const LOG_FILE_PATH: string;
export declare const LOG_CDP_FILE_PATH: string;
export declare const VERSION: string;
export declare function sleep(ms: number): Promise<void>;
//# sourceMappingURL=utils.d.ts.map