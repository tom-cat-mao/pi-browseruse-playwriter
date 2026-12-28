import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { createAdaptorServer } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { createNodeWebSocket } from '@hono/node-ws';
import { FIREFOX_ASSET_REQUEST_METHOD } from './firefox-executor-protocol.js';
import pc from 'picocolors';
import util from 'node:util';
// Prevent Buffers from dumping hex bytes in util.inspect output.
Buffer.prototype[util.inspect.custom] = function () {
    return `<Buffer ${this.length} bytes>`;
};
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { VERSION, ALLOWED_EXTENSION_IDS, formatHostForUrl, isLoopbackHost, shouldAutoEnablePlaywriter } from './utils.js';
import { createCdpLogger } from './cdp-log.js';
import { RecordingRelay } from './recording-relay.js';
import { StreamRelay } from './stream-relay.js';
import { appendSessionToWsUrl } from './chrome-discovery.js';
import * as relayState from './relay-state.js';
import { MANAGED_REQUEST_BODY_LIMIT_BYTES, ManagedRelay, ManagedTransportError, parseBrowserInventoryMessage, parseBrowserRequest, } from './managed-relay.js';
/**
 * Checks if a target should be filtered out (not exposed to Playwright).
 * Filters extension pages, service workers, and other restricted targets,
 * but allows our own extension pages for debugging purposes.
 */
