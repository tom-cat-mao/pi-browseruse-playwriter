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
import { createStore } from 'zustand/vanilla';
// ---------------------------------------------------------------------------
// Store factory
// ---------------------------------------------------------------------------
export function createRelayStore() {
    return createStore(() => ({
        extensions: new Map(),
        playwrightClients: new Map(),
    }));
}
// ---------------------------------------------------------------------------
// Derivation helpers
// ---------------------------------------------------------------------------
/**
 * Linear scan over extensions to find one by stableKey. With <10 extensions this is free.
 * Returns the LAST (newest) match because during reconnect both old and new connections
 * coexist briefly. Map iteration order is insertion order, so last wins.
 */
export function findExtensionByStableKey(state, stableKey) {
    let match;
    for (const ext of state.extensions.values()) {
        if (ext.stableKey === stableKey) {
            match = ext;
        }
    }
    return match;
}
export function buildStableExtensionKey(info, connectionId) {
    // chrome.identity ids and emails identify the signed-in Google account, not
    // the Chrome profile. Use the per-profile extension storage install id first
    // so two profiles signed into the same account never replace each other.
    if (info.installId) {
        return `install:${info.browser || 'unknown'}:${info.installId}`;
    }
    if (info.id) {
        return `profile:${info.id}`;
    }
    if (info.email) {
        return `email:${info.email}`;
    }
    if (info.browser) {
        return `browser:${info.browser}`;
    }
    return `connection:${connectionId}`;
}
/** Find which extension owns a CDP tab sessionId (e.g. "pw-tab-1"). */
export function findExtensionIdByCdpSession(state, cdpSessionId) {
    for (const [connectionId, ext] of state.extensions.entries()) {
        if (ext.connectedTargets.has(cdpSessionId)) {
            return connectionId;
        }
    }
    return null;
}
// ---------------------------------------------------------------------------
// Pure state transition functions
//
// Each takes RelayState + event data and returns a new RelayState.
// No I/O, no side effects. Testable with data in / data out.
// ---------------------------------------------------------------------------
/**
 * Add a new extension connection.
 * Does NOT remove an existing connection with the same stableKey — that old
 * connection stays routable until its WebSocket onClose fires and calls
 * removeExtension(). This preserves in-flight message routing during reconnect.
 * findExtensionByStableKey() returns the newest match so stableKey lookups
 * resolve to the new connection immediately.
 */
