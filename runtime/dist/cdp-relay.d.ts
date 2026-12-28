import type { RelayServerEvents } from './cdp-types.js';
import { type CdpLogger } from './cdp-log.js';
import type { ManagedExecutorPoolContract } from './browser-protocol.js';
export type RelayServer = {
    /** Actual bound TCP port (differs from the requested port when listening on 0). */
    readonly port: number;
    close(): Promise<void>;
    on<K extends keyof RelayServerEvents>(event: K, listener: RelayServerEvents[K]): void;
    off<K extends keyof RelayServerEvents>(event: K, listener: RelayServerEvents[K]): void;
};
export declare function startPlayWriterCDPRelayServer({ port, host, token, logger, cdpLogger, cloudSessionsFilePath, managedExecutorPoolFactory, }?: {
    port?: number;
    host?: string;
    token?: string;
    logger?: {
        log(...args: any[]): void;
        error(...args: any[]): void;
    };
    cdpLogger?: CdpLogger;
    /** Cloud crash-recovery file; `false` disables it (tests). Defaults to legacy ~/.playwriter. */
    cloudSessionsFilePath?: string | false;
    /** Test seam / custom wiring for the managed isolated executor pool (owner C). */
    managedExecutorPoolFactory?: () => Promise<ManagedExecutorPoolContract>;
}): Promise<RelayServer>;
//# sourceMappingURL=cdp-relay.d.ts.map