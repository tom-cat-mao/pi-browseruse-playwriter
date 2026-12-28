import { ArtifactStore } from './artifact-store.js';
import { type FirefoxAssetFetchRequest } from './firefox-executor-protocol.js';
import { MANAGED_DEFAULT_TIMEOUT_MS, MANAGED_MAX_TIMEOUT_MS, type BrowserCapabilities, type BrowserBackend, type BrowserDomRequest, type BrowserErrorCode, type BrowserGroup, type BrowserInventory, type BrowserProfile, type BrowserRequest, type BrowserResourceState, type BrowserResponse, type BrowserResultData, type BrowserTab, type ManagedExecutorPoolContract } from './browser-protocol.js';
export { MANAGED_DEFAULT_TIMEOUT_MS, MANAGED_MAX_TIMEOUT_MS };
export declare const MANAGED_REQUEST_BODY_LIMIT_BYTES: number;
export declare const MANAGED_RESPONSE_BODY_LIMIT_BYTES: number;
export declare const MANAGED_DEDUP_LIMIT = 1000;
export declare const MANAGED_DEDUP_MAX_AGE_MS: number;
export type ManagedRelayLogger = {
    log(...args: unknown[]): void;
    error(...args: unknown[]): void;
};
export type ManagedFailure = {
    code: BrowserErrorCode;
    message: string;
    outcome: 'not-started' | 'unknown';
};
/** Errors thrown by the extension transport. Carries the protocol failure to return. */
export declare class ManagedTransportError extends Error {
    readonly code: BrowserErrorCode;
    readonly outcome: 'not-started' | 'unknown';
    constructor(failure: ManagedFailure, options?: {
        cause?: unknown;
    });
}
export type ManagedInventoryInfo = {
    browser?: string;
    email?: string;
    installId?: string;
    /** Extension stable key from the current websocket connection. */
    stableKey?: string;
};
export type ManagedInventoryMessageParse = {
    found: false;
} | {
    found: true;
    ok: true;
    inventory: BrowserInventory;
} | {
    found: true;
    ok: false;
    message: string;
};
/** Narrow a legacy extension WS message into a validated browserInventory payload. */
export declare function parseBrowserInventoryMessage(message: unknown): ManagedInventoryMessageParse;
/** Cached authoritative snapshot for one browser profile. */
export type ManagedProfileSnapshot = {
    profileId: string;
    stableKey: string;
    browser: string;
    label: string;
    backend?: BrowserBackend;
    capabilities?: BrowserCapabilities;
    browserEpoch: string;
    revision: number;
    groups: Map<string, BrowserGroup>;
    tabs: Map<string, BrowserTab>;
    connected: boolean;
    connectionId: string | null;
    connectionSeq: number;
    updatedAt: number;
};
export type ManagedRelayState = {
    profiles: Map<string, ManagedProfileSnapshot>;
    connectionSeq: Map<string, number>;
    nextConnectionSeq: number;
};
export type ManagedInventoryResult = {
    accepted: true;
    profile: ManagedProfileSnapshot;
    epochChanged: boolean;
} | {
    accepted: false;
    reason: string;
};
/** Per (sessionId, profileId) CDP scope. Derived sets are refreshed on access;
 *  child-frame grants are always bound to their owning page target and are
 *  dropped as soon as that page leaves the current ready set. */
