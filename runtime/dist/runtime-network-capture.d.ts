import type { BrowserNetworkCaptureMetadata, BrowserTab } from './browser-protocol.js';
export declare const RUNTIME_NETWORK_MAX_ENTRIES = 500;
export declare const RUNTIME_NETWORK_MAX_BYTES: number;
export declare const RUNTIME_NETWORK_MAX_CAPTURES = 64;
export type RuntimeNetworkEntry = {
    url: string;
    method: string;
    resourceType: string;
    status: number;
};
export type RuntimeNetworkCaptureResult = {
    entries: RuntimeNetworkEntry[];
    metadata: BrowserNetworkCaptureMetadata;
};
export declare class RuntimeNetworkCaptureLimitError extends Error {
    constructor();
}
export declare class RuntimeNetworkCaptureStore {
    private readonly captures;
    start({ sessionId, profileId, tab, connectionId, filter, }: {
        sessionId: string;
        profileId: string;
        tab: BrowserTab;
        connectionId: string;
        filter?: string;
    }): RuntimeNetworkCaptureResult;
    canStart({ sessionId, tabId }: {
        sessionId: string;
        tabId: string;
    }): boolean;
    list({ sessionId, tabId, filter }: {
        sessionId: string;
        tabId: string;
        filter?: string;
    }): RuntimeNetworkCaptureResult;
    stop({ sessionId, tabId, filter }: {
        sessionId: string;
        tabId: string;
        filter?: string;
    }): RuntimeNetworkCaptureResult;
    handleEvent({ connectionId, rootCdpSessionId, sourceCdpSessionId, method, params, }: {
        connectionId: string;
        rootCdpSessionId?: string;
        sourceCdpSessionId?: string;
        method: string;
        params: unknown;
    }): void;
    reconcileProfile({ profileId, connectionId, browserEpoch, tabs, }: {
        profileId: string;
        connectionId: string;
        browserEpoch: string;
        tabs: Map<string, BrowserTab>;
    }): void;
    interruptProfile({ profileId, reason }: {
        profileId: string;
        reason: string;
    }): void;
    deleteSession(sessionId: string): void;
    deleteTab({ sessionId, tabId }: {
        sessionId: string;
        tabId: string;
    }): void;
    clear(): void;
    private applyEvent;
    private appendEntry;
    private prunePendingRequests;
    private pendingRequestBytes;
    private interruptCapture;
    private result;
    private notStarted;
}
//# sourceMappingURL=runtime-network-capture.d.ts.map