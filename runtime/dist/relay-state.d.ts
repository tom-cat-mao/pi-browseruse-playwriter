/**
 * Centralized relay state: one immutable atom for domain state + runtime resources.
 *
 * Follows the zustand-centralized-state skill pattern:
 * - Single Zustand vanilla store holds all relay state
 * - setState() callbacks remain deterministic data transitions
 * - Runtime resources (WebSocket/timers/pending callbacks) are co-located on
 *   each extension entry in the same map
 *
 * See docs/plan-centralize-relay-state.md for the full refactor plan.
 */
import { type StoreApi } from 'zustand/vanilla';
import type { WSContext } from 'hono/ws';
import type { Protocol } from './cdp-types.js';
export type ConnectedTarget = {
    sessionId: string;
    targetId: string;
    targetInfo: Protocol.Target.TargetInfo;
    frameIds: Set<string>;
};
export type ExtensionInfo = {
    browser?: string;
    email?: string;
    id?: string;
    installId?: string;
    /** playwriter package version the extension was built with (sent as ?v= query param) */
    version?: string;
};
export type ExtensionPendingRequest = {
    resolve: (result: unknown) => void;
    reject: (error: Error) => void;
};
/**
 * Single aggregated extension object: domain state + runtime I/O.
 */
export type ExtensionEntry = {
    id: string;
    info: ExtensionInfo;
    stableKey: string;
    connectedTargets: Map<string, ConnectedTarget>;
    ws: WSContext | null;
    pendingRequests: Map<number, ExtensionPendingRequest>;
    messageId: number;
    pingInterval: ReturnType<typeof setInterval> | null;
};
export type PlaywrightClient = {
    id: string;
    extensionId: string | null;
    ws: WSContext;
};
export type RelayState = {
    extensions: Map<string, ExtensionEntry>;
    playwrightClients: Map<string, PlaywrightClient>;
};
export declare function createRelayStore(): StoreApi<RelayState>;
/**
 * Linear scan over extensions to find one by stableKey. With <10 extensions this is free.
 * Returns the LAST (newest) match because during reconnect both old and new connections
 * coexist briefly. Map iteration order is insertion order, so last wins.
 */
export declare function findExtensionByStableKey(state: RelayState, stableKey: string): ExtensionEntry | undefined;
export declare function buildStableExtensionKey(info: ExtensionInfo, connectionId: string): string;
/** Find which extension owns a CDP tab sessionId (e.g. "pw-tab-1"). */
export declare function findExtensionIdByCdpSession(state: RelayState, cdpSessionId: string): string | null;
/**
 * Add a new extension connection.
 * Does NOT remove an existing connection with the same stableKey — that old
 * connection stays routable until its WebSocket onClose fires and calls
 * removeExtension(). This preserves in-flight message routing during reconnect.
 * findExtensionByStableKey() returns the newest match so stableKey lookups
 * resolve to the new connection immediately.
 */
export declare function addExtension(state: RelayState, { id, info, stableKey, ws, }: {
    id: string;
    info: ExtensionInfo;
    stableKey: string;
    ws: WSContext | null;
}): RelayState;
/** Remove an extension, its targets, and any playwright clients bound to it. */
export declare function removeExtension(state: RelayState, { extensionId }: {
    extensionId: string;
}): RelayState;
/** Add a playwright client (state + ws handle co-located). */
export declare function addPlaywrightClient(state: RelayState, { id, extensionId, ws }: {
    id: string;
    extensionId: string | null;
    ws: WSContext;
}): RelayState;
/** Remove a playwright client. */
export declare function removePlaywrightClient(state: RelayState, { clientId }: {
    clientId: string;
}): RelayState;
/** Rebind all clients from one extension id to another. */
export declare function rebindClientsToExtension(state: RelayState, { fromExtensionId, toExtensionId }: {
    fromExtensionId: string;
    toExtensionId: string;
}): RelayState;
/** Update an extension entry's I/O fields (ws, pingInterval). */
export declare function updateExtensionIO(state: RelayState, { extensionId, ws, pingInterval, }: {
    extensionId: string;
    ws?: WSContext | null;
    pingInterval?: ReturnType<typeof setInterval> | null;
}): RelayState;
/** Add or replace one pending extension request callback pair. */
export declare function addExtensionPendingRequest(state: RelayState, { extensionId, requestId, pendingRequest, }: {
    extensionId: string;
    requestId: number;
    pendingRequest: ExtensionPendingRequest;
}): RelayState;
/** Remove one pending extension request callback pair. */
export declare function removeExtensionPendingRequest(state: RelayState, { extensionId, requestId }: {
    extensionId: string;
    requestId: number;
}): RelayState;
/** Add a target to an extension's connectedTargets. No-op if extension doesn't exist. */
export declare function addTarget(state: RelayState, { extensionId, sessionId, targetId, targetInfo, existingFrameIds, }: {
    extensionId: string;
    sessionId: string;
    targetId: string;
    targetInfo: Protocol.Target.TargetInfo;
    /** Preserve existing frameIds if target already existed (update scenario). */
    existingFrameIds?: Set<string>;
}): RelayState;
/** Remove a target by sessionId. No-op if extension or target doesn't exist. */
export declare function removeTarget(state: RelayState, { extensionId, sessionId }: {
    extensionId: string;
    sessionId: string;
}): RelayState;
/** Remove a crashed target by targetId (not sessionId). */
export declare function removeTargetByCrash(state: RelayState, { extensionId, targetId }: {
    extensionId: string;
    targetId: string;
}): RelayState;
/** Update targetInfo on a target matched by targetId. */
export declare function updateTargetInfo(state: RelayState, { extensionId, targetInfo }: {
    extensionId: string;
    targetInfo: Protocol.Target.TargetInfo;
}): RelayState;
/** Add a frameId to a target's frameIds set. */
export declare function addFrameId(state: RelayState, { extensionId, sessionId, frameId }: {
    extensionId: string;
    sessionId: string;
    frameId: string;
}): RelayState;
/** Remove a frameId from the target that owns it (scans all targets in the extension). */
export declare function removeFrameId(state: RelayState, { extensionId, frameId }: {
    extensionId: string;
    frameId: string;
}): RelayState;
/**
 * Update URL (and optionally title) on a target.
 * Used by Page.frameNavigated (top-level) and Page.navigatedWithinDocument.
 */
export declare function updateTargetUrl(state: RelayState, { extensionId, sessionId, url, title, }: {
    extensionId: string;
    sessionId: string;
    url: string;
    title?: string;
}): RelayState;
//# sourceMappingURL=relay-state.d.ts.map