export function addExtension(state, { id, info, stableKey, ws, }) {
    const newExtensions = new Map(state.extensions);
    newExtensions.set(id, {
        id,
        info,
        stableKey,
        connectedTargets: new Map(),
        ws,
        pendingRequests: new Map(),
        messageId: 0,
        pingInterval: null,
    });
    return { ...state, extensions: newExtensions };
}
/** Remove an extension, its targets, and any playwright clients bound to it. */
export function removeExtension(state, { extensionId }) {
    if (!state.extensions.has(extensionId)) {
        return state;
    }
    const newExtensions = new Map(state.extensions);
    newExtensions.delete(extensionId);
    // Also remove playwright clients bound to this extension
    const clientsToRemove = Array.from(state.playwrightClients.values())
        .filter((client) => client.extensionId === extensionId);
    if (clientsToRemove.length === 0) {
        return { ...state, extensions: newExtensions };
    }
    const newClients = new Map(state.playwrightClients);
    for (const client of clientsToRemove) {
        newClients.delete(client.id);
    }
    return { ...state, extensions: newExtensions, playwrightClients: newClients };
}
/** Add a playwright client (state + ws handle co-located). */
export function addPlaywrightClient(state, { id, extensionId, ws }) {
    const newClients = new Map(state.playwrightClients);
    newClients.set(id, { id, extensionId, ws });
    return { ...state, playwrightClients: newClients };
}
/** Remove a playwright client. */
export function removePlaywrightClient(state, { clientId }) {
    if (!state.playwrightClients.has(clientId)) {
        return state;
    }
    const newClients = new Map(state.playwrightClients);
    newClients.delete(clientId);
    return { ...state, playwrightClients: newClients };
}
/** Rebind all clients from one extension id to another. */
export function rebindClientsToExtension(state, { fromExtensionId, toExtensionId }) {
    if (fromExtensionId === toExtensionId) {
        return state;
    }
    let updated = false;
    const newClients = new Map(state.playwrightClients);
    for (const [clientId, client] of newClients) {
        if (client.extensionId !== fromExtensionId) {
            continue;
        }
        newClients.set(clientId, { ...client, extensionId: toExtensionId });
        updated = true;
    }
    if (!updated) {
        return state;
    }
    return { ...state, playwrightClients: newClients };
}
/** Update an extension entry's I/O fields (ws, pingInterval). */
export function updateExtensionIO(state, { extensionId, ws, pingInterval, }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, {
        ...ext,
        ...(ws !== undefined ? { ws } : {}),
        ...(pingInterval !== undefined ? { pingInterval } : {}),
    });
    return { ...state, extensions: newExtensions };
}
/** Add or replace one pending extension request callback pair. */
export function addExtensionPendingRequest(state, { extensionId, requestId, pendingRequest, }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    const pendingRequests = new Map(ext.pendingRequests);
    pendingRequests.set(requestId, pendingRequest);
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, pendingRequests });
    return { ...state, extensions: newExtensions };
}
/** Remove one pending extension request callback pair. */
export function removeExtensionPendingRequest(state, { extensionId, requestId }) {
    const ext = state.extensions.get(extensionId);
    if (!ext || !ext.pendingRequests.has(requestId)) {
        return state;
    }
    const pendingRequests = new Map(ext.pendingRequests);
    pendingRequests.delete(requestId);
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, pendingRequests });
    return { ...state, extensions: newExtensions };
}
/** Add a target to an extension's connectedTargets. No-op if extension doesn't exist. */
export function addTarget(state, { extensionId, sessionId, targetId, targetInfo, existingFrameIds, }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    const existingTarget = ext.connectedTargets.get(sessionId);
    const newTargets = new Map(ext.connectedTargets);
    newTargets.set(sessionId, {
        sessionId,
        targetId,
        targetInfo,
        frameIds: existingFrameIds ?? existingTarget?.frameIds ?? new Set(),
    });
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
    return { ...state, extensions: newExtensions };
}
/** Remove a target by sessionId. No-op if extension or target doesn't exist. */
export function removeTarget(state, { extensionId, sessionId }) {
    const ext = state.extensions.get(extensionId);
    if (!ext || !ext.connectedTargets.has(sessionId)) {
        return state;
    }
    const newTargets = new Map(ext.connectedTargets);
    newTargets.delete(sessionId);
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
    return { ...state, extensions: newExtensions };
}
/** Remove a crashed target by targetId (not sessionId). */
export function removeTargetByCrash(state, { extensionId, targetId }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    let found = false;
    const newTargets = new Map(ext.connectedTargets);
    for (const [sid, target] of newTargets) {
        if (target.targetId === targetId) {
            newTargets.delete(sid);
            found = true;
            break;
        }
    }
    if (!found) {
        return state;
    }
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
    return { ...state, extensions: newExtensions };
}
/** Update targetInfo on a target matched by targetId. */
export function updateTargetInfo(state, { extensionId, targetInfo }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    let updated = false;
    const newTargets = new Map(ext.connectedTargets);
    for (const [sid, target] of newTargets) {
        if (target.targetId === targetInfo.targetId) {
            newTargets.set(sid, { ...target, targetInfo });
            updated = true;
            break;
        }
    }
    if (!updated) {
        return state;
    }
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
    return { ...state, extensions: newExtensions };
}
/** Add a frameId to a target's frameIds set. */
export function addFrameId(state, { extensionId, sessionId, frameId }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    const target = ext.connectedTargets.get(sessionId);
    if (!target) {
        return state;
    }
    // Already present — no-op
    if (target.frameIds.has(frameId)) {
        return state;
    }
    const newFrameIds = new Set(target.frameIds);
    newFrameIds.add(frameId);
    const newTargets = new Map(ext.connectedTargets);
    newTargets.set(sessionId, { ...target, frameIds: newFrameIds });
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
    return { ...state, extensions: newExtensions };
}
/** Remove a frameId from the target that owns it (scans all targets in the extension). */
export function removeFrameId(state, { extensionId, frameId }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    for (const [sid, target] of ext.connectedTargets) {
        if (target.frameIds.has(frameId)) {
            const newFrameIds = new Set(target.frameIds);
            newFrameIds.delete(frameId);
            const newTargets = new Map(ext.connectedTargets);
            newTargets.set(sid, { ...target, frameIds: newFrameIds });
            const newExtensions = new Map(state.extensions);
            newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
            return { ...state, extensions: newExtensions };
        }
    }
    return state;
}
/**
 * Update URL (and optionally title) on a target.
 * Used by Page.frameNavigated (top-level) and Page.navigatedWithinDocument.
 */
export function updateTargetUrl(state, { extensionId, sessionId, url, title, }) {
    const ext = state.extensions.get(extensionId);
    if (!ext) {
        return state;
    }
    const target = ext.connectedTargets.get(sessionId);
    if (!target) {
        return state;
    }
    const newTargetInfo = {
        ...target.targetInfo,
        url,
        ...(title !== undefined ? { title } : {}),
    };
    const newTargets = new Map(ext.connectedTargets);
    newTargets.set(sessionId, { ...target, targetInfo: newTargetInfo });
    const newExtensions = new Map(state.extensions);
    newExtensions.set(extensionId, { ...ext, connectedTargets: newTargets });
    return { ...state, extensions: newExtensions };
}
//# sourceMappingURL=relay-state.js.map