export type ManagedScopeView = {
    sessionId: string;
    profileId: string;
    targetIds: Set<string>;
    tabIds: Set<string>;
    ownedCdpSessionIds: Set<string>;
    /** frameId -> owning page targetId (filled from the extension target map). */
    frameOwners: Map<string, string>;
    /** iframe CDP session -> owning page targetId. */
    iframeSessionParents: Map<string, string>;
    /** iframe targetId -> owning page targetId. */
    iframeTargetParents: Map<string, string>;
};
export type ManagedConnectionScope = {
    sessionId: string;
    profileId: string;
    browserEpoch: string;
    connectionEpoch: string;
    extensionConnectionId: string | null;
    stableKey: string;
};
export type ManagedCommandContext = {
    scope: ManagedScopeView;
    method: string;
    params: unknown;
    sessionId?: string;
};
export type ManagedRelayOptions = {
    host: string;
    port: number;
    /** Runtime token required by /cdp when configured; managed cdp urls must carry it. */
    token?: string;
    logger?: ManagedRelayLogger;
    /** Forward a validated BrowserRequest to the extension that owns the profile.
     *  Must throw ManagedTransportError on failure. */
    transport: {
        sendBrowserRequest: (options: {
            profileId: string;
            stableKey: string;
            request: BrowserRequest;
            timeoutMs: number;
        }) => Promise<unknown>;
        sendBrowserDomRequest?: (options: {
            profileId: string;
            stableKey: string;
            connectionId: string;
            request: BrowserDomRequest;
            timeoutMs: number;
        }) => Promise<unknown>;
        /**
         * Image bytes for a Firefox `page.extract` with images:'save'. Only the
         * extension background can fetch a page image with the browser's cookies
         * and without CORS, so the request travels on the same connection the DOM
         * requests use. The answer is bounded by the asset channel's own frame
         * budget rather than the response limit, because its bytes are written to
         * the artifact store and never reach a client. Optional: a runtime without
         * it reports every image as a failed image instead of dropping the
         * extraction.
         */
        sendBrowserAssetRequest?: (options: {
            profileId: string;
            stableKey: string;
            connectionId: string;
            request: FirefoxAssetFetchRequest;
            timeoutMs: number;
        }) => Promise<unknown>;
        sendCdpCommand?: (options: {
            profileId: string;
            stableKey: string;
            connectionId: string;
            sessionId: string;
            method: 'Network.enable';
            params: Record<string, never>;
            timeoutMs: number;
        }) => Promise<unknown>;
    };
    /** True when at least one extension websocket is connected (legacy or managed). */
    hasConnectedExtensions: () => boolean;
    /** Close one managed /cdp client socket (used for strict worker revocation). */
    closeManagedClient: (options: {
        clientId: string;
        code: number;
        reason: string;
    }) => void;
    /** Test seam / custom wiring for the isolated executor pool. */
    poolFactory?: () => Promise<ManagedExecutorPoolContract>;
    /** Test seam / custom wiring for the artifact store that owns local writes. */
    artifactStore?: ArtifactStore;
    now?: () => number;
};
type ParseResult<T> = {
    ok: true;
    value: T;
} | {
    ok: false;
    message: string;
};
export declare function buildManagedCdpUrl({ host, port, clientId, params, }: {
    host: string;
    port: number;
    clientId: string;
    params: URLSearchParams;
}): string;
export declare function isAllowedNavigationUrl(url: string): boolean;
export declare function parseBrowserRequest(value: unknown): ParseResult<BrowserRequest>;
export declare function parseBrowserInventory(value: unknown): ParseResult<BrowserInventory>;
export declare function parseBrowserResponse(value: unknown): ParseResult<BrowserResponse>;
export declare function buildBrowserCapabilities({ isolatedExecution }: {
    isolatedExecution: boolean;
}): BrowserCapabilities;
export declare function createManagedRelayState(): ManagedRelayState;
export declare function noteManagedConnectionOpened(state: ManagedRelayState, { connectionId }: {
    connectionId: string;
}): ManagedRelayState;
/**
 * Apply one authoritative inventory snapshot from the extension.
 *
 * Stale rejection rules:
 * - a snapshot from an older connection (reconnect ordering) is rejected;
 * - within the same browserEpoch a lower revision is rejected;
 * - a different browserEpoch from the same or a newer connection is accepted and
 *   reported through epochChanged so executors/control connections are revoked.
 * The relay never resurrects resources missing from a newer snapshot.
 */
/**
 * Cross-record validation for one inventory snapshot. The extension is the source
 * of truth for ownership, but an internally contradictory snapshot must be
 * rejected instead of being cached: duplicate ids, tabs pointing at missing or
 * foreign groups, wrong profile/session owners and `ready` resources without the
 * live Chrome/CDP identity would all make scoped routing unsound.
 */
