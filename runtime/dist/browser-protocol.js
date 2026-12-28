export const BROWSER_PROTOCOL_VERSION = 1;
export const BROWSER_RUNTIME_PORT = 19989;
export const MANAGED_DEFAULT_TIMEOUT_MS = 30_000;
export const MANAGED_MAX_TIMEOUT_MS = 120_000;
const TAB_CANDIDATE_PREFIX = 'pcdt';
/**
 * Single source of truth for discovery identity. Every layer (extension, relay,
 * Pi) uses these instead of re-deriving the format.
 */
export function buildTabCandidateId(options) {
    return `${TAB_CANDIDATE_PREFIX}:${options.profileId}:${options.browserEpoch}:${options.chromeTabId}`;
}
export function parseTabCandidateId(candidateId) {
    if (typeof candidateId !== 'string')
        return null;
    const parts = candidateId.split(':');
    if (parts.length !== 4 || parts[0] !== TAB_CANDIDATE_PREFIX)
        return null;
    const chromeTabId = Number(parts[3]);
    if (!Number.isInteger(chromeTabId) || chromeTabId < 0)
        return null;
    return { profileId: parts[1], browserEpoch: parts[2], chromeTabId };
}
export function buildFirefoxTabCandidateId(options) {
    return `pfxdt:${options.profileId}:${options.browserEpoch}:${options.browserTabId}`;
}
export function parseBrowserTabCandidateId(candidateId) {
    const legacy = parseTabCandidateId(candidateId);
    if (legacy) {
        return { profileId: legacy.profileId, browserEpoch: legacy.browserEpoch, browserTabId: legacy.chromeTabId, backend: 'cdp' };
    }
    const parts = candidateId.split(':');
    if (parts.length !== 4 || parts[0] !== 'pfxdt' || !parts[1] || !parts[2] || !/^(0|[1-9]\d*)$/.test(parts[3]))
        return null;
    const browserTabId = Number(parts[3]);
    if (!Number.isSafeInteger(browserTabId))
        return null;
    return { profileId: parts[1], browserEpoch: parts[2], browserTabId, backend: 'webextension' };
}
//# sourceMappingURL=browser-protocol.js.map