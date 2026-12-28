import { type BrowserDomRequest, type BrowserRequest, type BrowserResponse, type BrowserTab, type ManagedCancelReason } from './browser-protocol.js';
import { type FirefoxAssetFetchRequest, type FirefoxAssetFetchResponse } from './firefox-executor-protocol.js';
export interface FirefoxExecution {
    request: BrowserRequest;
    tab: BrowserTab;
    connectionEpoch?: string;
    signal?: AbortSignal;
    sendDomRequest: (request: BrowserDomRequest) => Promise<BrowserResponse>;
    /**
     * Asset bytes live in the extension, never in the page: the runtime forwards
     * the worker's request over the extension connection. Optional so a runtime
     * that cannot carry the channel reports every image as failed instead of
     * dropping the extraction.
     */
    sendAssetRequest?: (request: FirefoxAssetFetchRequest) => Promise<FirefoxAssetFetchResponse>;
}
/** A killable JS process per session/profile/epoch; every DOM RPC stays bound to the outer request. */
export declare class FirefoxExecutorPool {
    private readonly workers;
    private readonly pending;
    private readonly terminations;
    private disposed;
    execute(options: FirefoxExecution): Promise<BrowserResponse>;
    cancel({ sessionId, requestId, reason }: {
        sessionId: string;
        requestId: string;
        reason?: ManagedCancelReason;
    }): Promise<void>;
    releaseSession({ sessionId }: {
        sessionId: string;
    }): Promise<void>;
    disconnectProfile({ profileId }: {
        profileId: string;
    }): Promise<void>;
    dispose(): Promise<void>;
    private enqueue;
    private spawn;
    private handleMessage;
    private isLeaseActive;
    private pump;
    private send;
    private abortTask;
    private invalidateMatching;
    private invalidate;
    private settle;
}
export declare function validateFirefoxExecutionTimeout({ timeoutMs: requestedTimeoutMs, }: {
    timeoutMs?: number;
}): string | null;
//# sourceMappingURL=firefox-executor-pool.d.ts.map