export declare function validateManagedInventoryConsistency({ inventory, installId, }: {
    inventory: BrowserInventory;
    installId?: string;
}): {
    ok: true;
} | {
    ok: false;
    reason: string;
};
export declare function applyBrowserInventory(state: ManagedRelayState, input: {
    connectionId: string;
    info: ManagedInventoryInfo;
    inventory: BrowserInventory;
}): {
    state: ManagedRelayState;
    result: ManagedInventoryResult;
};
export declare function bindManagedProfileStableKey(state: ManagedRelayState, { profileId, stableKey }: {
    profileId: string;
    stableKey: string;
}): ManagedRelayState;
export declare function markManagedConnectionOffline(state: ManagedRelayState, { connectionId }: {
    connectionId: string;
}): {
    state: ManagedRelayState;
    profiles: ManagedProfileSnapshot[];
};
/** Offline profiles keep their cached ownership but never advertise 'ready'. */
export declare function effectiveResourceState({ profile, state, }: {
    profile: ManagedProfileSnapshot;
    state: BrowserResourceState;
}): BrowserResourceState;
export declare function listManagedProfiles(state: ManagedRelayState, { isolatedExecution }: {
    isolatedExecution: boolean;
}): BrowserProfile[];
export declare function findManagedGroup(state: ManagedRelayState, groupId: string): {
    profile: ManagedProfileSnapshot;
    group: BrowserGroup;
} | null;
export declare function findManagedTab(state: ManagedRelayState, tabId: string): {
    profile: ManagedProfileSnapshot;
    tab: BrowserTab;
} | null;
export declare function listManagedGroups(state: ManagedRelayState, { sessionId, profileId }: {
    sessionId: string;
    profileId?: string;
}): BrowserGroup[];
export declare function listManagedTabs(state: ManagedRelayState, { sessionId, groupId, profileId, sourceTabId }: {
    sessionId: string;
    groupId?: string;
    profileId?: string;
    sourceTabId?: string;
}): BrowserTab[];
export declare function successResponse(requestId: string, data: BrowserResultData): BrowserResponse;
export declare function failureResponse(requestId: string, failure: ManagedFailure): BrowserResponse;
export declare class ManagedRelay {
    private state;
    private readonly options;
    private readonly dedup;
    private readonly pending;
    private readonly queue;
    private readonly scopes;
    private readonly slots;
    private readonly managedClients;
    private readonly networkCaptures;
    private readonly pendingNetworkStarts;
    private nextNetworkStartToken;
    private pool;
    private poolLoadPromise;
    private firefoxPool;
    private artifactStoreInstance;
    private disposed;
    constructor(options: ManagedRelayOptions);
    getState(): ManagedRelayState;
    getCapabilities(): BrowserCapabilities;
    listProfiles(): BrowserProfile[];
    noteConnectionOpened({ connectionId }: {
        connectionId: string;
    }): void;
    handleInventory({ connectionId, info, inventory, }: {
        connectionId: string;
        info: ManagedInventoryInfo;
        inventory: BrowserInventory;
    }): ManagedInventoryResult;
    handleConnectionClosed({ connectionId }: {
        connectionId: string;
    }): void;
    handleRequest(request: BrowserRequest, options?: {
        clientSignal?: AbortSignal;
    }): Promise<BrowserResponse>;
    /**
     * tabs.discover: ask every connected profile (or just the requested one) for
     * its real tabs and merge the metadata. Each extension instance only knows its
     * own profile, so multi-profile discovery has to be a fan-out here. This never
     * reads page content and never changes ownership.
     */
    private discoverTabs;
    private dispatch;
    private sendControl;
    private validateResourceResponse;
    private executePageOperation;
    private executeFirefoxOperation;
    private assertFirefoxLease;
    private parseFirefoxResponse;
    private saveFirefoxScreenshot;
    /**
     * page.extract with `path`: the worker returns the whole extraction in
     * `value.artifactText` so the relay — which owns the artifact store and the
     * runtime data directory — writes the bytes and hands the model a descriptor.
     * The full text is stripped from the response, so the model keeps only the
     * bounded preview in `text`.
     */
    private savePageExtractArtifact;
    /**
     * `images: 'save'`: the browser side collects image bytes because only it can
     * reach the page's cookies, and sends them in `value.savedAssets` because it
     * has no store access. The relay writes each image into the artifact store,
     * hands the model descriptors instead, rewrites the URLs of the stored images
     * to their local artifact paths — in the body that is about to be persisted
     * and in the preview text the model reads — and drops the byte payload before
     * the response leaves the relay.
     *
     * One image that cannot be written (over a store limit once a session has
     * filled up, or a type the store cannot name) is reported next to the
     * browser-side failures instead of failing the request.
     */
    private persistExtractImages;
    private saveArtifact;
    private artifactStore;
    private executeNetworkOperation;
    private assertNetworkStartCurrent;
    handleCdpEvent({ connectionId, rootCdpSessionId, sourceCdpSessionId, method, params, }: {
        connectionId: string;
        rootCdpSessionId?: string;
        sourceCdpSessionId?: string;
        method: string;
        params: unknown;
    }): void;
    /**
     * Ask the extension for the authoritative state of the request tab immediately
     * before running a page action. The cached inventory is only a snapshot: a tab
     * released (or rebound) while the request was queued must not be executed.
     */
    private resolveTabWithExtension;
    private getPool;
    /** Existing pool only: releasing/cancelling must never instantiate a pool that
     *  was never used by this process (and therefore has no worker to release). */
    private getExistingPool;
    private handlePoolInvalidate;
    private releaseSession;
    private cancelRequest;
    /**
     * Stop one in-flight request and notify whatever is executing it. Control
     * commands already sent to the extension get a `request.cancel` browserRequest
     * carrying sessionId + targetRequestId; page operations cancel the worker. This
     * runs outside the per-profile queue so cancellation is never blocked by queued
     * work, and the original request keeps its `unknown` outcome (never replayed).
     */
    private abortPending;
    private signalCancellationToOwner;
    /** Fire-and-forget cancel for a control command the extension is still running. */
    private notifyExtensionCancel;
    private cancelPoolRequest;
    validateManagedConnection(request: {
        sessionId: string;
        profileId?: string | null;
        stableKey?: string | null;
        browserEpoch?: string | null;
        connectionEpoch?: string | null;
    }): {
        ok: true;
        scope: ManagedConnectionScope;
    } | {
        ok: false;
        code: BrowserErrorCode;
        reason: string;
    };
    noteManagedClientOpen({ clientId, scope }: {
        clientId: string;
        scope: ManagedConnectionScope;
    }): void;
    noteManagedClientClosed({ clientId }: {
        clientId: string;
    }): void;
    beginExecution({ sessionId, profileId, requestId, }: {
        sessionId: string;
        profileId: string;
        requestId: string;
    }): {
        connectionEpoch: string;
        cdpUrl: string;
    };
    private createSlot;
    invalidateSlot({ sessionId, profileId, reason }: {
        sessionId: string;
        profileId: string;
        reason: string;
    }): void;
    private invalidateProfileExecutions;
    invalidateSessionExecutions({ sessionId, reason }: {
        sessionId: string;
        reason: string;
    }): void;
    private clearProfileScopes;
    getScope({ sessionId, profileId }: {
        sessionId: string;
        profileId: string;
    }): ManagedScopeView;
    /** Child-frame grants die with the page target that owns them. */
    private pruneIframeGrants;
    /** cdp-relay re-fills session ids and frame ownership from the extension target map. */
    noteOwnedTargetState({ scope, cdpSessionIds, frames, }: {
        scope: ManagedScopeView;
        cdpSessionIds: Iterable<string>;
        frames: Iterable<{
            frameId: string;
            ownerTargetId: string;
        }>;
    }): void;
    noteIframeSession({ scope, cdpSessionId, targetId, parentTargetId, }: {
        scope: ManagedScopeView;
        cdpSessionId?: string;
        targetId?: string;
        parentTargetId: string;
    }): void;
    forgetIframeSession({ scope, cdpSessionId, targetId }: {
        scope: ManagedScopeView;
        cdpSessionId?: string;
        targetId?: string;
    }): void;
    isTargetInScope({ scope, targetId }: {
        scope: ManagedScopeView;
        targetId: string;
    }): boolean;
    isCdpSessionInScope({ scope, cdpSessionId }: {
        scope: ManagedScopeView;
        cdpSessionId: string;
    }): boolean;
    /**
     * Per-CDP-command authorization for managed clients. Returns a rejection message
     * or null when the command is allowed.
     *
     * Managed clients may only use commands that are explicitly rooted in their own
     * session or target: root-level operations come from a small allowlist, so a
     * page-bound domain method can never be smuggled through as a profile-wide call.
     * Inner `params.sessionId` values (Target.detachFromTarget, ...) are validated
     * against the same scope. Wrapper transports that carry an inner CDP message
     * (Target.sendMessageToTarget / Target.sendMessageToBrowserTarget) are denied
     * outright because their payload can smuggle profile-wide methods.
     */
    validateCdpCommand({ scope, method, params, sessionId }: ManagedCommandContext): string | null;
    /**
     * Event authorization for managed clients. Events for other sessions/profiles are
     * dropped; legal child-frame attaches are recorded with their parent page so the
     * grant disappears with that page.
     */
    isEventInScope({ scope, method, sessionId, params }: {
        scope: ManagedScopeView;
        method: string;
        sessionId?: string;
        params?: unknown;
    }): boolean;
    dispose(): Promise<void>;
    private createPending;
    /** A dropped HTTP client stops the work it started (it can no longer read the
     *  result); the outcome stays `unknown` for anything already sent. */
    private attachClientSignal;
    private abortPendingForClient;
    private abortPendingForSession;
    private abortPendingForProfile;
    private describeRequestError;
    private awaitWithAbort;
    private remainingTimeout;
    private enforceResponseLimit;
    private pruneDedup;
    /**
     * `page.extract` images are gated on the browser side that has to serve them.
     * A Chrome profile is served by this runtime's own CDP executor, so the mode
     * is always allowed; a WebExtension profile must advertise it in
     * `capabilities.features.assets`, and a profile that does not is refused here
     * — before any page traffic leaves the runtime — the way `page.extract`
     * itself is refused for a profile that predates it.
     */
    private requireExtractImages;
    private requireRoutableProfile;
    private assertProfile;
    private resolveGroup;
    private resolveTab;
}
//# sourceMappingURL=managed-relay.d.ts.map