function isRestrictedTarget(targetInfo) {
    const { url, type } = targetInfo;
    // Filter by type - allow pages and iframe targets (OOPIFs)
    if (type !== 'page' && type !== 'iframe') {
        return true;
    }
    // Filter by URL - block extension and chrome internal pages
    if (!url) {
        return false;
    }
    // Allow our own extension pages (legacy and fork extension identities)
    if (url.startsWith('chrome-extension://')) {
        const extensionId = url.replace('chrome-extension://', '').split('/')[0];
        if (ALLOWED_EXTENSION_IDS.includes(extensionId)) {
            return false;
        }
        return true;
    }
    // Block other restricted URLs
    const blockedPrefixes = ['chrome://', 'devtools://', 'edge://'];
    return blockedPrefixes.some((prefix) => url.startsWith(prefix));
}
function createAttachedTargetEvent({ target }) {
    return {
        method: 'Target.attachedToTarget',
        params: {
            sessionId: target.sessionId,
            targetInfo: {
                ...target.targetInfo,
                attached: true,
            },
            waitingForDebugger: false,
        },
    };
}
function getTargetSessionId({ event }) {
    if (event.method !== 'Target.attachedToTarget' && event.method !== 'Target.detachedFromTarget') {
        return null;
    }
    if (!event.params || typeof event.params !== 'object' || Array.isArray(event.params)) {
        return null;
    }
    const sessionId = event.params.sessionId;
    return typeof sessionId === 'string' ? sessionId : null;
}
// CDP events dropped entirely (not forwarded to Playwright clients, not logged).
// Only events that no Playwright API depends on. See: https://github.com/remorses/playwriter/issues/96
// NOTE: *ExtraInfo events feed Playwright's ResponseExtraInfoTracker for request/response.allHeaders().
// webSocketFrame* events feed page.on('websocket') frame events. Both must be forwarded.
const DROPPED_CDP_EVENTS = new Set([
    'Network.dataReceived',
    'Network.resourceChangedPriority',
]);
// Events filtered from human-readable logs and cdp.jsonl (superset of dropped events).
// These are still forwarded to Playwright but excluded from disk logs to reduce I/O.
const NOISY_LOG_EVENTS = new Set([
    ...DROPPED_CDP_EVENTS,
    'Network.requestWillBeSentExtraInfo',
    'Network.responseReceivedExtraInfo',
    'Network.requestServedFromCache',
    'Network.webSocketFrameSent',
    'Network.webSocketFrameReceived',
    'Network.webSocketFrameError',
    'Network.requestWillBeSent',
    'Network.responseReceived',
    'Network.loadingFinished',
]);
export async function startPlayWriterCDPRelayServer({ port = 19988, host = '127.0.0.1', token, logger, cdpLogger, cloudSessionsFilePath, managedExecutorPoolFactory, } = {}) {
    const isLocalPeerAddress = (address) => {
        if (!address)
            return false;
        return isLoopbackHost(address.startsWith('::ffff:') ? address.slice('::ffff:'.length) : address);
    };
    const emitter = new EventEmitter();
    const store = relayState.createRelayStore();
    const firefoxConnections = new Set();
    const extensionDownloadBehavior = new Map();
    const resolvedCdpLogger = cdpLogger || createCdpLogger();
    const logCdpJson = (entry) => {
        resolvedCdpLogger.log(entry);
    };
    const getDefaultExtensionId = () => {
        for (const id of store.getState().extensions.keys()) {
            if (!firefoxConnections.has(id))
                return id;
        }
        return null;
    };
    /**
     * Resolve an extension by ID, stableKey, or fallback.
     * Returns the unified ExtensionEntry which includes both state and I/O.
     */
    const getExtensionConnection = (extensionId, options = {}) => {
        const currentRelayState = store.getState();
        const { extensions } = currentRelayState;
        if (extensionId) {
            const direct = extensions.get(extensionId);
            if (direct?.ws) {
                return direct;
            }
            // Try stableKey lookup.
            const byKey = relayState.findExtensionByStableKey(currentRelayState, extensionId);
            if (byKey) {
                const candidates = Array.from(extensions.values())
                    .filter((ext) => ext.stableKey === byKey.stableKey)
                    .reverse();
                for (const candidate of candidates) {
                    if (candidate.ws) {
                        return candidate;
                    }
                }
            }
            return null;
        }
        if (!options.allowFallback) {
            return null;
        }
        const cdpExtensions = Array.from(extensions.values()).filter((extension) => {
            return !firefoxConnections.has(extension.id);
        });
        // Firefox profiles are available through the managed API only.
        if (cdpExtensions.length === 1) {
            const fallbackId = getDefaultExtensionId();
            if (fallbackId) {
                const ext = extensions.get(fallbackId);
                if (ext?.ws) {
                    return ext;
                }
            }
        }
        // Multiple extensions — auto-select if exactly one has active targets.
        // This handles the common case of multiple Chrome profiles with the extension
        // installed, where only one profile has playwriter-enabled tabs. (#52)
        if (cdpExtensions.length > 1) {
            const activeExtensions = cdpExtensions.filter((ext) => {
                return ext.connectedTargets.size > 0;
            });
            if (activeExtensions.length === 1 && activeExtensions[0].ws) {
                return activeExtensions[0];
            }
        }
        return null;
    };
    const normalizeSessionId = (value) => {
        if (value === undefined || value === null) {
            return null;
        }
        const normalized = String(value);
        return normalized ? normalized : null;
    };
    const getPageTargetForFrameId = ({ extensionState, frameId, }) => {
        return Array.from(extensionState.connectedTargets.values()).find((target) => {
            return target.targetInfo.type === 'page' && target.frameIds.has(frameId);
        });
    };
    const getRootPageSessionId = ({ extensionState, sessionId, }) => {
        if (!sessionId) {
            return undefined;
        }
        const resolveTarget = ({ target, visited, }) => {
            if (visited.has(target.sessionId)) {
                return undefined;
            }
            visited.add(target.sessionId);
            if (target.targetInfo.type === 'page') {
                return target.sessionId;
            }
            const parentFrameId = target.targetInfo.parentFrameId;
            if (!parentFrameId) {
                return undefined;
            }
            const parentTarget = Array.from(extensionState.connectedTargets.values()).find((candidate) => {
                return candidate.frameIds.has(parentFrameId);
            });
            return parentTarget ? resolveTarget({ target: parentTarget, visited }) : undefined;
        };
        const target = extensionState.connectedTargets.get(sessionId);
        return target ? resolveTarget({ target, visited: new Set() }) : undefined;
    };
    const startExtensionPing = (extensionId) => {
        const ext = store.getState().extensions.get(extensionId);
        if (!ext) {
            return;
        }
        if (ext.pingInterval) {
            clearInterval(ext.pingInterval);
        }
        const pingInterval = setInterval(() => {
            const latestExt = store.getState().extensions.get(extensionId);
            latestExt?.ws?.send(JSON.stringify({ method: 'ping' }));
        }, 5000);
        store.setState((s) => relayState.updateExtensionIO(s, { extensionId, pingInterval }));
    };
    const stopExtensionPing = (extensionId) => {
        const ext = store.getState().extensions.get(extensionId);
        if (!ext || !ext.pingInterval) {
            return;
        }
        clearInterval(ext.pingInterval);
        store.setState((s) => relayState.updateExtensionIO(s, { extensionId, pingInterval: null }));
    };
    function logCdpMessage({ direction, clientId, method, sessionId, params, id, source, }) {
        if (NOISY_LOG_EVENTS.has(method)) {
            return;
        }
        const details = [];
        if (id !== undefined) {
            details.push(`id=${id}`);
        }
        if (sessionId) {
            details.push(`sessionId=${sessionId}`);
        }
        if (params) {
            if (params.targetId) {
                details.push(`targetId=${params.targetId}`);
            }
            if (params.targetInfo?.targetId) {
                details.push(`targetId=${params.targetInfo.targetId}`);
            }
            if (params.sessionId && params.sessionId !== sessionId) {
                details.push(`sessionId=${params.sessionId}`);
            }
        }
        const detailsStr = details.length > 0 ? ` ${pc.gray(details.join(', '))}` : '';
        if (direction === 'from-playwright') {
            const clientLabel = clientId ? pc.blue(`[${clientId}]`) : '';
            logger?.log(pc.cyan('← Playwright'), clientLabel + ':', method + detailsStr);
        }
        else if (direction === 'from-extension') {
            logger?.log(pc.yellow('← Extension:'), method + detailsStr);
        }
        else if (direction === 'to-playwright') {
            const color = source === 'server' ? pc.magenta : pc.green;
            const sourceLabel = source === 'server' ? pc.gray(' (server-generated)') : '';
            const clientLabel = clientId ? pc.blue(`[${clientId}]`) : pc.blue('[ALL]');
            logger?.log(color('→ Playwright'), clientLabel + ':', method + detailsStr + sourceLabel);
        }
    }
    function sendToPlaywright({ message, clientId, source = 'extension', extensionId, }) {
        const messageToSend = source === 'server' && 'method' in message ? { ...message, __serverGenerated: true } : message;
        logCdpJson({
            timestamp: new Date().toISOString(),
            direction: 'to-playwright',
            clientId,
            source,
            message: messageToSend,
        });
        if ('method' in message) {
            logCdpMessage({
                direction: 'to-playwright',
                clientId,
                method: message.method,
                sessionId: 'sessionId' in message ? message.sessionId : undefined,
                params: 'params' in message ? message.params : undefined,
                source,
            });
        }
        const messageStr = JSON.stringify(messageToSend);
        // Helper to safely send to a WebSocket, catching errors from closing connections.
        // When a Playwright client closes its WebSocket, there's a race window where:
        // 1. Playwright's _onClose runs (clears callbacks map)
        // 2. We might still have messages in flight or try to send
        // This can cause "Assertion error" in Playwright's crConnection.js if a response
        // arrives after callbacks were cleared. We wrap in try-catch to handle this gracefully.
        const safeSend = (client) => {
            try {
                client.ws.send(messageStr);
            }
            catch (e) {
                // WebSocket might be closing/closed - this is expected during disconnect
                logger?.log(pc.gray(`[Relay] Skipped sending to closing client ${client.id}: ${e.message}`));
            }
        };
        // Managed clients only receive CDP events for targets owned by their session;
        // legacy clients keep receiving every event bound to their extension.
        const deliver = (client) => {
            const managedScope = managedCdpClients.get(client.id);
            if (!managedScope || !('method' in message)) {
                safeSend(client);
                return;
            }
            const scope = resolveManagedScopeView(managedScope);
            const event = message;
            if (!managedRelay.isEventInScope({ scope, method: event.method, sessionId: event.sessionId, params: event.params })) {
                return;
            }
            const targetSessionId = getTargetSessionId({ event });
            const announcedTargetSessions = managedAnnouncedTargetSessions.get(client.id);
            if (event.method === 'Target.attachedToTarget' && targetSessionId && announcedTargetSessions?.has(targetSessionId)) {
                return;
            }
            safeSend(client);
            if (event.method === 'Target.attachedToTarget' && targetSessionId) {
                announcedTargetSessions?.add(targetSessionId);
            }
            if (event.method === 'Target.detachedFromTarget' && targetSessionId) {
                announcedTargetSessions?.delete(targetSessionId);
            }
        };
        if (clientId) {
            const client = store.getState().playwrightClients.get(clientId);
            if (client) {
                deliver(client);
            }
        }
        else {
            const { playwrightClients } = store.getState();
            for (const client of playwrightClients.values()) {
                if (extensionId && client.extensionId !== extensionId) {
                    continue;
                }
                deliver(client);
            }
        }
    }
    function getForwardCdpParams(value) {
        if (!value || typeof value !== 'object') {
            return undefined;
        }
        const record = value;
        if (typeof record.method !== 'string') {
            return undefined;
        }
        const sessionId = typeof record.sessionId === 'string' ? record.sessionId : undefined;
        return { method: record.method, sessionId, params: record.params };
    }
    async function sendToExtension({ extensionId, method, params, timeout = 30000, }) {
        const conn = getExtensionConnection(extensionId);
        if (!conn) {
            throw new Error('Extension not connected');
        }
        const resolvedExtensionId = conn.id;
        let id = 0;
        store.setState((s) => {
            const ext = s.extensions.get(resolvedExtensionId);
            if (!ext) {
                return s;
            }
            id = ext.messageId + 1;
            const newExtensions = new Map(s.extensions);
            newExtensions.set(resolvedExtensionId, { ...ext, messageId: id });
            return { ...s, extensions: newExtensions };
        });
        if (!id) {
            throw new Error('Extension not connected');
        }
        const message = { id, method, params };
        const forwardCdpParams = method === 'forwardCDPCommand' ? getForwardCdpParams(params) : undefined;
        if (forwardCdpParams) {
            logCdpJson({
                timestamp: new Date().toISOString(),
                direction: 'to-extension',
                message: {
                    method: forwardCdpParams.method,
                    sessionId: forwardCdpParams.sessionId,
                    params: forwardCdpParams.params,
                },
            });
        }
        return new Promise((resolve, reject) => {
            const timeoutId = setTimeout(() => {
                store.setState((s) => relayState.removeExtensionPendingRequest(s, {
                    extensionId: resolvedExtensionId,
                    requestId: id,
                }));
                reject(new Error(`Extension request timeout after ${timeout}ms: ${method}`));
            }, timeout);
            const pendingRequest = {
                resolve: (result) => {
                    clearTimeout(timeoutId);
                    resolve(result);
                },
                reject: (error) => {
                    clearTimeout(timeoutId);
                    reject(error);
                },
            };
            store.setState((s) => relayState.addExtensionPendingRequest(s, {
                extensionId: resolvedExtensionId,
                requestId: id,
                pendingRequest,
            }));
            const latestExt = store.getState().extensions.get(resolvedExtensionId);
            if (!latestExt?.ws) {
                clearTimeout(timeoutId);
                store.setState((s) => relayState.removeExtensionPendingRequest(s, {
                    extensionId: resolvedExtensionId,
                    requestId: id,
                }));
                reject(new Error('Extension not connected'));
                return;
            }
            try {
                latestExt.ws.send(JSON.stringify(message));
            }
            catch (error) {
                clearTimeout(timeoutId);
                store.setState((s) => relayState.removeExtensionPendingRequest(s, {
                    extensionId: resolvedExtensionId,
                    requestId: id,
                }));
                const sendError = error instanceof Error ? error : new Error(String(error));
                reject(new Error(`Extension send failed: ${method}`, { cause: sendError }));
            }
        });
    }
    // ==========================================================================
    // Managed browser relay (owner B): /browser/v1 plus scoped managed /cdp
    // clients. The extension inventory is the resource source of truth; this
    // instance caches it, enforces session/ownership rules and dispatches work.
    // ==========================================================================
    const managedRelayLogger = {
        log: (...args) => {
            logger?.log(...args);
        },
        error: (...args) => {
            logger?.error(...args);
        },
    };
    const managedRelay = new ManagedRelay({
        host,
        port,
        token,
        logger: managedRelayLogger,
        transport: {
            sendBrowserRequest: async ({ profileId, stableKey, request, timeoutMs }) => {
                const conn = getExtensionConnection(stableKey);
                if (!conn) {
                    throw new ManagedTransportError({
                        code: 'profile-disconnected',
                        message: `extension for profile ${profileId} is not connected`,
                        outcome: 'not-started',
                    });
                }
                try {
                    return await sendToExtension({ extensionId: conn.id, method: 'browserRequest', params: request, timeout: timeoutMs });
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    // 'not connected' / 'send failed' happen before the message reached the
                    // extension, so the operation never started. Everything else (timeout,
                    // connection closed mid-flight) leaves the outcome unknown and must not
                    // be replayed automatically.
                    const neverSent = message.includes('not connected') || message.includes('send failed');
                    const code = message.includes('timeout') ? 'timeout' : 'profile-disconnected';
                    throw new ManagedTransportError({ code, message: `browserRequest failed: ${message}`, outcome: neverSent ? 'not-started' : 'unknown' }, { cause: error });
                }
            },
            sendBrowserDomRequest: async ({ profileId, stableKey, connectionId, request, timeoutMs }) => {
                const conn = getExtensionConnection(stableKey);
                if (!conn || conn.id !== connectionId || conn.stableKey !== stableKey) {
                    throw new ManagedTransportError({
                        code: 'profile-disconnected',
                        message: `Firefox connection for profile ${profileId} changed before DOM dispatch`,
                        outcome: 'not-started',
                    });
                }
                try {
                    return await sendToExtension({
                        extensionId: connectionId,
                        method: 'browserDomRequest',
                        params: request,
                        timeout: timeoutMs,
                    });
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    throw new ManagedTransportError({
                        code: message.includes('timeout') ? 'timeout' : 'profile-disconnected',
                        message: `browserDomRequest failed: ${message}`,
                        outcome: message.includes('not connected') || message.includes('send failed') ? 'not-started' : 'unknown',
                    }, { cause: error });
                }
            },
            /**
             * `images: 'save'` bytes, fetched by the extension background and answered
             * as base64 on the same websocket. One answer may be far larger than any
             * control message — the channel's own frame budget (96 MiB, see
             * firefox-executor-protocol.ts) keeps it inside the 100 MiB ws default —
             * and it is validated by the relay before anything is written, so an
             * oversize or malformed answer is a clear failure, never a cut payload.
             */
            sendBrowserAssetRequest: async ({ profileId, stableKey, connectionId, request, timeoutMs }) => {
                const conn = getExtensionConnection(stableKey);
                if (!conn || conn.id !== connectionId || conn.stableKey !== stableKey) {
                    throw new ManagedTransportError({
                        code: 'profile-disconnected',
                        message: `Firefox connection for profile ${profileId} changed before the asset fetch`,
                        outcome: 'not-started',
                    });
                }
                try {
                    return await sendToExtension({
                        extensionId: connectionId,
                        method: FIREFOX_ASSET_REQUEST_METHOD,
                        params: request,
                        timeout: timeoutMs,
                    });
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    throw new ManagedTransportError({
                        code: message.includes('timeout') ? 'timeout' : 'profile-disconnected',
                        message: `${FIREFOX_ASSET_REQUEST_METHOD} failed: ${message}`,
                        outcome: message.includes('not connected') || message.includes('send failed') ? 'not-started' : 'unknown',
                    }, { cause: error });
                }
            },
            sendCdpCommand: async ({ profileId, stableKey, connectionId, sessionId, method, params, timeoutMs }) => {
                const conn = getExtensionConnection(stableKey);
                if (!conn || conn.id !== connectionId || conn.stableKey !== stableKey) {
                    throw new ManagedTransportError({
                        code: 'profile-disconnected',
                        message: `current extension connection for profile ${profileId} changed before the CDP command`,
                        outcome: 'not-started',
                    });
                }
                try {
                    return await sendToExtension({
                        extensionId: connectionId,
                        method: 'forwardCDPCommand',
                        params: { sessionId, method, params, source: 'server' },
                        timeout: timeoutMs,
                    });
                }
                catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    throw new ManagedTransportError({
                        code: message.includes('timeout') ? 'timeout' : 'profile-disconnected',
                        message: `CDP command failed: ${message}`,
                        outcome: 'unknown',
                    }, { cause: error });
                }
            },
        },
        hasConnectedExtensions: () => {
            return store.getState().extensions.size > 0;
        },
        closeManagedClient: ({ clientId, code, reason }) => {
            const client = store.getState().playwrightClients.get(clientId);
            if (!client) {
                return;
            }
            try {
                client.ws.close(code, reason);
            }
            catch (error) {
                logger?.log(pc.gray(`[managed-relay] failed to close managed client ${clientId}: ${error.message}`));
            }
        },
        poolFactory: managedExecutorPoolFactory,
    });
    /** Active managed /cdp clients by clientId (session/profile scoped). */
    const managedCdpClients = new Map();
    /** Target CDP sessions already announced to each managed client. */
    const managedAnnouncedTargetSessions = new Map();
    /**
     * Resolve live ownership sets for one managed scope: page targetIds from the
     * cached inventory plus extension CDP session/frame ids from the attached
     * target map. Called per command/event so revocations take effect immediately.
     */
    const resolveManagedScopeView = (scope) => {
        const view = managedRelay.getScope({ sessionId: scope.sessionId, profileId: scope.profileId });
        const profile = managedRelay.getState().profiles.get(scope.profileId);
        const extensionState = profile?.connectionId ? store.getState().extensions.get(profile.connectionId) : undefined;
        if (!extensionState) {
            return view;
        }
        const owned = Array.from(extensionState.connectedTargets.values()).filter((target) => {
            return view.targetIds.has(target.targetId);
        });
        managedRelay.noteOwnedTargetState({
            scope: view,
            cdpSessionIds: owned.map((target) => {
                return target.sessionId;
            }),
            frames: owned.flatMap((target) => {
                return Array.from(target.frameIds).map((frameId) => {
                    return { frameId, ownerTargetId: target.targetId };
                });
            }),
        });
        return view;
    };
    const isManagedTargetOwned = ({ scope, targetId, parentFrameId, }) => {
        if (managedRelay.isTargetInScope({ scope, targetId })) {
            return true;
        }
        if (!parentFrameId) {
            return false;
        }
        const ownerTargetId = scope.frameOwners.get(parentFrameId);
        return Boolean(ownerTargetId && scope.targetIds.has(ownerTargetId));
    };
    const announceManagedTargetsForInventory = ({ connectionId, profileId, browserEpoch, }) => {
        const extensionState = store.getState().extensions.get(connectionId);
        if (!extensionState) {
            return;
        }
        for (const [clientId, managedScope] of managedCdpClients) {
            if (managedScope.profileId !== profileId ||
                managedScope.browserEpoch !== browserEpoch ||
                managedScope.extensionConnectionId !== connectionId) {
                continue;
            }
            const announcedTargetSessions = managedAnnouncedTargetSessions.get(clientId);
            if (!announcedTargetSessions) {
                continue;
            }
            const scope = resolveManagedScopeView(managedScope);
            const visibleTargetSessions = new Set();
            const targets = Array.from(extensionState.connectedTargets.values()).filter((target) => {
                return !isRestrictedTarget(target.targetInfo);
            });
            for (const target of targets) {
                const attachedPayload = createAttachedTargetEvent({ target });
                if (!managedRelay.isEventInScope({
                    scope,
                    method: attachedPayload.method,
                    sessionId: attachedPayload.sessionId,
                    params: attachedPayload.params,
                })) {
                    continue;
                }
                visibleTargetSessions.add(target.sessionId);
                if (announcedTargetSessions.has(target.sessionId)) {
                    continue;
                }
                sendToPlaywright({
                    message: attachedPayload,
                    clientId,
                    source: 'server',
                });
            }
            for (const sessionId of Array.from(announcedTargetSessions)) {
                if (!visibleTargetSessions.has(sessionId)) {
                    announcedTargetSessions.delete(sessionId);
                }
            }
        }
    };
    const recordingRelays = new Map();
    // Find which extension connection owns a CDP tab session ID (pw-tab-*).
    // Used by recording routes where sessionId identifies the target tab.
    // Delegates to the pure derivation function from relay-state.ts.
    const findExtensionIdByCdpSession = (cdpSessionId) => {
        return relayState.findExtensionIdByCdpSession(store.getState(), cdpSessionId);
    };
    // Resolve recording route session ID (CDP tab session) to extension connection.
    const resolveRecordingRoute = async ({ sessionId, }) => {
        if (!sessionId) {
            return { extensionId: null, sessionId: null };
        }
        const extensionId = findExtensionIdByCdpSession(sessionId);
        return { extensionId, sessionId };
    };
    const getRecordingRelay = (extensionId) => {
        const allowDefault = !extensionId && store.getState().extensions.size === 1;
        const conn = getExtensionConnection(extensionId, { allowFallback: allowDefault });
        if (!conn) {
            return null;
        }
        const connId = conn.id;
        if (!recordingRelays.has(connId)) {
            recordingRelays.set(connId, new RecordingRelay((params) => sendToExtension({ extensionId: connId, ...params }), () => store.getState().extensions.has(connId), logger));
        }
        return recordingRelays.get(connId) || null;
    };
    // Stream relays pipe capture chunks to ffmpeg for live RTMP streaming
    // instead of accumulating them like RecordingRelay. Keyed per extension
    // connection exactly like recordingRelays.
    const streamRelays = new Map();
    const getStreamRelay = (extensionId) => {
        const allowDefault = !extensionId && store.getState().extensions.size === 1;
        const conn = getExtensionConnection(extensionId, { allowFallback: allowDefault });
        if (!conn) {
            return null;
        }
        const connId = conn.id;
        if (!streamRelays.has(connId)) {
            streamRelays.set(connId, new StreamRelay((params) => sendToExtension({ extensionId: connId, ...params }), () => store.getState().extensions.has(connId), logger));
        }
        return streamRelays.get(connId) || null;
    };
    // Auto-create an initial blank tab when no targets exist. Set
    // PLAYWRITER_AUTO_ENABLE=false to require manually enabled tabs instead.
    async function maybeAutoCreateInitialTab(extensionId) {
        if (!shouldAutoEnablePlaywriter()) {
            return;
        }
        const conn = getExtensionConnection(extensionId);
        if (!conn) {
            return;
        }
        if (conn.connectedTargets.size > 0) {
            return;
        }
        try {
            logger?.log(pc.blue('Auto-creating initial tab for Playwright client'));
            const result = (await sendToExtension({ extensionId, method: 'createInitialTab', timeout: 10000 }));
            if (result.success && result.sessionId && result.targetInfo) {
                store.setState((s) => relayState.addTarget(s, {
                    extensionId,
                    sessionId: result.sessionId,
                    targetId: result.targetInfo.targetId,
                    targetInfo: result.targetInfo,
                }));
                const updatedTargets = store.getState().extensions.get(extensionId)?.connectedTargets.size || 0;
                logger?.log(pc.blue(`Auto-created tab, now have ${updatedTargets} targets, url: ${result.targetInfo.url}`));
            }
        }
        catch (e) {
            logger?.error('Failed to auto-create initial tab:', e);
        }
    }
    function getPageTargetSessionIds({ extensionId }) {
        const extensionState = store.getState().extensions.get(extensionId);
        if (!extensionState) {
            return [];
        }
        return Array.from(extensionState.connectedTargets.values())
            .filter((target) => {
            return target.targetInfo.type === 'page';
        })
            .map((target) => {
            return target.sessionId;
        });
    }
    function maybeEmitBrowserDownloadCompatEvent({ method, params, extensionId, }) {
        const browserEventMethod = method === 'Page.downloadWillBegin'
            ? 'Browser.downloadWillBegin'
            : method === 'Page.downloadProgress'
                ? 'Browser.downloadProgress'
                : null;
        if (!browserEventMethod) {
            return;
        }
        sendToPlaywright({
            message: {
                method: browserEventMethod,
                params,
            },
            source: 'server',
            extensionId,
        });
    }
    async function applyDownloadBehaviorToTargets({ extensionId, behavior, source, targetSessionIds, }) {
        const pageBehavior = behavior.behavior === 'allowAndName' ? 'allow' : behavior.behavior;
        const pageParams = (() => {
            if (pageBehavior === 'allow' && behavior.downloadPath) {
                return { behavior: pageBehavior, downloadPath: behavior.downloadPath };
            }
            return { behavior: pageBehavior };
        })();
        const sessions = targetSessionIds || getPageTargetSessionIds({ extensionId });
        if (sessions.length === 0) {
            return;
        }
        await Promise.all(sessions.map(async (targetSessionId) => {
            try {
                await sendToExtension({
                    extensionId,
                    method: 'forwardCDPCommand',
                    params: {
                        sessionId: targetSessionId,
                        method: 'Page.setDownloadBehavior',
                        params: pageParams,
                        source,
                    },
                });
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logger?.log(pc.yellow(`[Server] Failed to apply Page.setDownloadBehavior to ${targetSessionId}: ${message}`));
            }
        }));
    }
    async function routeCdpCommand({ extensionId, method, params, sessionId, source, managedScope, }) {
        const conn = getExtensionConnection(extensionId);
        if (conn && firefoxConnections.has(conn.id)) {
            throw new Error('Firefox WebExtension profiles do not expose CDP; use the managed browser tools');
        }
        const connectedTargets = conn?.connectedTargets || new Map();
        const resolvedExtensionId = conn?.id || extensionId;
        const managedView = managedScope ? resolveManagedScopeView(managedScope) : null;
        if (managedView) {
            const rejection = managedRelay.validateCdpCommand({ scope: managedView, method, params, sessionId });
            if (rejection) {
                throw new Error(rejection);
            }
        }
        // Targets visible to this client. Managed clients never see other sessions'
        // targets, not even in list responses.
        const visibleTargets = Array.from(connectedTargets.values()).filter((target) => {
            if (isRestrictedTarget(target.targetInfo)) {
                return false;
            }
            if (!managedView) {
                return true;
            }
            return isManagedTargetOwned({
                scope: managedView,
                targetId: target.targetId,
                parentFrameId: target.targetInfo.parentFrameId,
            });
        });
        switch (method) {
            case 'Browser.getVersion': {
                return {
                    protocolVersion: '1.3',
                    product: 'Chrome/Extension-Bridge',
                    revision: '1.0.0',
                    userAgent: 'CDP-Bridge-Server/1.0.0',
                    jsVersion: 'V8',
                };
            }
            case 'Browser.setDownloadBehavior': {
                const downloadBehaviorParams = params;
                if (!downloadBehaviorParams?.behavior) {
                    throw new Error('behavior is required for Browser.setDownloadBehavior');
                }
                if (resolvedExtensionId) {
                    // Managed clients must not change the profile-wide cached behavior.
                    if (!managedView) {
                        extensionDownloadBehavior.set(resolvedExtensionId, downloadBehaviorParams);
                    }
                    await applyDownloadBehaviorToTargets({
                        extensionId: resolvedExtensionId,
                        behavior: downloadBehaviorParams,
                        source,
                        // Managed clients may only affect their own tabs, never the whole profile.
                        ...(managedView ? { targetSessionIds: Array.from(managedView.ownedCdpSessionIds) } : {}),
                    });
                }
                return {};
            }
            // Target.setAutoAttach is a CDP command Playwright sends on first connection.
            // We use it as the hook to auto-create an initial tab. If Playwright changes
            // its initialization sequence in the future, this could be moved to a different command.
            case 'Target.setAutoAttach': {
                if (sessionId) {
                    break;
                }
                if (conn) {
                    await maybeAutoCreateInitialTab(conn.id);
                }
                // Forward auto-attach so Chrome emits iframe Target.attachedToTarget events.
                // Playwright relies on these (with parentFrameId) when reconnecting over CDP.
                await sendToExtension({
                    extensionId: resolvedExtensionId,
                    method: 'forwardCDPCommand',
                    params: { method, params, source },
                });
                return {};
            }
            case 'Target.setDiscoverTargets': {
                return {};
            }
            case 'Target.attachToTarget': {
                const attachParams = params;
                if (!attachParams?.targetId) {
                    throw new Error('targetId is required for Target.attachToTarget');
                }
                for (const target of connectedTargets.values()) {
                    if (target.targetId === attachParams.targetId) {
                        return { sessionId: target.sessionId };
                    }
                }
                throw new Error(`Target ${attachParams.targetId} not found in connected targets`);
            }
            case 'Target.getTargetInfo': {
                const infoReqParams = params;
                const targetId = infoReqParams?.targetId;
                if (targetId) {
                    for (const target of visibleTargets) {
                        if (target.targetId === targetId) {
                            return { targetInfo: target.targetInfo };
                        }
                    }
                }
                if (sessionId) {
                    const target = visibleTargets.find((candidate) => {
                        return candidate.sessionId === sessionId;
                    });
                    if (target) {
                        return { targetInfo: target.targetInfo };
                    }
                }
                const firstTarget = visibleTargets[0];
                return { targetInfo: firstTarget?.targetInfo };
            }
            case 'Target.getTargets': {
                return {
                    targetInfos: visibleTargets.map((t) => ({
                        ...t.targetInfo,
                        attached: true,
                    })),
                };
            }
            case 'Target.createTarget': {
                return await sendToExtension({
                    extensionId: resolvedExtensionId,
                    method: 'forwardCDPCommand',
                    params: { method, params, source },
                });
            }
            case 'Target.closeTarget': {
                return await sendToExtension({
                    extensionId: resolvedExtensionId,
                    method: 'forwardCDPCommand',
                    params: { method, params, source },
                });
            }
            // Ghost Browser API - forward to extension for chrome.ghostPublicAPI/ghostProxies/projects
            case 'ghost-browser': {
                return await sendToExtension({
                    extensionId: resolvedExtensionId,
                    method: 'ghost-browser',
                    params,
                });
            }
            case 'Page.captureScreenshot': {
                // Hide playwriter UI, scrollbars, caret during screenshots (2 blocking + 1 fire-and-forget round trips)
                const screenshotSessionId = sessionId;
                const addClassExpr = `(() => {
          const id = '__playwriter_screenshot_style__';
          if (!document.getElementById(id)) {
            const s = document.createElement('style');
            s.id = id;
            s.textContent = [
              'html.playwriter-screenshot [data-playwriter-toolbar],',
              'html.playwriter-screenshot [data-playwriter-overlay],',
              'html.playwriter-screenshot #__playwriter_ghost_cursor__ { display: none !important; }',
              'html.playwriter-screenshot { scrollbar-width: none !important; }',
              'html.playwriter-screenshot::-webkit-scrollbar { display: none !important; }',
              'html.playwriter-screenshot *::-webkit-scrollbar { display: none !important; }',
              'html.playwriter-screenshot * { scrollbar-width: none !important; caret-color: transparent !important; }',
            ].join('\\n');
            (document.head || document.documentElement).appendChild(s);
          }
          document.documentElement.classList.add('playwriter-screenshot');
        })()`;
                const evalCmd = (expression) => ({
                    extensionId: resolvedExtensionId,
                    method: 'forwardCDPCommand',
                    params: { sessionId: screenshotSessionId, method: 'Runtime.evaluate', params: { expression }, source },
                });
                // 1. add class (must complete before capture)
                await sendToExtension(evalCmd(addClassExpr));
                // 2. capture screenshot
                const result = await sendToExtension({
                    extensionId: resolvedExtensionId,
                    method: 'forwardCDPCommand',
                    params: { sessionId: screenshotSessionId, method, params, source },
                });
                // 3. remove class
                await sendToExtension(evalCmd(`document.documentElement.classList.remove('playwriter-screenshot')`)).catch(() => { });
                return result;
            }
            case 'Runtime.enable': {
                if (!sessionId) {
                    break;
                }
                const contextCreatedPromise = new Promise((resolve) => {
                    const handler = ({ event }) => {
                        if (event.method === 'Runtime.executionContextCreated' && event.sessionId === sessionId) {
                            const params = event.params;
                            if (params?.context?.auxData?.isDefault === true) {
                                clearTimeout(timeout);
                                emitter.off('cdp:event', handler);
                                resolve();
                            }
                        }
                    };
                    const timeout = setTimeout(() => {
                        emitter.off('cdp:event', handler);
                        logger?.log(pc.yellow(`IMPORTANT: Runtime.enable timed out waiting for main frame executionContextCreated (sessionId: ${sessionId}). This may cause pages to not be visible immediately.`));
                        resolve();
                    }, 3000);
                    emitter.on('cdp:event', handler);
                });
                const result = await sendToExtension({
                    extensionId: resolvedExtensionId,
                    method: 'forwardCDPCommand',
                    params: { sessionId, method, params, source },
                });
                await contextCreatedPromise;
                return result;
            }
        }
        return await sendToExtension({
            extensionId: resolvedExtensionId,
            method: 'forwardCDPCommand',
            params: { sessionId, method, params, source },
        });
    }
    const app = new Hono();
    const firefoxTickets = new Map();
    const firefoxOriginPattern = /^moz-extension:\/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    // Global error handler — ensures server errors are logged, not silently swallowed
    app.onError((err, c) => {
        logger?.error('Unhandled route error:', err);
        return c.json({ error: err.message }, 500);
    });
    // CORS middleware for HTTP endpoints.
    // Only our extension IDs may read responses via fetch/XHR. The toolbar
    // Record button does not fetch from the page; the service worker does.
    // WebSocket connections have their own separate origin validation.
    app.use('*', cors({
        origin: (origin, c) => {
            if (c.req.path === '/extension/firefox-handshake' && firefoxOriginPattern.test(origin)) {
                return origin;
            }
            if (!origin.startsWith('chrome-extension://')) {
                return null;
            }
            const extensionId = origin.replace('chrome-extension://', '');
            if (!ALLOWED_EXTENSION_IDS.includes(extensionId)) {
                return null;
            }
            return origin;
        },
        allowMethods: ['GET', 'POST', 'HEAD', 'OPTIONS'],
    }));
    // Host header validation to prevent DNS rebinding attacks.
    // DNS rebinding is worse than a simple cross-origin request: the attacker
    // serves a page from http://evil.com:19988, then rebinds the DNS to
    // 127.0.0.1. The browser now considers requests to our relay as same-origin,
    // so Sec-Fetch-Site is "same-origin", CORS doesn't apply, and JSON POSTs
    // don't need preflight. This bypasses all our other defenses.
    // By rejecting any Host that isn't a known localhost value we kill DNS
    // rebinding at the root. When a valid token is provided (remote access), we
    // allow through regardless of Host since remote clients use real hostnames.
    // Parse the Host header into just the hostname, handling IPv6 brackets and
    // port suffixes. Returns null for missing or malformed values.
    function parseHostname(hostHeader) {
        const value = hostHeader?.trim().toLowerCase();
        if (!value) {
            return null;
        }
        // IPv6 in brackets: [::1] or [::1]:19988
        if (value.startsWith('[')) {
            const closingBracket = value.indexOf(']');
            if (closingBracket === -1) {
                return null;
            }
            const host = value.slice(0, closingBracket + 1);
            const rest = value.slice(closingBracket + 1);
            if (rest && !/^:\d+$/.test(rest)) {
                return null;
            }
            return host;
        }
        // Bare ::1 without brackets (uncommon but possible)
        if (value === '::1') {
            return '::1';
        }
        // hostname or hostname:port
        const colonIndex = value.indexOf(':');
        if (colonIndex === -1) {
            return value;
        }
        const host = value.slice(0, colonIndex);
        const portPart = value.slice(colonIndex + 1);
        if (!/^\d+$/.test(portPart)) {
            return null;
        }
        return host || null;
    }
    function hasValidToken(c) {
        if (!token) {
            return false;
        }
        const authHeader = c.req.header('authorization') || '';
        const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
        const queryToken = new URL(c.req.url, 'http://localhost').searchParams.get('token');
        return bearerToken === token || queryToken === token;
    }
    const requireTokenWhenConfigured = async (c, next) => {
        if (!token || hasValidToken(c)) {
            return next();
        }
        logger?.log(pc.red(`Rejecting ${c.req.path}: invalid or missing token`));
        return c.text('Unauthorized', 401);
    };
    app.use('*', async (c, next) => {
        const hostname = parseHostname(c.req.header('host'));
        if (hostname && isLoopbackHost(hostname)) {
            return next();
        }
        // Remote clients with a valid token are allowed regardless of Host
        if (hasValidToken(c)) {
            return next();
        }
        // Missing Host header from non-browser clients (curl without Host) is fine
        // in local mode since they're not browser-based DNS rebinding attacks
        if (!hostname && !token) {
            return next();
        }
        logger?.log(pc.red(`Rejecting request with unexpected Host header: ${c.req.header('host')} (DNS rebinding protection)`));
        return c.text('Forbidden - Invalid Host header', 403);
    });
    const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });
    app.post('/extension/firefox-handshake', requireTokenWhenConfigured, bodyLimit({ maxSize: 4096 }), async (c) => {
        const address = getConnInfo(c).remote.address;
        const origin = c.req.header('origin') ?? '';
        const hostname = parseHostname(c.req.header('host'));
        if (!isLocalPeerAddress(address) || !hostname || !isLoopbackHost(hostname)) {
            return c.text('Forbidden - Firefox handshake must be local', 403);
        }
        if (!firefoxOriginPattern.test(origin)) {
            return c.text('Forbidden - Firefox extension origin required', 403);
        }
        if (c.req.header('content-type')?.split(';')[0].trim() !== 'application/json') {
            return c.text('Content-Type must be application/json', 415);
        }
        let body;
        try {
            body = await c.req.json();
        }
        catch {
            return c.text('Invalid JSON', 400);
        }
        if (typeof body !== 'object' || body === null || Array.isArray(body)) {
            return c.text('installId required', 400);
        }
        const record = body;
        if (Object.keys(record).length !== 1 || typeof record.installId !== 'string' ||
            !/^[a-zA-Z0-9_-]{1,200}$/.test(record.installId)) {
            return c.text('Invalid installId', 400);
        }
        const now = Date.now();
        for (const [ticket, binding] of firefoxTickets) {
            if (binding.expiresAt <= now || binding.origin === origin) {
                firefoxTickets.delete(ticket);
            }
        }
        if (firefoxTickets.size >= 128) {
            return c.text('Too many pending Firefox handshakes', 429);
        }
        // Firefox assigns a random origin UUID per installation. This authenticates
        // a local extension context, not an AMO signature or a fixed add-on id.
        const ticket = crypto.randomBytes(32).toString('base64url');
        const expiresAt = now + 30_000;
        firefoxTickets.set(ticket, { origin, installId: record.installId, expiresAt });
        c.header('Cache-Control', 'no-store');
        return c.json({ ticket, expiresAt });
    });
    const getCdpWsUrl = (c) => {
        const hostHeader = c.req.header('host') || `${host}:${port}`;
        return `ws://${hostHeader}/cdp`;
    };
    app.get('/', (c) => {
        return c.text('OK');
    });
    app.get('/version', (c) => {
        return c.json({ version: VERSION });
    });
    app.use('/extension/status', requireTokenWhenConfigured);
    app.use('/extensions/status', requireTokenWhenConfigured);
    app.use('/json', requireTokenWhenConfigured);
    app.use('/json/*', requireTokenWhenConfigured);
    app.get('/extension/status', (c) => {
        const defaultExtension = getExtensionConnection(null, { allowFallback: true });
        const connected = store.getState().extensions.size > 0;
        const activeTargets = defaultExtension?.connectedTargets.size || 0;
        const info = defaultExtension?.info;
        return c.json({
            connected,
            activeTargets,
            browser: info?.browser || null,
            profile: info ? { email: info.email || '', id: info.id || '' } : null,
            playwriterVersion: info?.version || null,
        });
    });
    app.get('/extensions/status', (c) => {
        const extensions = Array.from(store.getState().extensions.values()).map((ext) => {
            return {
                extensionId: ext.id,
                stableKey: ext.stableKey,
                browser: ext.info.browser || null,
                profile: ext.info ? { email: ext.info.email || '', id: ext.info.id || '' } : null,
                activeTargets: ext.connectedTargets.size,
                playwriterVersion: ext.info?.version || null,
            };
        });
        return c.json({ extensions });
    });
    // ============================================================================
    // Managed browser API (/browser/v1)
    //
    // Pi talks to these routes with requestId/sessionId on every request.
    // - malformed JSON/fields -> 400, missing token -> 401
    // - normal protocol failures (including business failures) -> 200 with ok:false
    // - never falls back to the legacy /cli relay paths
    // ============================================================================
    app.use('/browser/v1/*', async (c, next) => {
        const secFetchSite = c.req.header('sec-fetch-site');
        if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
            logger?.log(pc.red(`Rejecting ${c.req.path}: cross-origin browser request (Sec-Fetch-Site: ${secFetchSite})`));
            return c.text('Forbidden - Cross-origin requests not allowed', 403);
        }
        if (token && !hasValidToken(c)) {
            logger?.log(pc.red(`Rejecting ${c.req.path}: invalid or missing token`));
            return c.text('Unauthorized', 401);
        }
        return next();
    });
    app.get('/browser/v1/capabilities', (c) => {
        return c.json(managedRelay.getCapabilities());
    });
    app.get('/browser/v1/profiles', (c) => {
        return c.json({ profiles: managedRelay.listProfiles() });
    });
    app.post('/browser/v1/request', 
    // Enforced while streaming, so an oversized or chunked body cannot buffer
    // unbounded memory before the check runs.
    bodyLimit({
        maxSize: MANAGED_REQUEST_BODY_LIMIT_BYTES,
        onError: (c) => {
            return c.json({ error: `request body exceeds ${MANAGED_REQUEST_BODY_LIMIT_BYTES} bytes` }, 400);
        },
    }), async (c) => {
        const contentType = c.req.header('content-type') || '';
        if (!contentType.includes('application/json')) {
            return c.json({ error: 'Content-Type must be application/json' }, 400);
        }
        const raw = await c.req.text();
        let bodyValue;
        try {
            bodyValue = JSON.parse(raw);
        }
        catch {
            return c.json({ error: 'malformed JSON request body' }, 400);
        }
        const parsed = parseBrowserRequest(bodyValue);
        if (!parsed.ok) {
            return c.json({ error: parsed.message }, 400);
        }
        const response = await managedRelay.handleRequest(parsed.value, { clientSignal: c.req.raw.signal });
        return c.json(response);
    });
    // CDP Discovery Endpoints - Standard Chrome DevTools Protocol HTTP API
    // Allows tools like Playwright to discover the WebSocket URL via http://host:port
    // Spec: https://chromium.googlesource.com/chromium/src/+/main/content/browser/devtools/devtools_http_handler.cc
    app
        .on(['GET', 'PUT'], '/json/version', (c) => {
        return c.json({
            Browser: `Playwriter/${VERSION}`,
            'Protocol-Version': '1.3',
            webSocketDebuggerUrl: getCdpWsUrl(c),
        });
    })
        .on(['GET', 'PUT'], '/json/version/', (c) => {
        return c.json({
            Browser: `Playwriter/${VERSION}`,
            'Protocol-Version': '1.3',
            webSocketDebuggerUrl: getCdpWsUrl(c),
        });
    })
        .on(['GET', 'PUT'], '/json/list', (c) => {
        const wsUrl = getCdpWsUrl(c);
        const defaultTargets = getExtensionConnection(null, { allowFallback: true })?.connectedTargets || new Map();
        return c.json(Array.from(defaultTargets.values()).map((t) => ({
            id: t.targetId,
            type: t.targetInfo.type,
            title: t.targetInfo.title,
            description: t.targetInfo.title,
            url: t.targetInfo.url,
            webSocketDebuggerUrl: wsUrl,
            devtoolsFrontendUrl: `/devtools/inspector.html?ws=${wsUrl.replace('ws://', '')}`,
        })));
    })
        .on(['GET', 'PUT'], '/json/list/', (c) => {
        const wsUrl = getCdpWsUrl(c);
        const defaultTargets = getExtensionConnection(null, { allowFallback: true })?.connectedTargets || new Map();
        return c.json(Array.from(defaultTargets.values()).map((t) => ({
            id: t.targetId,
            type: t.targetInfo.type,
            title: t.targetInfo.title,
            description: t.targetInfo.title,
            url: t.targetInfo.url,
            webSocketDebuggerUrl: wsUrl,
            devtoolsFrontendUrl: `/devtools/inspector.html?ws=${wsUrl.replace('ws://', '')}`,
        })));
    })
        .on(['GET', 'PUT'], '/json', (c) => {
        const wsUrl = getCdpWsUrl(c);
        const defaultTargets = getExtensionConnection(null, { allowFallback: true })?.connectedTargets || new Map();
        return c.json(Array.from(defaultTargets.values()).map((t) => ({
            id: t.targetId,
            type: t.targetInfo.type,
            title: t.targetInfo.title,
            description: t.targetInfo.title,
            url: t.targetInfo.url,
            webSocketDebuggerUrl: wsUrl,
            devtoolsFrontendUrl: `/devtools/inspector.html?ws=${wsUrl.replace('ws://', '')}`,
        })));
    })
        .on(['GET', 'PUT'], '/json/', (c) => {
        const wsUrl = getCdpWsUrl(c);
        const defaultTargets = getExtensionConnection(null, { allowFallback: true })?.connectedTargets || new Map();
        return c.json(Array.from(defaultTargets.values()).map((t) => ({
            id: t.targetId,
            type: t.targetInfo.type,
            title: t.targetInfo.title,
            description: t.targetInfo.title,
            url: t.targetInfo.url,
            webSocketDebuggerUrl: wsUrl,
            devtoolsFrontendUrl: `/devtools/inspector.html?ws=${wsUrl.replace('ws://', '')}`,
        })));
    });
    // Validate Origin header for WebSocket connections to prevent cross-origin attacks.
    // Browsers always send Origin header for WebSocket connections, but Node.js clients don't.
    // We only allow our specific extension IDs to prevent malicious websites or extensions
    // from connecting to the local WebSocket server.
    app.get('/cdp/:clientId?', (c, next) => {
        const origin = c.req.header('origin');
        // Validate Origin header if present (Node.js clients don't send it)
        if (origin) {
            if (origin.startsWith('chrome-extension://')) {
                const extensionId = origin.replace('chrome-extension://', '');
                if (!ALLOWED_EXTENSION_IDS.includes(extensionId)) {
                    logger?.log(pc.red(`Rejecting /cdp WebSocket from unknown extension: ${extensionId}`));
                    return c.text('Forbidden', 403);
                }
            }
            else {
                logger?.log(pc.red(`Rejecting /cdp WebSocket from origin: ${origin}`));
                return c.text('Forbidden', 403);
            }
        }
        if (token) {
            const url = new URL(c.req.url, 'http://localhost');
            const providedToken = url.searchParams.get('token');
            if (providedToken !== token) {
                return c.text('Unauthorized', 401);
            }
        }
        return next();
    }, upgradeWebSocket((c) => {
        const clientId = c.req.param('clientId') || 'default';
        const url = new URL(c.req.url, 'http://localhost');
        const requestedExtensionId = url.searchParams.get('extensionId');
        const requestedBrowserSessionId = url.searchParams.get('browserSessionId');
        // Managed clients (Pi executors) identify their scope with browserSessionId,
        // browserEpoch and connectionEpoch; legacy clients keep the old resolution.
        const managedConnection = requestedBrowserSessionId
            ? managedRelay.validateManagedConnection({
                sessionId: requestedBrowserSessionId,
                profileId: url.searchParams.get('profileId'),
                stableKey: requestedExtensionId,
                browserEpoch: url.searchParams.get('browserEpoch'),
                connectionEpoch: url.searchParams.get('connectionEpoch'),
            })
            : null;
        // When extensionId is explicit, resolve directly. Otherwise use fallback which
        // handles single-extension and uniquely-active-extension cases (#52).
        const resolvedExtension = managedConnection?.ok
            ? getExtensionConnection(managedConnection.scope.stableKey)
            : requestedExtensionId
                ? getExtensionConnection(requestedExtensionId)
                : getExtensionConnection(null, { allowFallback: true });
        const clientExtensionId = resolvedExtension?.id || null;
        const managedClientScope = managedConnection?.ok ? managedConnection.scope : null;
        const getBoundExtensionIdForClient = () => {
            const client = store.getState().playwrightClients.get(clientId);
            return client?.extensionId || null;
        };
        return {
            async onOpen(_event, ws) {
                if (store.getState().playwrightClients.has(clientId)) {
                    logger?.log(pc.yellow(`Rejecting duplicate Playwright clientId: ${clientId}`));
                    ws.close(4004, 'Duplicate Playwright clientId');
                    return;
                }
                if (managedConnection && !managedConnection.ok) {
                    logger?.log(pc.yellow(`Rejecting managed CDP client ${clientId}: ${managedConnection.reason}`));
                    ws.close(4002, managedConnection.reason.slice(0, 120));
                    return;
                }
                if (!clientExtensionId) {
                    const reason = managedClientScope
                        ? `Managed profile ${managedClientScope.profileId} is not connected`
                        : requestedExtensionId
                            ? `Unknown extensionId: ${requestedExtensionId}`
                            : 'Multiple extensions connected. Specify extensionId.';
                    logger?.log(pc.yellow(`Rejecting Playwright client ${clientId}: ${reason}`));
                    ws.close(4003, reason);
                    return;
                }
                // Add client first so it can receive Target.attachedToTarget events
                store.setState((s) => {
                    return relayState.addPlaywrightClient(s, { id: clientId, extensionId: clientExtensionId, ws });
                });
                if (managedClientScope) {
                    managedCdpClients.set(clientId, managedClientScope);
                    managedAnnouncedTargetSessions.set(clientId, new Set());
                    managedRelay.noteManagedClientOpen({ clientId, scope: managedClientScope });
                    logger?.log(pc.green(`Managed CDP client connected: ${clientId} (session ${managedClientScope.sessionId}, profile ${managedClientScope.profileId})`));
                }
                const extensionConnection = getExtensionConnection(clientExtensionId);
                const targetCount = extensionConnection?.connectedTargets.size || 0;
                logger?.log(pc.green(`Playwright client connected: ${clientId} (${store.getState().playwrightClients.size} total) (extension? ${!!extensionConnection}) (${targetCount} pages)`));
            },
            async onMessage(event, ws) {
                let message;
                try {
                    message = JSON.parse(event.data.toString());
                }
                catch {
                    return;
                }
                const { id, sessionId, method, params, source } = message;
                logCdpJson({
                    timestamp: new Date().toISOString(),
                    direction: 'from-playwright',
                    clientId,
                    message,
                });
                logCdpMessage({
                    direction: 'from-playwright',
                    clientId,
                    method,
                    sessionId,
                    id,
                });
                emitter.emit('cdp:command', { clientId, command: message });
                const boundExtensionId = getBoundExtensionIdForClient();
                const extensionConn = getExtensionConnection(boundExtensionId);
                if (!extensionConn) {
                    sendToPlaywright({
                        message: {
                            id,
                            sessionId,
                            error: { message: 'Extension not connected' },
                        },
                        clientId,
                    });
                    return;
                }
                try {
                    // Resolve the managed scope per message so revoked scopes fail closed.
                    const clientManagedScope = managedCdpClients.get(clientId) ?? null;
                    const result = await routeCdpCommand({
                        extensionId: extensionConn.id,
                        method,
                        params,
                        sessionId,
                        source,
                        managedScope: clientManagedScope,
                    });
                    const managedView = clientManagedScope ? resolveManagedScopeView(clientManagedScope) : null;
                    if (method === 'Target.setAutoAttach' && !sessionId) {
                        // Re-read state after async routeCdpCommand — targets may have changed
                        const freshExt = store.getState().extensions.get(extensionConn.id);
                        const freshTargets = freshExt?.connectedTargets || new Map();
                        for (const target of freshTargets.values()) {
                            // Skip restricted targets (extensions, chrome:// URLs, non-page types)
                            if (isRestrictedTarget(target.targetInfo)) {
                                continue;
                            }
                            if (managedView &&
                                !isManagedTargetOwned({
                                    scope: managedView,
                                    targetId: target.targetId,
                                    parentFrameId: target.targetInfo.parentFrameId,
                                })) {
                                continue;
                            }
                            const attachedPayload = {
                                method: 'Target.attachedToTarget',
                                params: {
                                    sessionId: target.sessionId,
                                    targetInfo: {
                                        ...target.targetInfo,
                                        attached: true,
                                    },
                                    waitingForDebugger: false,
                                },
                            };
                            if (!target.targetInfo.url) {
                                logger?.error(pc.red('[Server] WARNING: Target.attachedToTarget sent with empty URL!'), JSON.stringify(attachedPayload));
                            }
                            logger?.log(pc.magenta('[Server] Target.attachedToTarget full payload:'), JSON.stringify(attachedPayload));
                            sendToPlaywright({
                                message: attachedPayload,
                                clientId,
                                source: 'server',
                            });
                        }
                    }
                    if (method === 'Target.setDiscoverTargets' && params?.discover) {
                        const freshExt2 = store.getState().extensions.get(extensionConn.id);
                        const freshTargets2 = freshExt2?.connectedTargets || new Map();
                        for (const target of freshTargets2.values()) {
                            // Skip restricted targets (extensions, chrome:// URLs, non-page types)
                            if (isRestrictedTarget(target.targetInfo)) {
                                continue;
                            }
                            if (managedView &&
                                !isManagedTargetOwned({
                                    scope: managedView,
                                    targetId: target.targetId,
                                    parentFrameId: target.targetInfo.parentFrameId,
                                })) {
                                continue;
                            }
                            const targetCreatedPayload = {
                                method: 'Target.targetCreated',
                                params: {
                                    targetInfo: {
                                        ...target.targetInfo,
                                        attached: true,
                                    },
                                },
                            };
                            if (!target.targetInfo.url) {
                                logger?.error(pc.red('[Server] WARNING: Target.targetCreated sent with empty URL!'), JSON.stringify(targetCreatedPayload));
                            }
                            logger?.log(pc.magenta('[Server] Target.targetCreated full payload:'), JSON.stringify(targetCreatedPayload));
                            sendToPlaywright({
                                message: targetCreatedPayload,
                                clientId,
                                source: 'server',
                            });
                        }
                    }
                    if (method === 'Target.attachToTarget') {
                        const attachResponse = result;
                        const attachRequestParams = params;
                        if (attachResponse?.sessionId) {
                            const freshExt3 = store.getState().extensions.get(extensionConn.id);
                            const freshTargets3 = freshExt3?.connectedTargets || new Map();
                            const target = Array.from(freshTargets3.values()).find((t) => {
                                return t.targetId === attachRequestParams?.targetId;
                            });
                            if (target) {
                                const attachedPayload = {
                                    method: 'Target.attachedToTarget',
                                    params: {
                                        sessionId: attachResponse.sessionId,
                                        targetInfo: {
                                            ...target.targetInfo,
                                            attached: true,
                                        },
                                        waitingForDebugger: false,
                                    },
                                };
                                if (!target.targetInfo.url) {
                                    logger?.error(pc.red('[Server] WARNING: Target.attachedToTarget (from attachToTarget) sent with empty URL!'), JSON.stringify(attachedPayload));
                                }
                                logger?.log(pc.magenta('[Server] Target.attachedToTarget (from attachToTarget) payload:'), JSON.stringify(attachedPayload));
                                sendToPlaywright({
                                    message: attachedPayload,
                                    clientId,
                                    source: 'server',
                                });
                            }
                        }
                    }
                    const response = { id, sessionId, result };
                    sendToPlaywright({ message: response, clientId });
                    emitter.emit('cdp:response', { clientId, response, command: message });
                }
                catch (e) {
                    logger?.error('Error handling CDP command:', method, params, e);
                    const errorResponse = {
                        id,
                        sessionId,
                        error: { message: e.message },
                    };
                    sendToPlaywright({ message: errorResponse, clientId });
                    emitter.emit('cdp:response', { clientId, response: errorResponse, command: message });
                }
            },
            onClose() {
                if (managedCdpClients.has(clientId)) {
                    managedCdpClients.delete(clientId);
                    managedAnnouncedTargetSessions.delete(clientId);
                    managedRelay.noteManagedClientClosed({ clientId });
                }
                store.setState((s) => relayState.removePlaywrightClient(s, { clientId }));
                logger?.log(pc.yellow(`Playwright client disconnected: ${clientId} (${store.getState().playwrightClients.size} remaining)`));
            },
            onError(event) {
                logger?.error(`Playwright WebSocket error [${clientId}]:`, event);
            },
        };
    }));
    const getExtensionInfoFromRequest = (c) => {
        const browser = c.req.query('browser');
        const email = c.req.query('email');
        const id = c.req.query('id');
        const installId = c.req.query('installId');
        const version = c.req.query('v');
        return {
            browser: browser || undefined,
            email: email || undefined,
            id: id || undefined,
            installId: installId || undefined,
            version: version || undefined,
        };
    };
    app.get('/extension', (c, next) => {
        // 1. Host Validation: The extension endpoint must ONLY be accessed from localhost.
        // This prevents attackers on the network from hijacking the browser session
        // even if the server is exposed via 0.0.0.0.
        const info = getConnInfo(c);
        const remoteAddress = info.remote.address;
        const isLocalhost = isLocalPeerAddress(remoteAddress);
        if (!isLocalhost) {
            logger?.log(pc.red(`Rejecting /extension WebSocket from remote IP: ${remoteAddress}`));
            return c.text('Forbidden - Extension must be local', 403);
        }
        // 2. Origin Validation: Prevent browser-based attacks (CSRF).
        // Browsers cannot spoof the Origin header, so this ensures the connection
        // is coming from our specific Chrome Extension, not a malicious website.
        const origin = c.req.header('origin');
        if (origin && firefoxOriginPattern.test(origin)) {
            const hostname = parseHostname(c.req.header('host'));
            const ticket = c.req.query('ticket') ?? '';
            const binding = firefoxTickets.get(ticket);
            if (binding) {
                firefoxTickets.delete(ticket);
            }
            if (!hostname || !isLoopbackHost(hostname) || c.req.query('backend') !== 'webextension' ||
                !binding || binding.expiresAt <= Date.now() || binding.origin !== origin ||
                binding.installId !== c.req.query('installId')) {
                return c.text('Forbidden - Invalid Firefox handshake', 403);
            }
            return next();
        }
        if (!origin || !origin.startsWith('chrome-extension://')) {
            logger?.log(pc.red(`Rejecting /extension WebSocket: origin must be chrome-extension://, got: ${origin || 'none'}`));
            return c.text('Forbidden', 403);
        }
        const extensionId = origin.replace('chrome-extension://', '');
        if (!ALLOWED_EXTENSION_IDS.includes(extensionId)) {
            logger?.log(pc.red(`Rejecting /extension WebSocket from unknown extension: ${extensionId}`));
            return c.text('Forbidden', 403);
        }
        return next();
    }, upgradeWebSocket((c) => {
        const firefoxConnection = firefoxOriginPattern.test(c.req.header('origin') ?? '');
        const incomingExtensionInfo = {
            ...getExtensionInfoFromRequest(c),
            ...(firefoxConnection ? { browser: 'Firefox' } : {}),
        };
        const connectionId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        return {
            onOpen(_event, ws) {
                if (firefoxConnection) {
                    firefoxConnections.add(connectionId);
                }
                const stableKey = relayState.buildStableExtensionKey(incomingExtensionInfo, connectionId);
                // Check for existing connection with same stableKey and close it
                const existingExt = relayState.findExtensionByStableKey(store.getState(), stableKey);
                if (existingExt && existingExt.id !== connectionId) {
                    logger?.log(pc.yellow(`Replacing extension connection for ${stableKey} (${existingExt.id} -> ${connectionId})`));
                    if (existingExt.ws) {
                        existingExt.ws.close(4001, 'Extension Replaced');
                    }
                }
                // State transition: add extension with ws handle included.
                // Existing same-stableKey entry stays until old socket onClose.
                store.setState((s) => {
                    return relayState.addExtension(s, { id: connectionId, info: incomingExtensionInfo, stableKey, ws });
                });
                // Track connect order so stale browserInventory snapshots from older
                // connections are rejected after a reconnect.
                managedRelay.noteConnectionOpened({ connectionId });
                startExtensionPing(connectionId);
                logger?.log(`Extension connected (${connectionId})`);
            },
            async onMessage(event, ws) {
                const ext = store.getState().extensions.get(connectionId);
                if (!ext) {
                    ws.close(1000, 'Extension not registered');
                    return;
                }
                // Handle binary data (capture chunks). Streams and recordings share
                // the same WS messages; StreamRelay gets first pick and returns true
                // when the chunk belongs to an active stream (tabId sets are disjoint
                // because the extension refuses a second capture of the same tab).
                if (event.data instanceof ArrayBuffer || Buffer.isBuffer(event.data)) {
                    const buffer = Buffer.isBuffer(event.data) ? event.data : Buffer.from(event.data);
                    const streamRelay = streamRelays.get(connectionId);
                    if (streamRelay?.handleBinaryData(buffer)) {
                        return;
                    }
                    const relay = getRecordingRelay(connectionId);
                    if (relay) {
                        relay.handleBinaryData(buffer);
                    }
                    return;
                }
                let message;
                try {
                    message = JSON.parse(event.data.toString());
                }
                catch {
                    ws.close(1000, 'Invalid JSON');
                    return;
                }
                if (message.id !== undefined) {
                    const pending = (() => {
                        let pendingRequest = null;
                        store.setState((s) => {
                            const extensionEntry = s.extensions.get(connectionId);
                            if (!extensionEntry) {
                                return s;
                            }
                            const nextPendingRequest = extensionEntry.pendingRequests.get(message.id);
                            if (!nextPendingRequest) {
                                return s;
                            }
                            pendingRequest = nextPendingRequest;
                            return relayState.removeExtensionPendingRequest(s, {
                                extensionId: connectionId,
                                requestId: message.id,
                            });
                        });
                        return pendingRequest;
                    })();
                    if (!pending) {
                        logger?.log('Unexpected response with id:', message.id);
                        return;
                    }
                    if (message.error) {
                        pending.reject(new Error(message.error));
                    }
                    else {
                        pending.resolve(message.result);
                    }
                }
                else if (message.method === 'pong') {
                    // Keep-alive response, nothing to do
                }
                else if (message.method === 'log') {
                    const { level, args } = message.params;
                    const logFn = logger?.[level];
                    const logFunc = logFn || logger?.log;
                    const prefix = pc.yellow(`[Extension] [${level.toUpperCase()}]`);
                    logFunc?.(prefix, ...args);
                }
                else if (message.method === 'recordingData') {
                    const streamRelay = streamRelays.get(connectionId);
                    if (!streamRelay?.handleRecordingData(message)) {
                        const relay = getRecordingRelay(connectionId);
                        if (relay) {
                            relay.handleRecordingData(message);
                        }
                    }
                }
                else if (message.method === 'recordingCancelled') {
                    const streamRelay = streamRelays.get(connectionId);
                    if (!streamRelay?.handleRecordingCancelled(message)) {
                        const relay = getRecordingRelay(connectionId);
                        if (relay) {
                            relay.handleRecordingCancelled(message);
                        }
                    }
                }
                else {
                    // Managed profiles publish their authoritative ownership registry as a
                    // full browserInventory snapshot on connect and after every change.
                    const inventoryMessage = parseBrowserInventoryMessage(message);
                    if (inventoryMessage.found) {
                        if (!inventoryMessage.ok) {
                            logger?.log(pc.yellow(`[managed-relay] ignoring invalid browserInventory: ${inventoryMessage.message}`));
                            return;
                        }
                        if ((inventoryMessage.inventory.backend === 'webextension') !== firefoxConnection) {
                            ws.close(1008, 'Inventory backend does not match extension connection');
                            return;
                        }
                        const result = managedRelay.handleInventory({
                            connectionId,
                            info: {
                                browser: ext.info.browser,
                                email: ext.info.email,
                                installId: ext.info.installId,
                                stableKey: ext.stableKey,
                            },
                            inventory: inventoryMessage.inventory,
                        });
                        if (result.accepted) {
                            if (!firefoxConnection) {
                                announceManagedTargetsForInventory({
                                    connectionId,
                                    profileId: result.profile.profileId,
                                    browserEpoch: result.profile.browserEpoch,
                                });
                            }
                            logger?.log(pc.magenta(`[managed-relay] inventory profile=${result.profile.profileId} revision=${result.profile.revision} groups=${result.profile.groups.size} tabs=${result.profile.tabs.size}`));
                        }
                        return;
                    }
                    const extensionEvent = message;
                    if (firefoxConnection) {
                        return;
                    }
                    if (extensionEvent.method !== 'forwardCDPEvent') {
                        return;
                    }
                    const { method, params, sessionId } = extensionEvent.params;
                    // Drop high-frequency noise events before logging or forwarding.
                    // Old extensions may still send these; the relay filters them here.
                    if (DROPPED_CDP_EVENTS.has(method)) {
                        return;
                    }
                    if (!NOISY_LOG_EVENTS.has(method)) {
                        logCdpJson({
                            timestamp: new Date().toISOString(),
                            direction: 'from-extension',
                            message: { method, params, sessionId },
                        });
                    }
                    logCdpMessage({
                        direction: 'from-extension',
                        method,
                        sessionId,
                        params,
                    });
                    const cdpEvent = { method, sessionId, params };
                    emitter.emit('cdp:event', { event: cdpEvent, sessionId });
                    const extensionState = store.getState().extensions.get(connectionId);
                    const attributedSessionId = getTargetSessionId({ event: cdpEvent }) ?? sessionId;
                    managedRelay.handleCdpEvent({
                        connectionId,
                        rootCdpSessionId: extensionState
                            ? getRootPageSessionId({ extensionState, sessionId: attributedSessionId }) ?? attributedSessionId
                            : undefined,
                        sourceCdpSessionId: sessionId,
                        method,
                        params,
                    });
                    maybeEmitBrowserDownloadCompatEvent({ method, params, extensionId: connectionId });
                    if (method === 'Target.attachedToTarget') {
                        const targetParams = params;
                        const incomingSessionId = sessionId;
                        const iframeParentFrameId = targetParams.targetInfo.parentFrameId;
                        // Read current extension state for iframe parent lookup
                        const currentExtState = store.getState().extensions.get(connectionId);
                        const iframeOwnerSessionId = targetParams.targetInfo.type === 'iframe' && iframeParentFrameId && currentExtState
                            ? getPageTargetForFrameId({ extensionState: currentExtState, frameId: iframeParentFrameId })?.sessionId
                            : undefined;
                        // Filter out restricted targets (unsupported types, extension pages, chrome:// URLs, etc.)
                        if (isRestrictedTarget(targetParams.targetInfo)) {
                            if (targetParams.waitingForDebugger && targetParams.sessionId) {
                                void sendToExtension({
                                    extensionId: connectionId,
                                    method: 'forwardCDPCommand',
                                    params: {
                                        sessionId: targetParams.sessionId,
                                        method: 'Runtime.runIfWaitingForDebugger',
                                        params: {},
                                        source: 'server',
                                    },
                                }).catch((error) => {
                                    const msg = error instanceof Error ? error.message : String(error);
                                    logger?.log(pc.yellow('[Server] Failed to resume restricted target:'), msg);
                                });
                            }
                            logger?.log(pc.gray(`[Server] Ignoring restricted target: ${targetParams.targetInfo.type} (${targetParams.targetInfo.url})`));
                            return;
                        }
                        if (!targetParams.targetInfo.url) {
                            logger?.error(pc.red('[Extension] WARNING: Target.attachedToTarget received with empty URL!'), JSON.stringify({ method, params: targetParams, sessionId }));
                        }
                        logger?.log(pc.yellow('[Extension] Target.attachedToTarget full payload:'), JSON.stringify({ method, params: targetParams, sessionId }));
                        // Check if we already sent this target to clients (e.g., from Target.setAutoAttach response)
                        const alreadyConnected = currentExtState?.connectedTargets.has(targetParams.sessionId) ?? false;
                        // State transition: add/update target
                        store.setState((s) => relayState.addTarget(s, {
                            extensionId: connectionId,
                            sessionId: targetParams.sessionId,
                            targetId: targetParams.targetInfo.targetId,
                            targetInfo: targetParams.targetInfo,
                        }));
                        const cachedDownloadBehavior = extensionDownloadBehavior.get(connectionId);
                        if (cachedDownloadBehavior && targetParams.targetInfo.type === 'page') {
                            void applyDownloadBehaviorToTargets({
                                extensionId: connectionId,
                                behavior: cachedDownloadBehavior,
                                targetSessionIds: [targetParams.sessionId],
                            });
                        }
                        // Only forward to Playwright if this is a new target to avoid duplicates
                        if (!alreadyConnected) {
                            sendToPlaywright({
                                message: {
                                    // Iframe targets must be routed to the parent page sessionId so Playwright attaches them under the right page.
                                    // - iframeOwnerSessionId: derived parent session via parentFrameId -> page sessionId (frameId tracking).
                                    // - incomingSessionId: extension event sessionId for the parent tab.
                                    // The frameId mapping is racy: Target.attachedToTarget can arrive before Page.frameAttached/Page.frameNavigated populate frameIds.
                                    // When iframeOwnerSessionId is missing we must fall back to incomingSessionId, otherwise Playwright receives the attach on the root
                                    // session, detaches it, and the iframe stays paused (waitingForDebugger) which can hang navigations.
                                    sessionId: iframeOwnerSessionId ?? incomingSessionId,
                                    method: 'Target.attachedToTarget',
                                    params: targetParams,
                                },
                                source: 'extension',
                                extensionId: connectionId,
                            });
                        }
                    }
                    else if (method === 'Target.detachedFromTarget') {
                        const detachParams = params;
                        store.setState((s) => relayState.removeTarget(s, { extensionId: connectionId, sessionId: detachParams.sessionId }));
                        sendToPlaywright({
                            message: {
                                sessionId,
                                method: 'Target.detachedFromTarget',
                                params: detachParams,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else if (method === 'Target.targetCrashed') {
                        const crashParams = params;
                        store.setState((s) => relayState.removeTargetByCrash(s, { extensionId: connectionId, targetId: crashParams.targetId }));
                        logger?.log(pc.red('[Server] Target crashed, removing:'), crashParams.targetId);
                        sendToPlaywright({
                            message: {
                                method: 'Target.targetCrashed',
                                params: crashParams,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else if (method === 'Target.targetInfoChanged') {
                        const infoParams = params;
                        store.setState((s) => relayState.updateTargetInfo(s, { extensionId: connectionId, targetInfo: infoParams.targetInfo }));
                        sendToPlaywright({
                            message: {
                                method: 'Target.targetInfoChanged',
                                params: infoParams,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else if (method === 'Page.frameAttached') {
                        const frameParams = params;
                        if (sessionId) {
                            store.setState((s) => relayState.addFrameId(s, { extensionId: connectionId, sessionId, frameId: frameParams.frameId }));
                        }
                        sendToPlaywright({
                            message: {
                                sessionId,
                                method,
                                params,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else if (method === 'Page.frameDetached') {
                        const frameParams = params;
                        store.setState((s) => relayState.removeFrameId(s, { extensionId: connectionId, frameId: frameParams.frameId }));
                        sendToPlaywright({
                            message: {
                                sessionId,
                                method,
                                params,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else if (method === 'Page.frameNavigated') {
                        const frameParams = params;
                        if (sessionId) {
                            store.setState((s) => relayState.addFrameId(s, { extensionId: connectionId, sessionId, frameId: frameParams.frame.id }));
                        }
                        if (!frameParams.frame.parentId && sessionId) {
                            store.setState((s) => relayState.updateTargetUrl(s, {
                                extensionId: connectionId,
                                sessionId,
                                url: frameParams.frame.url,
                                title: frameParams.frame.name || undefined,
                            }));
                            logger?.log(pc.magenta('[Server] Updated target URL from Page.frameNavigated:'), frameParams.frame.url);
                        }
                        sendToPlaywright({
                            message: {
                                sessionId,
                                method,
                                params,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else if (method === 'Page.navigatedWithinDocument') {
                        const navParams = params;
                        if (sessionId) {
                            store.setState((s) => relayState.updateTargetUrl(s, { extensionId: connectionId, sessionId, url: navParams.url }));
                            logger?.log(pc.magenta('[Server] Updated target URL from Page.navigatedWithinDocument:'), navParams.url);
                        }
                        sendToPlaywright({
                            message: {
                                sessionId,
                                method,
                                params,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                    else {
                        sendToPlaywright({
                            message: {
                                sessionId,
                                method,
                                params,
                            },
                            source: 'extension',
                            extensionId: connectionId,
                        });
                    }
                }
            },
            onClose(event) {
                firefoxConnections.delete(connectionId);
                logger?.log(`Extension disconnected: code=${event.code} reason=${event.reason || 'none'} (${connectionId})`);
                // Cancel recordings BEFORE removing extension state (cancelRecording checks isExtensionConnected)
                const recordingRelay = recordingRelays.get(connectionId);
                if (recordingRelay) {
                    recordingRelay.cancelRecording({}).catch(() => {
                        // Ignore errors during cleanup
                    });
                }
                recordingRelays.delete(connectionId);
                // Kill any active ffmpeg streams for this extension connection
                const streamRelay = streamRelays.get(connectionId);
                if (streamRelay) {
                    streamRelay.destroyAll('Extension disconnected');
                }
                streamRelays.delete(connectionId);
                // Reject all pending I/O requests (state cleanup happens in removeExtension below)
                const closingExt = store.getState().extensions.get(connectionId);
                if (closingExt) {
                    stopExtensionPing(connectionId);
                    for (const pending of closingExt.pendingRequests.values()) {
                        pending.reject(new Error('Extension connection closed'));
                    }
                }
                // Managed: keep cached ownership but mark the profile offline and revoke
                // its executors/control connections. A reconnecting extension re-sends a
                // newer full inventory snapshot instead of the relay guessing ownership.
                managedRelay.handleConnectionClosed({ connectionId });
                const currentRelayState = store.getState();
                const closingExtension = currentRelayState.extensions.get(connectionId);
                const successorCandidates = closingExtension
                    ? Array.from(currentRelayState.extensions.values())
                        .reverse()
                        .filter((ext) => {
                        return ext.id !== connectionId && ext.stableKey === closingExtension.stableKey && Boolean(ext.ws);
                    })
                    : [];
                const successorExtension = closingExtension
                    ? successorCandidates[0]
                    : undefined;
                if (successorExtension) {
                    logger?.log(pc.yellow(`Rebinding clients from ${connectionId} to ${successorExtension.id} (stableKey: ${successorExtension.stableKey})`));
                    store.setState((s) => {
                        return relayState.rebindClientsToExtension(s, {
                            fromExtensionId: connectionId,
                            toExtensionId: successorExtension.id,
                        });
                    });
                }
                // Close playwright clients bound to this extension when no successor exists.
                if (!successorExtension) {
                    const { playwrightClients } = store.getState();
                    for (const client of playwrightClients.values()) {
                        if (client.extensionId === connectionId) {
                            client.ws.close(1000, 'Extension disconnected');
                        }
                    }
                }
                // State transition: remove extension + its bound clients atomically
                store.setState((s) => relayState.removeExtension(s, { extensionId: connectionId }));
            },
            onError(event) {
                logger?.error('Extension WebSocket error:', event);
            },
        };
    }));
    // ============================================================================
    // CLI Execute Endpoints - For stateful code execution via CLI
    // ============================================================================
    // Session counter for suggesting next session number
    let nextSessionNumber = 1;
    // Lazy-load ExecutorManager to avoid circular imports and only when needed
    let executorManager = null;
    const getExecutorManager = async () => {
        if (!executorManager) {
            const { ExecutorManager } = await import('./executor.js');
            // Pass config instead of URL so executor can generate unique client IDs for each connection
            executorManager = new ExecutorManager({
                cdpConfig: { host: '127.0.0.1', port, token },
                logger: logger || { log: console.error, error: console.error },
            });
        }
        return executorManager;
    };
    // ============================================================================
    // Security middleware for privileged HTTP routes (/cli/*, /recording/*, /mcp-log)
    //
    // CORS alone does NOT prevent cross-origin POST attacks. Browsers skip the
    // preflight for "simple" requests (POST + Content-Type: text/plain), so a
    // malicious website can fire-and-forget a POST to localhost:19988/cli/execute
    // and the code executes before CORS even enters the picture.
    //
    // Three layers of defense:
    // 1. Sec-Fetch-Site: browsers set this forbidden header on every request.
    //    If present and not "same-origin"/"none", it's a cross-origin browser
    //    request → reject. Node.js clients don't send it → unaffected.
    // 2. Content-Type must be application/json on POST. This forces a CORS
    //    preflight as a fallback, which our CORS policy already blocks.
    // 3. When token mode is enabled (remote access), require the token on EVERY
    //    request, including loopback. Tunnel agents (traforo, ngrok, cloudflared)
    //    forward public traffic from 127.0.0.1, so a loopback bypass would be
    //    a full auth bypass. In-process callers attach the token themselves
    //    via PLAYWRITER_TOKEN env (set by the `serve` command at startup).
    // ============================================================================
    const privilegedRouteMiddleware = async (c, next) => {
        // Block cross-origin browser requests via Sec-Fetch-Site header.
        // Browsers always set this forbidden header; it cannot be spoofed.
        // Non-browser clients (Node.js, curl, MCP) don't send it.
        // Exception: /recorder/start and /recorder/stop. The toolbar service worker
        // fetch is chrome-extension:// → 127.0.0.1, so Sec-Fetch-Site is cross-site.
        // Websites still cannot call these: CORS only allows our extension origin,
        // so a page preflight fails and the POST is never sent.
        const secFetchSite = c.req.header('sec-fetch-site');
        const isRecorderToggle = c.req.path === '/recorder/start' || c.req.path === '/recorder/stop';
        if (!isRecorderToggle && secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
            logger?.log(pc.red(`Rejecting ${c.req.path}: cross-origin browser request (Sec-Fetch-Site: ${secFetchSite})`));
            return c.text('Forbidden - Cross-origin requests not allowed', 403);
        }
        // Require application/json on POST to force CORS preflight as backup defense.
        // A text/plain POST is a "simple request" that skips preflight entirely.
        if (c.req.method === 'POST') {
            const contentType = c.req.header('content-type') || '';
            if (!contentType.includes('application/json')) {
                logger?.log(pc.red(`Rejecting ${c.req.path}: Content-Type must be application/json, got: ${contentType}`));
                return c.text('Content-Type must be application/json', 415);
            }
        }
        // When token mode is enabled (remote/serve mode), require authentication
        // on EVERY request, including loopback. Earlier versions bypassed the
        // check for 127.0.0.1/::1 to spare in-process callers, but that's unsafe:
        // when the relay is fronted by a tunnel agent (traforo, ngrok, cloudflared,
        // etc.) running as a local process, every public request reaches the relay
        // from 127.0.0.1 and would skip auth. In-process callers must instead
        // attach the token themselves — they read PLAYWRITER_TOKEN from env, which
        // the `serve` command sets at startup.
        if (token && !hasValidToken(c)) {
            logger?.log(pc.red(`Rejecting ${c.req.path}: invalid or missing token`));
            return c.text('Unauthorized', 401);
        }
        return next();
    };
    app.use('/cli/*', privilegedRouteMiddleware);
    app.use('/recording/*', privilegedRouteMiddleware);
    app.use('/recorder/*', privilegedRouteMiddleware);
    app.use('/stream/*', privilegedRouteMiddleware);
    app.use('/mcp-log', privilegedRouteMiddleware);
    app.post('/mcp-log', async (c) => {
        try {
            const body = await c.req.json();
            const level = typeof body?.level === 'string' ? body.level : 'log';
            const args = Array.isArray(body?.args) ? body.args : [];
            const logFn = level === 'error' ? logger?.error : logger?.log;
            const prefix = pc.red(`[MCP] [${level.toUpperCase()}]`);
            logFn?.(prefix, ...args);
            return c.json({ ok: true });
        }
        catch {
            return c.json({ ok: false }, 400);
        }
    });
    const DEFAULT_EXEC_TIMEOUT = Number(process.env.PLAYWRITER_EXEC_TIMEOUT) || 10000;
    app.post('/cli/execute', async (c) => {
        try {
            const body = await c.req.json();
            const sessionId = normalizeSessionId(body.sessionId);
            const { code, timeout = DEFAULT_EXEC_TIMEOUT } = body;
            if (!sessionId || !code) {
                return c.json({ error: 'sessionId and code are required' }, 400);
            }
            const manager = await getExecutorManager();
            const existingExecutor = manager.getSession(sessionId);
            if (!existingExecutor) {
                return c.json({ text: `Session ${sessionId} not found. Run 'playwriter session new' first.`, images: [], screenshots: [], isError: true }, 404);
            }
            // Touch cloud session activity tracking if this session is cloud-backed
            const cloudTracking = cloudSessionTracking.get(sessionId);
            if (cloudTracking) {
                cloudTracking.lastActivityAt = Date.now();
                cloudTracking.activeExecutions++;
            }
            let result;
            try {
                result = await existingExecutor.execute(code, timeout);
            }
            finally {
                if (cloudTracking) {
                    cloudTracking.activeExecutions--;
                    cloudTracking.lastActivityAt = Date.now();
                }
            }
            // Use the cloudTracking snapshot captured before execute (not a fresh
            // map lookup) so long-running executes that outlive idle cleanup still
            // report isCloud correctly.
            return c.json({ ...result, isCloud: Boolean(cloudTracking) });
        }
        catch (error) {
            logger?.error('Execute endpoint error:', error);
            return c.json({ text: `Server error: ${error.message}`, images: [], screenshots: [], isError: true }, 500);
        }
    });
    app.post('/cli/reset', async (c) => {
        try {
            const body = await c.req.json();
            const sessionId = normalizeSessionId(body.sessionId);
            if (!sessionId) {
                return c.json({ error: 'sessionId is required' }, 400);
            }
            const manager = await getExecutorManager();
            const existingExecutor = manager.getSession(sessionId);
            if (!existingExecutor) {
                return c.json({ error: `Session ${sessionId} not found. Run 'playwriter session new' first.` }, 404);
            }
            const { page, context } = await existingExecutor.reset();
            return c.json({
                success: true,
                pageUrl: page.url(),
                pagesCount: context.pages().length,
            });
        }
        catch (error) {
            logger?.error('Reset endpoint error:', error);
            return c.json({ error: error.message }, 500);
        }
    });
    app.get('/cli/sessions', async (c) => {
        const manager = await getExecutorManager();
        return c.json({ sessions: manager.listSessions() });
    });
    app.get('/cli/session/suggest', (c) => {
        return c.json({ next: nextSessionNumber });
    });
    app.post('/cli/session/new', async (c) => {
        const body = (await c.req.json().catch(() => ({})));
        const sessionId = String(nextSessionNumber++);
        // Resolve cwd with cross-OS awareness: if CLI runs on Windows and relay on
        // Linux (WSL), translate the Windows path to /mnt/<drive>/... so the sandbox
        // can actually reach it. See issue #107.
        const { resolveSessionCwd } = await import('./executor.js');
        const { cwd, warning: cwdWarning } = resolveSessionCwd(body.cwd);
        if (cwdWarning) {
            logger?.log(`[session ${sessionId}] ${cwdWarning}`);
        }
        // Headless mode: launch Chrome via chromium.launch(), no extension needed.
        // Force connection immediately so missing Chrome errors surface at creation time,
        // not on first execute call.
        if (body.headless) {
            const manager = await getExecutorManager();
            const executor = manager.getExecutor({
                sessionId,
                cwd: cwd || undefined,
                cdpConfig: { headless: true },
                sessionMetadata: {
                    extensionId: null,
                    browser: 'Chrome (Headless)',
                    profile: null,
                },
            });
            try {
                await executor.reset();
            }
            catch (error) {
                manager.deleteExecutor(sessionId);
                return c.json({ error: error instanceof Error ? error.message : String(error) }, 500);
            }
            const metadata = executor.getSessionMetadata();
            return c.json({
                id: sessionId,
                mode: 'headless',
                extensionId: metadata.extensionId,
                browser: metadata.browser,
                profile: metadata.profile,
                warning: cwdWarning,
            });
        }
        // Direct CDP mode: skip extension lookup, pass direct WebSocket URL to executor
        if (body.cdpEndpoint) {
            if (!body.cdpEndpoint.startsWith('ws://') && !body.cdpEndpoint.startsWith('wss://')) {
                return c.json({ error: `Invalid cdpEndpoint: must start with ws:// or wss:// (got: ${body.cdpEndpoint})` }, 400);
            }
            // Use first profile from discovery for session metadata (if available)
            const firstProfile = body.profiles?.[0];
            const cloudTimeoutAt = body.cloud?.timeoutAt
                ? (typeof body.cloud.timeoutAt === 'string' ? new Date(body.cloud.timeoutAt).getTime() : body.cloud.timeoutAt)
                : undefined;
            const manager = await getExecutorManager();
            const executor = manager.getExecutor({
                sessionId,
                cwd: cwd || undefined,
                cdpConfig: { directCdpUrl: appendSessionToWsUrl(body.cdpEndpoint, sessionId) },
                sessionMetadata: {
                    extensionId: null,
                    browser: body.browser || null,
                    profile: firstProfile ? { email: firstProfile.email, id: firstProfile.name } : null,
                },
                cloudSession: body.cloud ? { timeoutAt: cloudTimeoutAt, blockProxyResources: body.cloud.blockProxyResources } : undefined,
            });
            const metadata = executor.getSessionMetadata();
            // Register cloud session tracking if cloud metadata was provided
            if (body.cloud) {
                cloudSessionTracking.set(sessionId, {
                    cloudSessionId: body.cloud.cloudSessionId,
                    cloudBaseUrl: body.cloud.cloudBaseUrl,
                    cloudToken: body.cloud.cloudToken,
                    lastActivityAt: Date.now(),
                    activeExecutions: 0,
                    timeoutAt: cloudTimeoutAt,
                });
                persistCloudSessions();
            }
            return c.json({
                id: sessionId,
                mode: 'direct',
                extensionId: metadata.extensionId,
                browser: metadata.browser,
                profile: metadata.profile,
                warning: cwdWarning,
            });
        }
        // Extension mode (existing behavior)
        const extensionId = body.extensionId || null;
        const allowDefault = !extensionId && store.getState().extensions.size === 1;
        const conn = getExtensionConnection(extensionId, { allowFallback: allowDefault });
        if (!conn) {
            const error = extensionId
                ? `Extension not connected: ${extensionId}`
                : 'Multiple extensions connected. Specify extensionId.';
            return c.json({ error }, 404);
        }
        const manager = await getExecutorManager();
        const executor = manager.getExecutor({
            sessionId,
            cwd: cwd || undefined,
            sessionMetadata: {
                extensionId: conn.stableKey,
                browser: conn.info.browser || null,
                profile: conn.info ? { email: conn.info.email || '', id: conn.info.id || '' } : null,
            },
        });
        const metadata = executor.getSessionMetadata();
        return c.json({
            id: sessionId,
            mode: 'extension',
            extensionId: metadata.extensionId,
            browser: metadata.browser,
            profile: metadata.profile,
            warning: cwdWarning,
        });
    });
    app.get('/cli/session/:id', async (c) => {
        const sessionId = c.req.param('id');
        const manager = await getExecutorManager();
        const executor = manager.getSession(sessionId);
        if (!executor) {
            return c.json({ error: 'not found' }, 404);
        }
        return c.json(executor.getSessionInfo({ id: sessionId }));
    });
    app.post('/cli/session/delete', async (c) => {
        try {
            const body = await c.req.json();
            const sessionId = normalizeSessionId(body.sessionId);
            if (!sessionId) {
                return c.json({ error: 'sessionId is required' }, 400);
            }
            const manager = await getExecutorManager();
            const executor = manager.getSession(sessionId);
            // Close headless context before deleting to prevent context/page leaks
            // on the shared headless browser. Only affects headless sessions.
            if (executor) {
                await executor.closeHeadlessContext();
            }
            const deleted = manager.deleteExecutor(sessionId);
            if (!deleted) {
                return c.json({ error: `Session ${sessionId} not found` }, 404);
            }
            // If this was a cloud-backed session, stop the VM only if no other
            // relay session is still using the same cloud VM (reference counting).
            const cloudTracking = cloudSessionTracking.get(sessionId);
            if (cloudTracking) {
                const shouldStopVm = !hasOtherCloudReferences(sessionId, cloudTracking.cloudSessionId);
                cloudSessionTracking.delete(sessionId);
                persistCloudSessions();
                if (shouldStopVm) {
                    disconnectCloudVm(cloudTracking);
                }
            }
            return c.json({ success: true });
        }
        catch (error) {
            logger?.error('Delete session endpoint error:', error);
            return c.json({ error: error.message }, 500);
        }
    });
    // ============================================================================
    // Recording Endpoints - For screen recording via chrome.tabCapture
    // ============================================================================
    app.post('/recording/start', async (c) => {
        const body = await c.req.json();
        const sessionId = normalizeSessionId(body.sessionId);
        const { sessionId: _sessionId, ...recordingOptions } = body;
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getRecordingRelay(extensionId);
        if (!relay) {
            return c.json({ success: false, error: 'Extension not connected' }, 500);
        }
        const recordingParams = (resolvedSessionId
            ? { ...recordingOptions, sessionId: resolvedSessionId }
            : recordingOptions);
        const result = await relay.startRecording(recordingParams);
        const status = result.success ? 200 : result.error?.includes('required') ? 400 : 500;
        return c.json(result, status);
    });
    app.post('/recording/stop', async (c) => {
        const body = await c.req.json();
        const sessionId = normalizeSessionId(body.sessionId);
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getRecordingRelay(extensionId);
        if (!relay) {
            return c.json({ success: false, error: 'Extension not connected' }, 500);
        }
        const stopParams = resolvedSessionId ? { sessionId: resolvedSessionId } : {};
        const result = await relay.stopRecording(stopParams);
        const status = result.success ? 200 : result.error?.includes('not found') ? 404 : 500;
        return c.json(result, status);
    });
    app.get('/recording/status', async (c) => {
        const sessionId = normalizeSessionId(c.req.query('sessionId'));
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getRecordingRelay(extensionId);
        if (!relay) {
            return c.json({ isRecording: false });
        }
        const isRecordingParams = resolvedSessionId ? { sessionId: resolvedSessionId } : {};
        const result = await relay.isRecording(isRecordingParams);
        return c.json(result);
    });
    app.post('/recording/cancel', async (c) => {
        const body = await c.req.json();
        const sessionId = normalizeSessionId(body.sessionId);
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getRecordingRelay(extensionId);
        if (!relay) {
            return c.json({ success: false, error: 'Extension not connected' }, 500);
        }
        const cancelParams = resolvedSessionId ? { sessionId: resolvedSessionId } : {};
        const result = await relay.cancelRecording(cancelParams);
        return c.json(result);
    });
    // Push a fire-and-forget notification to all connected extensions.
    // No `id` field = no response expected; the extension handles it as a one-way event.
    function notifyExtensionRecorderState(recording) {
        const message = JSON.stringify({ method: 'setRecorderState', params: { recording } });
        for (const ext of store.getState().extensions.values()) {
            ext.ws?.send(message);
        }
    }
    // ============================================================================
    // Action Record Endpoints - Record user interactions as a JSON array for skill
    // generation (playwriter recorder start/stop). Runs inside the relay daemon so
    // recording survives CLI exits. Events persist in ~/.playwriter/recordings/.
    // ============================================================================
    // Memoized as a promise so concurrent first calls share one manager instance
    let actionRecordingManagerPromise = null;
    const getActionRecordingManager = () => {
        if (!actionRecordingManagerPromise) {
            actionRecordingManagerPromise = import('./action-recorder.js').then(({ ActionRecordingManager }) => {
                return new ActionRecordingManager({
                    logger: logger || { log: console.error, error: console.error },
                    onActiveChanged: (active) => {
                        notifyExtensionRecorderState(active);
                    },
                });
            });
            // Don't cache a rejected import forever; allow the next call to retry
            actionRecordingManagerPromise.catch(() => {
                actionRecordingManagerPromise = null;
            });
        }
        return actionRecordingManagerPromise;
    };
    // RecordingError carries an HTTP status code hint (409 duplicate, 404 missing, 400 ambiguous)
    const recordingErrorStatus = (error) => {
        const statusCode = error.statusCode;
        if (statusCode === 400 || statusCode === 404 || statusCode === 409) {
            return statusCode;
        }
        return 500;
    };
    app.post('/recorder/start', async (c) => {
        let body;
        try {
            body = await c.req.json();
        }
        catch {
            body = {};
        }
        try {
            const manager = await getExecutorManager();
            const recordingManager = await getActionRecordingManager();
            const { pickRecorderStartSession } = await import('./action-recorder.js');
            // Toolbar sends no sessionId. Never fail on many sessions: reuse a free
            // extension session, or create one. Session pick does not matter for
            // playback; the agent chooses the recording at stop time by page URL.
            const pick = pickRecorderStartSession({
                explicitSessionId: normalizeSessionId(body.sessionId) || undefined,
                sessions: manager.listSessions(),
                busySessionIds: recordingManager.list().map((recording) => {
                    return recording.sessionId;
                }),
            });
            const sessionId = (() => {
                if (pick.kind === 'use') {
                    return pick.sessionId;
                }
                const conn = getExtensionConnection(null, {
                    allowFallback: store.getState().extensions.size === 1,
                });
                if (!conn) {
                    throw new Error('Extension is not connected. Enable Playwriter on a tab first.');
                }
                const createdId = String(nextSessionNumber++);
                manager.getExecutor({
                    sessionId: createdId,
                    sessionMetadata: {
                        extensionId: conn.stableKey,
                        browser: conn.info.browser || null,
                        profile: conn.info ? { email: conn.info.email || '', id: conn.info.id || '' } : null,
                    },
                });
                return createdId;
            })();
            const executor = manager.getSession(sessionId);
            if (!executor) {
                return c.json({ error: `Session ${sessionId} not found. Run 'playwriter session new' first.` }, 404);
            }
            const context = await executor.getBrowserContext();
            const recorder = await recordingManager.start({ context, sessionId });
            return c.json({ recordingId: recorder.recordingId, sessionId, file: recorder.filePath });
        }
        catch (error) {
            logger?.error('Record start endpoint error:', error);
            return c.json({ error: error.message }, recordingErrorStatus(error));
        }
    });
    app.post('/recorder/stop', async (c) => {
        try {
            const body = await c.req.json().catch(() => ({}));
            const recordingId = normalizeSessionId(body.recordingId);
            const recordingManager = await getActionRecordingManager();
            const result = await recordingManager.stop({ recordingId: recordingId || undefined });
            return c.json(result);
        }
        catch (error) {
            const recordings = error.recordings;
            return c.json(recordings ? { error: error.message, recordings } : { error: error.message }, recordingErrorStatus(error));
        }
    });
    app.get('/recorder/status', async (c) => {
        const recordingManager = await getActionRecordingManager();
        return c.json({ recordings: recordingManager.list() });
    });
    // Serve recorded events so `recorder events` works against a remote relay
    // (the events file lives on the relay's machine, not the CLI's)
    app.get('/recorder/events/:id', async (c) => {
        const { recordingFilePath, latestRecordingId } = await import('./action-recorder.js');
        // 'latest' resolves to the most recent recording so the CLI can omit the id
        const param = c.req.param('id');
        if (param !== 'latest' && !/^\d+$/.test(param)) {
            return c.json({ error: 'Invalid recording id' }, 400);
        }
        const recordingId = param === 'latest' ? latestRecordingId() : param;
        if (!recordingId) {
            return c.json({ error: 'No recordings found' }, 404);
        }
        const filePath = recordingFilePath(recordingId);
        try {
            const content = await fs.promises.readFile(filePath, 'utf-8');
            return c.text(content);
        }
        catch {
            return c.json({ error: `Recording ${recordingId} not found` }, 404);
        }
    });
    // ============================================================================
    // Streaming Endpoints - Live RTMP streaming of a tab via ffmpeg
    // ============================================================================
    app.post('/stream/start', async (c) => {
        const body = await c.req.json();
        const sessionId = normalizeSessionId(body.sessionId);
        const { sessionId: _sessionId, ...streamOptions } = body;
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getStreamRelay(extensionId);
        if (!relay) {
            return c.json({ success: false, error: 'Extension not connected' }, 500);
        }
        const streamParams = resolvedSessionId
            ? { ...streamOptions, sessionId: resolvedSessionId }
            : streamOptions;
        const result = await relay.startStream(streamParams);
        const status = result.success ? 200 : result.error?.includes('required') ? 400 : 500;
        return c.json(result, status);
    });
    app.post('/stream/stop', async (c) => {
        const body = await c.req.json();
        const sessionId = normalizeSessionId(body.sessionId);
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getStreamRelay(extensionId);
        if (!relay) {
            return c.json({ success: false, error: 'Extension not connected' }, 500);
        }
        const stopParams = resolvedSessionId ? { sessionId: resolvedSessionId } : {};
        const result = await relay.stopStream(stopParams);
        const status = result.success ? 200 : result.error?.includes('No active stream') ? 404 : 500;
        return c.json(result, status);
    });
    app.get('/stream/status', async (c) => {
        const sessionId = normalizeSessionId(c.req.query('sessionId'));
        const { extensionId, sessionId: resolvedSessionId } = await resolveRecordingRoute({ sessionId });
        const relay = getStreamRelay(extensionId);
        if (!relay) {
            return c.json({ streaming: false });
        }
        const result = relay.streamStatus(resolvedSessionId ? { sessionId: resolvedSessionId } : {});
        return c.json(result);
    });
    const cloudSessionTracking = new Map();
    const CLOUD_IDLE_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
    /** Check if any OTHER relay session references the same cloud VM.
     *  Used to prevent stopping a VM that's still used by another relay session
     *  (e.g. user attached twice via `session new --browser cloud-1`). */
    function hasOtherCloudReferences(relaySessionId, cloudSessionId) {
        for (const [otherId, tracking] of cloudSessionTracking) {
            if (otherId !== relaySessionId && tracking.cloudSessionId === cloudSessionId) {
                return true;
            }
        }
        return false;
    }
    /** Disconnect a cloud VM via the website API (best-effort, non-blocking). */
    function disconnectCloudVm(tracking) {
        fetch(new URL('/api/cloud/disconnect', tracking.cloudBaseUrl).toString(), {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${tracking.cloudToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ cloudSessionId: tracking.cloudSessionId }),
        }).catch((err) => {
            logger?.error('[Cloud] Failed to disconnect cloud session:', err);
        });
    }
    // ── Cloud session crash recovery ──────────────────────────────────
    // Persist cloud session IDs to disk so orphaned VMs can be cleaned up
    // if the relay process crashes. On startup, read the file and disconnect
    // any leftover VMs (best-effort).
    const CLOUD_SESSIONS_FILE = cloudSessionsFilePath === false
        ? null
        : (cloudSessionsFilePath ?? path.join(os.homedir(), '.playwriter', 'cloud-sessions.json'));
    // Only unlink the file on shutdown when THIS relay instance wrote it: an idle
    // relay sharing a path must never delete another live relay's recovery state.
    let ownsCloudSessionsFile = false;
    function persistCloudSessions() {
        if (!CLOUD_SESSIONS_FILE)
            return;
        // Dedupe by cloudSessionId — multiple relay sessions can reference the same VM
        const seen = new Set();
        const entries = [];
        for (const t of cloudSessionTracking.values()) {
            if (seen.has(t.cloudSessionId))
                continue;
            seen.add(t.cloudSessionId);
            entries.push({
                cloudSessionId: t.cloudSessionId,
                cloudBaseUrl: t.cloudBaseUrl,
                cloudToken: t.cloudToken,
            });
        }
        try {
            if (entries.length > 0) {
                const dir = path.dirname(CLOUD_SESSIONS_FILE);
                fs.mkdirSync(dir, { recursive: true });
                // Atomic write: write to temp file then rename, so a crash mid-write
                // doesn't leave corrupt JSON that blocks future cleanup. Unique tmp per process.
                const tmpFile = `${CLOUD_SESSIONS_FILE}.${process.pid}.tmp`;
                fs.writeFileSync(tmpFile, JSON.stringify(entries), { encoding: 'utf-8', mode: 0o600 });
                fs.renameSync(tmpFile, CLOUD_SESSIONS_FILE);
                ownsCloudSessionsFile = true;
            }
            else if (ownsCloudSessionsFile) {
                try {
                    fs.unlinkSync(CLOUD_SESSIONS_FILE);
                }
                catch { /* already gone */ }
                ownsCloudSessionsFile = false;
            }
        }
        catch {
            // Best-effort: don't crash relay if disk write fails
        }
    }
    function cleanupOrphanedCloudSessions() {
        if (!CLOUD_SESSIONS_FILE)
            return;
        let raw;
        try {
            raw = fs.readFileSync(CLOUD_SESSIONS_FILE, 'utf-8');
        }
        catch {
            return; // No file — nothing to clean up
        }
        let entries;
        try {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed))
                return;
            // Validate shape: each entry must have cloudSessionId and cloudBaseUrl
            entries = parsed.filter((e) => {
                return e && typeof e.cloudSessionId === 'string' && typeof e.cloudBaseUrl === 'string' && typeof e.cloudToken === 'string';
            });
        }
        catch {
            // Corrupt JSON (e.g. crash during non-atomic write) — just remove it
            try {
                fs.unlinkSync(CLOUD_SESSIONS_FILE);
            }
            catch { /* ignore */ }
            return;
        }
        if (!entries.length) {
            try {
                fs.unlinkSync(CLOUD_SESSIONS_FILE);
            }
            catch { /* ignore */ }
            return;
        }
        logger?.log(pc.yellow(`[Cloud] Found ${entries.length} orphaned cloud session(s) from previous relay. Cleaning up...`));
        // Remove file after we've read it — disconnect calls are best-effort async.
        // If they fail, the BU VM will eventually hit its own timeout anyway.
        try {
            fs.unlinkSync(CLOUD_SESSIONS_FILE);
        }
        catch { /* ignore */ }
        for (const entry of entries) {
            disconnectCloudVm({
                cloudSessionId: entry.cloudSessionId,
                cloudBaseUrl: entry.cloudBaseUrl,
                cloudToken: entry.cloudToken,
                lastActivityAt: 0,
                activeExecutions: 0,
            });
        }
    }
    const cloudIdleInterval = setInterval(async () => {
        const now = Date.now();
        // Collect idle sessions first, then process — avoid mutating map during iteration
        const idleSessions = [];
        for (const [sessionId, tracking] of cloudSessionTracking) {
            // VM already past BU hard timeout — schedule for cleanup regardless of activity
            if (tracking.timeoutAt && tracking.timeoutAt <= now) {
                idleSessions.push([sessionId, tracking]);
                continue;
            }
            // Timeout warnings are handled by the executor on each execute() call
            // (deduped by minute bucket) — no need to enqueue from the relay interval.
            if (tracking.activeExecutions > 0)
                continue;
            if (now - tracking.lastActivityAt > CLOUD_IDLE_TIMEOUT_MS) {
                idleSessions.push([sessionId, tracking]);
            }
        }
        if (idleSessions.length > 0) {
            for (const [sessionId, tracking] of idleSessions) {
                logger?.log(pc.yellow(`[Cloud] Stopping idle relay session ${sessionId} (idle > 10 min)`));
                // Check if other relay sessions reference the same cloud VM.
                // Only stop the VM when this is the last relay session for it.
                const shouldStopVm = !hasOtherCloudReferences(sessionId, tracking.cloudSessionId);
                cloudSessionTracking.delete(sessionId);
                executorManager?.deleteExecutor(sessionId);
                if (shouldStopVm) {
                    disconnectCloudVm(tracking);
                }
            }
            persistCloudSessions();
        }
    }, 60_000);
    // Use createAdaptorServer instead of serve() so we control the listen()
    // timing. This lets us inject WebSocket upgrade handlers before binding and
    // await the bind to surface EADDRINUSE as a catchable error (issue #75).
    const server = createAdaptorServer({ fetch: app.fetch, hostname: host });
    injectWebSocket(server);
    await new Promise((resolve, reject) => {
        const onListening = () => {
            server.off('error', onError);
            resolve();
        };
        const onError = (error) => {
            server.off('listening', onListening);
            reject(error);
        };
        server.once('listening', onListening);
        server.once('error', onError);
        server.listen(port, host);
    });
    // Clean up orphaned cloud sessions from a previous relay crash.
    // Must run AFTER successful listen — if another relay is already running,
    // we'd fail with EADDRINUSE but only after killing its live VMs.
    cleanupOrphanedCloudSessions();
    const boundAddress = server.address();
    const boundPort = typeof boundAddress === 'object' && boundAddress !== null ? boundAddress.port : port;
    const wsHost = `ws://${formatHostForUrl(host)}:${boundPort}`;
    const cdpEndpoint = `${wsHost}/cdp`;
    const extensionEndpoint = `${wsHost}/extension`;
    logger?.log('CDP relay server started');
    logger?.log('Host:', host);
    logger?.log('Port:', boundPort);
    logger?.log('Extension endpoint:', extensionEndpoint);
    logger?.log('CDP endpoint:', cdpEndpoint);
    let closed = false;
    return {
        port: boundPort,
        close() {
            if (closed)
                return Promise.resolve();
            closed = true;
            const { extensions, playwrightClients } = store.getState();
            for (const client of playwrightClients.values()) {
                client.ws.close(1000, 'Server stopped');
            }
            for (const ext of extensions.values()) {
                if (ext.pingInterval) {
                    clearInterval(ext.pingInterval);
                }
                ext.ws?.close(1000, 'Server stopped');
            }
            // Close shared headless browser if any headless sessions were created (fire-and-forget)
            void import('./executor.js').then(({ PlaywrightExecutor }) => {
                return PlaywrightExecutor.closeSharedHeadlessBrowser();
            });
            // Reset store state
            store.setState({
                extensions: new Map(),
                playwrightClients: new Map(),
            });
            managedCdpClients.clear();
            const disposed = managedRelay.dispose().catch((error) => {
                logger?.error('[managed-relay] dispose failed:', error);
            });
            clearInterval(cloudIdleInterval);
            cloudSessionTracking.clear();
            persistCloudSessions(); // Remove our own cloud session file on graceful shutdown
            emitter.removeAllListeners();
            const httpClosed = new Promise((resolve) => {
                let timer;
                const finish = () => {
                    if (timer)
                        clearTimeout(timer);
                    resolve();
                };
                timer = setTimeout(finish, 1500);
                timer.unref?.();
                try {
                    server.close(() => finish());
                    if (!server.listening)
                        finish();
                }
                catch {
                    finish();
                }
            });
            const allClosed = Promise.all([httpClosed, disposed]).then(() => undefined);
            const deadline = new Promise((resolve) => {
                const timer = setTimeout(resolve, 5000);
                timer.unref?.();
            });
            return Promise.race([allClosed, deadline]).then(async () => {
                await resolvedCdpLogger.flush().catch(() => { });
            });
        },
        on(event, listener) {
            emitter.on(event, listener);
        },
        off(event, listener) {
            emitter.off(event, listener);
        },
    };
}
//# sourceMappingURL=cdp-relay.js.map