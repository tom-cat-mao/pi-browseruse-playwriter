import { type BrowserResponse, type ManagedCancelReason, type ManagedExecution, type ManagedExecutorPoolContract, type ManagedExecutorPoolOptions } from './browser-protocol.js';
/**
 * Abort reason the relay plants on the controller it passes into execute().
 * The relay aborts that controller before it reaches pool.cancel(), so the
 * signal listener must read the reason from the signal instead of classifying
 * every abort as a user cancel. Plain aborts (client disconnect, profile
 * disconnect, shutdown) stay `cancelled`.
 */
export declare class ManagedCancellation extends Error {
    readonly cancelReason: ManagedCancelReason;
    constructor(reason: ManagedCancelReason);
}
/**
 * Owns one killable Playwright worker per session/profile/connection epoch.
 * The pool never opens a browser itself and never asks a worker to close the
 * user's browser or context. Killing an active worker invalidates its control
 * connection, but cannot undo a CDP action already accepted by Chrome.
 */
export declare class ManagedExecutorPool implements ManagedExecutorPoolContract {
    private readonly options;
    private readonly workers;
    private readonly invalidations;
    private readonly pending;
    private nextCommandId;
    private disposed;
    constructor(options?: ManagedExecutorPoolOptions);
    execute(options: ManagedExecution & {
        signal?: AbortSignal;
    }): Promise<BrowserResponse>;
    cancel({ sessionId, requestId, reason, }: {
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
    private nextCommandIdValue;
    private installTaskCancellation;
    private enqueueTask;
    private getOrCreateWorker;
    private spawnWorker;
    private handleWorkerMessage;
    private handleWorkerFailure;
    private pumpWorker;
    private abortTask;
    private invalidateWorker;
    private performInvalidation;
    private finishFailedWorker;
    private notifyInvalidated;
    private trackInvalidation;
    private clearStartupTimeout;
    private cancelUnassignedTasks;
    private settleTask;
}
export declare function validateManagedExecutionTimeout({ timeoutMs: requestedTimeoutMs, }: {
    timeoutMs?: number;
}): {
    ok: true;
    timeoutMs: number;
} | {
    ok: false;
    message: string;
};
//# sourceMappingURL=managed-executor-pool.d.ts.map