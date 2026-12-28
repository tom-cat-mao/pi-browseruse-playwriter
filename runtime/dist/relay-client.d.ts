/**
 * Shared utilities for connecting to the relay server.
 * Used by both MCP and CLI.
 */
import { type BrowserCapabilities } from './browser-protocol.js';
export declare const RELAY_PORT: number;
/** Default port of the managed @tom-cat/pi-browser-runtime server. */
export declare const MANAGED_RUNTIME_PORT = 19989;
export type ExtensionStatus = {
    extensionId: string;
    stableKey?: string;
    browser: string | null;
    profile: {
        email: string;
        id: string;
    } | null;
    activeTargets: number;
    playwriterVersion: string | null;
};
export declare function getRelayServerVersion(port?: number): Promise<string | null>;
export type RelayProbeResult = {
    state: 'ready';
    version: string;
} | {
    state: 'occupied';
} | {
    state: 'unauthorized';
} | {
    state: 'unreachable';
};
/**
 * Build the HTTP base URL for a runtime host. Full URLs are used as-is (no
 * default port is injected into https tunnels); bare IPv6 hosts get brackets.
 */
export declare function formatManagedRuntimeBaseUrl({ host, port }: {
    host: string;
    port: number;
}): string;
/**
 * Probe a relay port. Only a valid /version payload counts as `ready`;
 * anything else that answers HTTP is `occupied`, 401/403 is `unauthorized`,
 * and network errors are `unreachable`. Callers must not kill processes based
 * on this result alone.
 */
export declare function probeRelayServer({ host, port, timeoutMs, }?: {
    host?: string;
    port?: number;
    timeoutMs?: number;
}): Promise<RelayProbeResult>;
export type ManagedRuntimeProbeResult = {
    state: 'ready';
    version: string | null;
    capabilities: BrowserCapabilities;
} | {
    state: 'incompatible';
    version: string | null;
    capabilities: BrowserCapabilities;
    missing: string[];
} | {
    state: 'unsupported';
    version: string | null;
} | {
    state: 'unauthorized';
} | {
    state: 'unreachable';
};
/**
 * Probe the managed runtime API on a port. A reachable protocol is not enough:
 * `ready` requires every required capability to be true. A listener that
 * speaks the protocol but lacks capabilities is `incompatible`, and one
 * without valid managed capabilities is `unsupported`.
 */
export declare function probeManagedRuntime({ host, port, token, timeoutMs, }?: {
    host?: string;
    port?: number;
    token?: string;
    timeoutMs?: number;
}): Promise<ManagedRuntimeProbeResult>;
/**
 * Poll /version until a relay responds or timeout expires.
 * Used during startup races where a relay may have bound the port
 * but isn't serving HTTP yet (issue #75).
 */
export declare function waitForRelayVersion({ port, timeoutMs, intervalMs, }?: {
    port?: number;
    timeoutMs?: number;
    intervalMs?: number;
}): Promise<string | null>;
export declare function getExtensionStatus(port?: number): Promise<{
    connected: boolean;
    activeTargets: number;
    playwriterVersion: string | null;
} | null>;
export declare function getExtensionsStatus(port?: number): Promise<ExtensionStatus[]>;
/**
 * Wait for at least one extension to appear in extensions status.
 * Returns connected extension entries, or [] on timeout.
 */
export declare function waitForConnectedExtensions(options?: {
    port?: number;
    timeoutMs?: number;
    pollIntervalMs?: number;
    logger?: {
        log: (...args: any[]) => void;
    };
}): Promise<ExtensionStatus[]>;
/**
 * Compare two semver versions. Returns:
 * - negative if v1 < v2
 * - 0 if v1 === v2
 * - positive if v1 > v2
 */
export declare function compareVersions(v1: string, v2: string): number;
/**
 * Check if the running playwriter package is older than the version the extension was built with.
 * The extension bundles the playwriter version at build time. If the extension reports a newer
 * version, it means the user's CLI/MCP needs updating.
 * Returns a warning message if outdated, null otherwise.
 */
export declare function getExtensionOutdatedWarning(extensionPlaywriterVersion: string | null | undefined): string | null;
export interface EnsureRelayServerOptions {
    logger?: {
        log: (...args: any[]) => void;
    };
    /**
     * If true, kill and restart the relay on version mismatch. Default: false.
     * A relay on a shared port may belong to another tool or the user's daily
     * setup, so clients never kill it based on a version string alone. Use the
     * explicit `forceRestart` path (playwriter serve restart) to replace it.
     */
    restartOnVersionMismatch?: boolean;
    /** Kill any running relay and start a new one, even if versions match. */
    forceRestart?: boolean;
    /** Pass additional environment variables to the relay server process */
    env?: Record<string, string>;
}
/**
 * Ensures the relay server is running. Starts it if not running.
 * Optionally restarts on version mismatch.
 * Concurrent calls within the same process are deduplicated.
 */
export declare function ensureRelayServer(options?: EnsureRelayServerOptions): Promise<true | undefined>;
export type EnsureManagedRuntimeOptions = {
    logger?: {
        log: (...args: unknown[]) => void;
    };
    port?: number;
    host?: string;
    token?: string;
    dataDir?: string;
    /** Extra environment variables merged before canonical PI_BROWSER_* values. */
    env?: Record<string, string>;
    additionalEnv?: Record<string, string>;
    timeoutMs?: number;
};
export type EnsureManagedRuntimeResult = {
    started: boolean;
    port: number;
    version: string | null;
    capabilities: BrowserCapabilities;
};
export declare function ensureManagedRuntime(options?: EnsureManagedRuntimeOptions): Promise<EnsureManagedRuntimeResult>;
//# sourceMappingURL=relay-client.d.ts.map