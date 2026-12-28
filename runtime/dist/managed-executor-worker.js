import * as acorn from 'acorn';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import vm from 'node:vm';
import { getAriaSnapshot, hideAriaRefLabels, screenshotWithAccessibilityLabels, } from './aria-snapshot.js';
import { getCDPSessionForPage } from './cdp-session.js';
import { boundExtractArtifactText, extractPageContent, windowExtractedText, withExtractArtifactText } from './page-extract.js';
import { getChromium } from './playwright-import.js';
import { waitForPageLoad } from './wait-for-page-load.js';
import { ManagedPlaywrightFacade } from './managed-executor-facade.js';
import { LeasedCDPSession, ManagedExecutionLease, ManagedTimerScope } from './managed-executor-lease.js';
import { encodeManagedWorkerMessage, errorMessage, MANAGED_EXECUTOR_WORKER_PROTOCOL_VERSION, MAX_MANAGED_WORKER_MESSAGE_BYTES, parseManagedWorkerCommand, serializeBrowserJson, splitManagedWorkerLines, truncateString, } from './managed-executor-protocol.js';
const DEFAULT_PAGE_TIMEOUT_MS = 60_000;
const DEFAULT_NAVIGATION_TIMEOUT_MS = 30_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const MAX_SNAPSHOT_CHARS = 40_000;
const MAX_SNAPSHOT_BYTES = 40_000;
const MAX_SNAPSHOT_REFS_BYTES = 16_000;
const MAX_SNAPSHOT_LINES = 2_000;
const MAX_SELECTOR_TIMEOUT_MS = 5_000;
const RESPONSE_RESERVE_MS = 250;
const MAX_LOG_ENTRIES = 1_000;
const MAX_LOG_RETURN_ENTRIES = 500;
const MAX_NETWORK_ENTRIES = 500;
// Keep image payloads below the newline protocol's 8 MiB envelope budget.
const MAX_INLINE_IMAGE_BASE64 = 4 * 1024 * 1024;
const MAX_EXECUTE_CODE_LENGTH = 1_000_000;
/** Images one assets manifest lists; a page can carry thousands. */
const MAX_EXTRACT_ASSET_ENTRIES = 200;
/** Model-facing budget for a serialized assets manifest, aligned with the extract preview. */
const MAX_EXTRACT_ASSETS_BYTES = 40_000;
/** Images one `images: 'save'` request fetches bytes for. */
const MAX_SAVED_ASSETS = 20;
/** Per-image byte cap, aligned with the artifact store limits. */
const MAX_SAVED_ASSET_BYTES = 16 * 1024 * 1024;
/**
 * Base64 budget for what one response may carry back, and the same budget in
 * image bytes. The worker->relay envelope is 8 MiB and the same response also
 * carries the persisted body (`value.artifactText`, up to 2 MiB), the preview
 * text and the assets manifest, so the image payload has to stay inside what
 * is left: 4 MiB of base64 (3 MiB of image bytes) plus a 2 MiB body plus the
 * preview and listing stays under the envelope. This is the per-request image
 * budget on this backend, and it is much smaller than the Firefox channel's
 * 64 MiB, which has a frame budget of its own. Images that no longer fit are
 * reported as per-image failures instead of breaking the whole response.
 */
const MAX_SAVED_ASSET_BASE64_BYTES = 4 * 1024 * 1024;
/** The same budget in image bytes; base64 is 4/3 of the bytes it carries. */
const MAX_SAVED_ASSET_REQUEST_BYTES = (MAX_SAVED_ASSET_BASE64_BYTES / 4) * 3;
const MAX_ASSET_FETCH_TIMEOUT_MS = 10_000;
const ASSET_URL_MAX_LENGTH = 2_048;
const ASSET_ALT_MAX_LENGTH = 512;
const ASSET_SRCSET_MAX_LENGTH = 2_048;
/**
 * Page-side read is asked for one entry more than the manifest may list, so a
 * page with more images than the cap is reported as truncated instead of
 * looking complete.
 */
const MAX_COLLECTED_ASSET_ENTRIES = MAX_EXTRACT_ASSET_ENTRIES + 1;
/**
 * Image types the artifact store can name. Anything else is reported as a
 * failed asset rather than handed to a store that would reject the request.
 */
const SAVED_ASSET_MIME_TYPES = new Set([
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
    'image/gif',
    'image/svg+xml',
]);
/** Extension fallback for responses that do not declare an image content type. */
const ASSET_MIME_TYPE_EXTENSIONS = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
};
const SAFE_NODE_GLOBALS = {
    AbortController,
    AbortSignal,
    Buffer,
    TextDecoder,
    TextEncoder,
    URL,
    URLSearchParams,
    clearInterval,
    clearTimeout,
    crypto,
    fetch,
    setInterval,
    setTimeout,
    structuredClone,
};
class ManagedExecutorOperationError extends Error {
    code;
    outcome;
    constructor({ code, message, outcome = 'not-started', cause, }) {
        super(message, cause === undefined ? undefined : { cause });
        this.name = 'ManagedExecutorOperationError';
        this.code = code;
        this.outcome = outcome;
    }
}
/**
 * One runtime owns one Playwright CDP connection. It never creates a context,
 * page, or browser and never calls browser.close()/context.close(): the
 * parent process owns the control connection lifecycle and terminating this
 * worker is the disconnect operation.
 */
export class ManagedExecutorWorkerRuntime {
    browser = null;
    context = null;
    facade = null;
    browserDisconnectedListener = null;
    contextPageListener = null;
    pageStates = new Map();
    pageGenerations = new Map();
    allowedTargetIds;
    userState = {};
    sessionCwd = null;
    connectionEpoch = null;
    cdpUrl = null;
    disposed = false;
    constructor(options = {}) {
        this.allowedTargetIds = options.allowedTargetIds ?? new Set();
    }
    async execute(execution) {
        const requestId = execution.request.requestId;
        const requestDeadline = Date.now() + (execution.request.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS);
        let sideEffectsStarted = false;
        try {
            this.validateExecution(execution);
            this.setSessionCwd(execution.request.cwd);
            await this.ensureConnection({ cdpUrl: execution.cdpUrl, connectionEpoch: execution.connectionEpoch });
            const targetId = execution.tab.targetId;
            if (!targetId) {
                throw new ManagedExecutorOperationError({
                    code: 'resource-not-found',
                    message: `Tab ${execution.tab.tabId} has no CDP targetId; refusing to select a default page`,
                });
            }
            this.allowedTargetIds.add(targetId);
            const page = await this.getPage({ targetId, deadline: requestDeadline });
            const data = await this.executeOperation({
                request: execution.request,
                page,
                deadline: requestDeadline,
                markSideEffectsStarted: () => {
                    sideEffectsStarted = true;
                },
            });
            return { requestId, ok: true, data };
        }
        catch (error) {
            return this.errorResponse({ requestId, error, sideEffectsStarted });
        }
    }
    async dispose() {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        if (this.context && this.contextPageListener) {
            this.context.off('page', this.contextPageListener);
        }
        if (this.browser && this.browserDisconnectedListener) {
            this.browser.off('disconnected', this.browserDisconnectedListener);
        }
        this.pageStates.forEach((state) => {
            this.detachPageState(state);
        });
        this.pageStates.clear();
        this.facade = null;
        this.context = null;
        this.browser = null;
        this.browserDisconnectedListener = null;
        this.contextPageListener = null;
        Object.keys(this.userState).forEach((key) => {
            delete this.userState[key];
        });
    }
    validateExecution(execution) {
        const request = execution.request;
        const operation = request.operation;
        if (this.disposed) {
            throw new ManagedExecutorOperationError({
                code: 'internal-error',
                message: 'Managed executor worker has been disposed',
            });
        }
        if (!request.sessionId || request.sessionId !== execution.tab.sessionId) {
            throw new ManagedExecutorOperationError({
                code: 'ownership-mismatch',
                message: 'Request session does not own the selected tab',
            });
        }
        if (!isBrowserPageOperation(operation) || operation.tabId !== execution.tab.tabId) {
            throw new ManagedExecutorOperationError({
                code: 'invalid-request',
                message: 'Managed executor accepts only page operations for the explicitly selected tab',
            });
        }
        if (!execution.tab.targetId) {
            throw new ManagedExecutorOperationError({
                code: 'resource-not-found',
                message: `Tab ${execution.tab.tabId} has no CDP targetId; refusing to select a default page`,
            });
        }
        if (execution.tab.state !== 'ready') {
            throw new ManagedExecutorOperationError({
                code: execution.tab.state === 'released' ? 'resource-released' : 'profile-disconnected',
                message: `Tab ${execution.tab.tabId} is ${execution.tab.state}`,
            });
        }
        if (request.operation.kind === 'page.evaluate' || request.operation.kind === 'page.execute') {
            if (request.operation.code.length > MAX_EXECUTE_CODE_LENGTH) {
                throw new ManagedExecutorOperationError({
                    code: 'invalid-request',
                    message: `JavaScript code exceeds the ${MAX_EXECUTE_CODE_LENGTH}-character limit`,
                });
            }
        }
    }
    async ensureConnection({ cdpUrl, connectionEpoch, }) {
        if (this.browser && this.context && this.cdpUrl === cdpUrl && this.connectionEpoch === connectionEpoch) {
            return;
        }
        if (this.browser || this.context) {
            throw new ManagedExecutorOperationError({
                code: 'profile-disconnected',
                message: 'Managed executor connection epoch changed; the old worker must be replaced',
            });
        }
        let browser;
        try {
            const chromium = await getChromium();
            browser = await chromium.connectOverCDP(cdpUrl);
        }
        catch (error) {
            throw new ManagedExecutorOperationError({
                code: 'profile-disconnected',
                message: `Could not connect the managed executor to the profile CDP endpoint: ${errorMessage(error)}`,
                cause: error,
            });
        }
        const contexts = browser.contexts();
        const context = contexts[0];
        if (!context) {
            throw new ManagedExecutorOperationError({
                code: 'profile-disconnected',
                message: 'The profile CDP endpoint exposed no browser context',
            });
        }
        this.browser = browser;
        this.context = context;
        this.cdpUrl = cdpUrl;
        this.connectionEpoch = connectionEpoch;
        this.facade = new ManagedPlaywrightFacade({
            browser,
            context,
            allowedTargetIds: this.allowedTargetIds,
        });
        this.browserDisconnectedListener = () => {
            this.clearConnectionAfterDisconnect();
        };
        browser.on('disconnected', this.browserDisconnectedListener);
        this.contextPageListener = (page) => {
            this.registerPage(page);
        };
        context.on('page', this.contextPageListener);
        context.pages().forEach((page) => {
            this.registerPage(page);
        });
    }
    clearConnectionAfterDisconnect() {
        this.pageStates.forEach((state) => {
            this.detachPageState(state);
        });
        this.pageStates.clear();
        this.context = null;
        this.browser = null;
        this.facade = null;
        this.browserDisconnectedListener = null;
        this.contextPageListener = null;
    }
    registerPage(page) {
        const targetId = page.targetId();
        if (!targetId) {
            return null;
        }
        const existing = this.pageStates.get(targetId);
        if (existing?.page === page) {
            return existing;
        }
        if (existing) {
            this.detachPageState(existing);
        }
        const pageGeneration = (this.pageGenerations.get(targetId) ?? 0) + 1;
        this.pageGenerations.set(targetId, pageGeneration);
        const state = {
            targetId,
            page,
            pageGeneration,
            snapshotGeneration: 0,
            logs: [],
            consoleListener: (message) => {
                this.appendPageLog({
                    state,
                    message: `[console:${message.type()}] ${message.text()}`,
                });
            },
            pageErrorListener: (error) => {
                this.appendPageLog({
                    state,
                    message: `[pageerror] ${error.stack ?? error.message}`,
                });
            },
            navigationListener: (frame) => {
                if (frame === page.mainFrame()) {
                    state.latestSnapshot = undefined;
                }
            },
            closeListener: () => {
                if (this.pageStates.get(targetId) !== state) {
                    return;
                }
                this.detachPageState(state);
                this.pageStates.delete(targetId);
            },
        };
        page.on('console', state.consoleListener);
        page.on('pageerror', state.pageErrorListener);
        page.on('framenavigated', state.navigationListener);
        page.on('close', state.closeListener);
        this.pageStates.set(targetId, state);
        return state;
    }
    detachPageState(state) {
        state.page.off('console', state.consoleListener);
        state.page.off('pageerror', state.pageErrorListener);
        state.page.off('framenavigated', state.navigationListener);
        state.page.off('close', state.closeListener);
        this.stopNetworkCapture({ state });
        state.latestSnapshot = undefined;
    }
    appendPageLog({ state, message }) {
        state.logs.push(truncateString({ value: message, maxLength: 4_000 }));
        if (state.logs.length > MAX_LOG_ENTRIES) {
            state.logs.splice(0, state.logs.length - MAX_LOG_ENTRIES);
        }
    }
    setSessionCwd(rawCwd) {
        if (!rawCwd) {
            return;
        }
        if (!isAbsolutePath(rawCwd)) {
            throw new ManagedExecutorOperationError({
                code: 'invalid-request',
                message: `Request cwd must be an absolute path: ${rawCwd}`,
            });
        }
        if (this.sessionCwd && this.sessionCwd !== rawCwd) {
            throw new ManagedExecutorOperationError({
                code: 'invalid-request',
                message: 'A managed executor worker cannot change cwd within one session/profile context',
            });
        }
        if (!this.sessionCwd) {
            try {
                process.chdir(rawCwd);
            }
            catch (error) {
                throw new ManagedExecutorOperationError({
                    code: 'invalid-request',
                    message: `Could not use request cwd ${rawCwd}: ${errorMessage(error)}`,
                    cause: error,
                });
            }
            this.sessionCwd = rawCwd;
        }
    }
    // Reattaching a physical target creates its Playwright page asynchronously;
    // wait only for the requested target within the current request deadline.
    async getPage({ targetId, deadline }) {
        const context = this.context;
        if (!context) {
            throw new ManagedExecutorOperationError({
                code: 'profile-disconnected',
                message: 'Managed profile is not connected',
            });
        }
        const findPage = () => {
            const pages = context.pages().filter((page) => {
                return !page.isClosed() && page.targetId() === targetId;
            });
            if (pages.length > 1) {
                throw new ManagedExecutorOperationError({
                    code: 'internal-error',
                    message: `Multiple Playwright pages reported targetId ${targetId}`,
                });
            }
            return (pages.find((page) => {
                return page.targetId() === targetId;
            }) ?? null);
        };
        const existingPage = findPage();
        if (existingPage) {
            this.registerPage(existingPage);
            return existingPage;
        }
        const timeoutError = () => {
            return new ManagedExecutorOperationError({
                code: 'timeout',
                message: `Timed out waiting for Playwright page with targetId ${targetId}`,
            });
        };
        if (deadline <= Date.now()) {
            throw timeoutError();
        }
        return await new Promise((resolve, reject) => {
            let settled = false;
            let timeoutHandle = null;
            const cleanup = () => {
                context.off('page', onPage);
                if (timeoutHandle !== null) {
                    clearTimeout(timeoutHandle);
                    timeoutHandle = null;
                }
            };
            const resolvePage = (page) => {
                if (settled) {
                    return;
                }
                settled = true;
                cleanup();
                this.registerPage(page);
                resolve(page);
            };
            const rejectPage = (error) => {
                if (settled) {
                    return;
                }
                settled = true;
                cleanup();
                reject(error);
            };
            function onPage(page) {
                if (page.isClosed() || page.targetId() !== targetId) {
                    return;
                }
                try {
                    resolvePage(findPage() ?? page);
                }
                catch (error) {
                    rejectPage(error);
                }
            }
            context.on('page', onPage);
            if (settled) {
                return;
            }
            try {
                const recheckedPage = findPage();
                if (recheckedPage) {
                    resolvePage(recheckedPage);
                    return;
                }
            }
            catch (error) {
                rejectPage(error);
                return;
            }
            if (settled) {
                return;
            }
            const remainingMs = deadline - Date.now();
            if (remainingMs <= 0) {
                rejectPage(timeoutError());
                return;
            }
            timeoutHandle = setTimeout(() => {
                rejectPage(timeoutError());
            }, remainingMs);
        });
    }
    async executeOperation({ request, page, deadline, markSideEffectsStarted, }) {
        const operation = request.operation;
        const data = await this.dispatchOperation({ operation, page, deadline, markSideEffectsStarted });
        // page.url() is cached; only navigate/back may contribute a computed title.
        return attachObservedPageInfo({ data, tabId: operation.tabId, url: page.url(), operationKind: operation.kind });
    }
    async dispatchOperation({ operation, page, deadline, markSideEffectsStarted, }) {
        switch (operation.kind) {
            case 'page.navigate':
                return await this.navigate({ page, url: operation.url, deadline, markSideEffectsStarted });
            case 'page.back':
                return await this.goBack({ page, deadline, markSideEffectsStarted });
            case 'page.snapshot':
                return await this.snapshot({
                    page,
                    locator: operation.selector ? page.locator(operation.selector) : undefined,
                    search: operation.search,
                    full: operation.full,
                    interactiveOnly: operation.interactiveOnly,
                    deadline,
                    markSideEffectsStarted,
                });
            case 'page.click':
                return await this.click({
                    page,
                    selector: operation.selector,
                    snapshotId: operation.snapshotId,
                    deadline,
                    markSideEffectsStarted,
                });
            case 'page.fill':
                return await this.fill({
                    page,
                    selector: operation.selector,
                    snapshotId: operation.snapshotId,
                    value: operation.value,
                    deadline,
                    markSideEffectsStarted,
                });
            case 'page.evaluate':
                return await this.evaluate({ page, code: operation.code, markSideEffectsStarted });
            case 'page.screenshot':
                return await this.screenshot({
                    page,
                    path: operation.path,
                    fullPage: operation.fullPage,
                    labels: operation.labels,
                    deadline,
                    markSideEffectsStarted,
                });
            case 'page.network':
                return this.network({
                    state: this.requirePageState({ page }),
                    action: operation.action,
                    filter: operation.filter,
                });
            case 'page.logs':
                return this.logs({ state: this.requirePageState({ page }), limit: operation.limit });
            case 'page.execute':
                return await this.executeJavaScript({ page, code: operation.code, deadline, markSideEffectsStarted });
            case 'page.extract':
                return await this.extract({
                    page,
                    format: operation.format,
                    images: operation.images,
                    selector: operation.selector,
                    search: operation.search,
                    offset: operation.offset,
                    limit: operation.limit,
                    persist: operation.path !== undefined,
                    deadline,
                });
            default:
                return assertNever(operation);
        }
    }
    async navigate({ page, url, deadline, markSideEffectsStarted, }) {
        validateNavigationUrl(url);
        const timeout = this.nativeOperationTimeout({ deadline, maximumMs: DEFAULT_NAVIGATION_TIMEOUT_MS });
        markSideEffectsStarted();
        const response = await page.goto(url, {
            waitUntil: 'domcontentloaded',
            timeout,
        });
        this.invalidateSnapshot({ page });
        return {
            text: `Navigated to ${page.url()}`,
            value: {
                url: page.url(),
                title: await page.title(),
                status: response?.status() ?? null,
            },
        };
    }
    /**
     * Real browser history back — never a goto() to the previous URL, so the site
     * keeps whatever it restores from its own history entry. Sites that rebuild
     * scroll/form state from JS may still not restore it; we report the resulting
     * URL and never assert more than we know.
     */
    async goBack({ page, deadline, markSideEffectsStarted, }) {
        const timeout = this.nativeOperationTimeout({ deadline, maximumMs: DEFAULT_NAVIGATION_TIMEOUT_MS });
        markSideEffectsStarted();
        const response = await page.goBack({
            waitUntil: 'domcontentloaded',
            timeout,
        });
        this.invalidateSnapshot({ page });
        const url = page.url();
        const title = await page.title();
        // A null response only means "no main-resource response to report" — a
        // same-document/SPA/hash history entry goes back without one. Never claim
        // nothing happened; report the tab's real state instead.
        return {
            text: response === null
                ? `Back request completed; the tab is now on ${url} (no navigation response; inspect the page to confirm its state)`
                : `Went back to ${url}`,
            value: { url, title, hadNavigationResponse: response !== null },
        };
    }
    async click({ page, selector, snapshotId, deadline, markSideEffectsStarted, }) {
        const locator = this.resolveActionLocator({ page, selector, snapshotId });
        const timeout = this.nativeOperationTimeout({ deadline, maximumMs: MAX_SELECTOR_TIMEOUT_MS });
        markSideEffectsStarted();
        await locator.click({ timeout });
        this.invalidateSnapshot({ page });
        // The URL is the tab's state observed right after the click returns — not a
        // promise that any navigation the click triggered has finished. We never sleep
        // or auto-goto; take a fresh snapshot to confirm the resulting page.
        return {
            text: 'Clicked the selected element; url below is the immediate post-click observation, not a settled navigation',
            value: { url: page.url() },
        };
    }
    async fill({ page, selector, snapshotId, value, deadline, markSideEffectsStarted, }) {
        const locator = this.resolveActionLocator({ page, selector, snapshotId });
        // Chrome debugger keyboard input follows the OS-focused surface. A real
        // click immediately before fill keeps extension-backed tabs focused.
        const clickTimeout = this.nativeOperationTimeout({ deadline, maximumMs: MAX_SELECTOR_TIMEOUT_MS });
        markSideEffectsStarted();
        await locator.click({ timeout: clickTimeout });
        const fillTimeout = this.nativeOperationTimeout({ deadline, maximumMs: MAX_SELECTOR_TIMEOUT_MS });
        await locator.fill(value, { timeout: fillTimeout });
        this.invalidateSnapshot({ page });
        return {
            text: 'Filled the selected element',
            value: { url: page.url() },
        };
    }
    resolveActionLocator({ page, selector, snapshotId, }) {
        const ref = normalizeSnapshotRef(selector);
        if (!ref) {
            return page.locator(selector);
        }
        if (!snapshotId) {
            throw new ManagedExecutorOperationError({
                code: 'stale-snapshot',
                message: `Selector ${selector} is a snapshot ref and requires the snapshotId returned by page.snapshot`,
            });
        }
        const state = this.requirePageState({ page });
        const snapshot = state.latestSnapshot;
        // A snapshot is invalidated after any navigation, click, fill, evaluate, or
        // execute on this page, because those may mutate the DOM in ways we cannot
        // introspect (JS side effects are opaque). We keep this conservative rather
        // than guessing a ref still points at the same element.
        if (!snapshot) {
            throw new ManagedExecutorOperationError({
                code: 'stale-snapshot',
                message: `Selector ${selector} needs a snapshot ref, but no snapshot is current for target ${state.targetId} (a prior navigate/click/fill/evaluate/execute invalidated it); take a fresh page.snapshot and reuse its refs`,
            });
        }
        if (snapshot.id !== snapshotId || snapshot.pageGeneration !== state.pageGeneration) {
            throw new ManagedExecutorOperationError({
                code: 'stale-snapshot',
                message: `Snapshot ${snapshotId} is stale for target ${state.targetId}: the page changed or a later action replaced it (current snapshot ${snapshot.id}). Take a fresh page.snapshot and use the refs it returns`,
            });
        }
        const locator = snapshot.refs.get(ref);
        if (!locator) {
            throw new ManagedExecutorOperationError({
                code: 'stale-snapshot',
                message: `Snapshot ref ${ref} is not present in snapshot ${snapshotId}; it may have been filtered out by search/offset/limit. Take a full page.snapshot (or widen the window) and reuse a ref it lists`,
            });
        }
        // Deliberately do not call first()/nth() here. Playwright strictness must
        // report a changed or ambiguous DOM rather than clicking an arbitrary match.
        return page.locator(locator);
    }
    async evaluate({ page, code, markSideEffectsStarted, }) {
        markSideEffectsStarted();
        const value = await page.evaluate((source) => {
            return eval(source);
        }, wrapCodeForEvaluation(code));
        this.invalidateSnapshot({ page });
        return { value: serializeBrowserJson(value) };
    }
    async screenshot({ page, path: requestedPath, fullPage = false, labels = false, deadline, markSideEffectsStarted, }) {
        const outputPath = requestedPath ? resolveArtifactPath({ requestedPath, cwd: this.sessionCwd }) : undefined;
        const images = [];
        const artifacts = [];
        let text = 'Screenshot captured';
        if (labels) {
            const snapshot = await this.snapshot({
                page,
                full: false,
                interactiveOnly: true,
                deadline,
                markSideEffectsStarted,
            });
            const collector = [];
            try {
                await screenshotWithAccessibilityLabels({ page, collector });
            }
            finally {
                try {
                    await hideAriaRefLabels({ page });
                }
                catch (error) {
                    console.error('[managed-executor] failed to remove screenshot labels:', errorMessage(error));
                }
            }
            const labeled = collector[0];
            if (labeled) {
                appendImage({ images, base64: labeled.base64, mimeType: labeled.mimeType });
                artifacts.push({ path: labeled.path, mimeType: labeled.mimeType });
            }
            if (outputPath) {
                markSideEffectsStarted();
                await page.screenshot({ path: outputPath, fullPage, scale: 'css', type: 'png' });
                artifacts.push({ path: outputPath, mimeType: 'image/png' });
            }
            text = `Screenshot captured with accessibility labels; snapshotId ${String(snapshot.snapshotId)}`;
        }
        else {
            markSideEffectsStarted();
            const buffer = await page.screenshot({
                ...(outputPath ? { path: outputPath } : {}),
                fullPage,
                scale: 'css',
                type: 'png',
            });
            appendImage({ images, base64: buffer.toString('base64'), mimeType: 'image/png' });
            if (outputPath) {
                artifacts.push({ path: outputPath, mimeType: 'image/png' });
            }
        }
        return {
            text,
            images,
            artifacts,
        };
    }
    /**
     * page.extract reads content, never page structure: the browser side only
     * produces high-fidelity HTML and the Node-side pipeline turns it into
     * Markdown or plain text, so both backends share one extraction.
     *
     * `format: 'html'` skips the pipeline but not the window budget — a raw
     * document can be far larger than any model-facing payload. When the caller
     * persists the result (`path`), the whole extraction travels in
     * `value.artifactText` for the relay to write, and is stripped there before
     * the response reaches the model.
     *
     * Images are a separate channel: the DOM manifest travels in `value.assets`,
     * fetched bytes travel in `value.savedAssets` for the relay to persist, and
     * nothing here ever feeds `data.images` (the model-inline channel).
     */
    async extract({ page, format, images = 'none', selector, search, offset, limit, persist, deadline, }) {
        if (format === 'assets-manifest') {
            return await this.extractAssetsManifest({ page, images, search, offset, limit, persist, deadline });
        }
        const html = selector
            ? await page.locator(selector).evaluate((element) => {
                return element.outerHTML;
            }, { timeout: this.nativeOperationTimeout({ deadline, maximumMs: MAX_SELECTOR_TIMEOUT_MS }) })
            : await page.content();
        const totalBytes = Buffer.byteLength(html, 'utf8');
        if (format === 'html') {
            const preview = windowExtractedText({ text: html, search, offset, limit });
            const pageTitle = await page.title();
            const value = {
                format,
                truncated: preview.truncated,
                totalBytes,
                ...(pageTitle ? { title: pageTitle } : {}),
            };
            return {
                text: preview.text,
                value: withExtractArtifactText({
                    value: await this.withExtractImages({ page, images, value, deadline }),
                    persisted: persist ? boundExtractArtifactText({ text: html }) : undefined,
                }),
            };
        }
        const extracted = await extractPageContent({
            html,
            url: page.url(),
            format,
            ...(persist ? { full: true } : { search, offset, limit }),
        });
        // A persisted extraction is complete; the model still gets the window it
        // asked for, and never the whole document inline.
        const preview = persist ? windowExtractedText({ text: extracted.text, search, offset, limit }) : extracted;
        const value = {
            format,
            truncated: preview.truncated,
            totalBytes: extracted.totalBytes,
            ...(extracted.title ? { title: extracted.title } : {}),
            ...(extracted.metadata ? { metadata: { ...extracted.metadata } } : {}),
        };
        return {
            text: preview.text,
            value: withExtractArtifactText({
                value: await this.withExtractImages({ page, images, value, deadline }),
                persisted: persist ? boundExtractArtifactText({ text: extracted.text }) : undefined,
            }),
        };
    }
    /**
     * The manifest format: a DOM-only image inventory that fetches no bytes. The
     * preview listing goes through the same window budget as every other format,
     * and the JSON manifest is bounded separately, so a gallery page cannot hand
     * the model a payload larger than any other extraction.
     */
    async extractAssetsManifest({ page, images, search, offset, limit, persist, deadline, }) {
        const assets = await this.collectExtractAssets({ page });
        const manifest = boundAssetManifest({ assets });
        const listing = formatAssetManifestText({ assets: manifest.assets, truncated: manifest.truncated });
        const preview = windowExtractedText({ text: listing, search, offset, limit });
        const pageTitle = await page.title();
        const value = {
            format: 'assets-manifest',
            truncated: preview.truncated,
            totalBytes: Buffer.byteLength(listing, 'utf8'),
            assetCount: manifest.assets.length,
            assets: manifest.assets,
            ...(manifest.truncated ? { assetsTruncated: true } : {}),
            ...(pageTitle ? { title: pageTitle } : {}),
        };
        return {
            text: preview.text,
            value: withExtractArtifactText({
                // The manifest is inherent to this format, so only the byte channel of
                // `images: 'save'` is added on top of it.
                value: await this.withExtractImages({ page, images, value, deadline, assets }),
                persisted: persist ? boundExtractArtifactText({ text: listing }) : undefined,
            }),
        };
    }
    /**
     * Attach the image channel the caller asked for. `none` leaves the payload
     * alone; `urls` adds the DOM manifest; `save` adds the same manifest plus the
     * fetched bytes, always in `value.savedAssets` so the relay — not the model —
     * owns them. Both image modes report the same inventory, so a caller can see
     * what was there next to what was saved.
     */
    async withExtractImages({ page, images, value, deadline, assets, }) {
        if (images === 'none') {
            return value;
        }
        const collected = assets ?? (await this.collectExtractAssets({ page }));
        const manifest = boundAssetManifest({ assets: collected });
        const counted = {
            ...value,
            assetCount: manifest.assets.length,
            assets: manifest.assets,
            ...(manifest.truncated ? { assetsTruncated: true } : {}),
        };
        if (images === 'urls') {
            return counted;
        }
        return await this.withSavedAssets({ page, assets: manifest.assets, value: counted, deadline });
    }
    /**
     * Fetch bytes for the first images of the manifest. Every image is
     * independent: a refused, oversized or unsupported one lands in
     * `failedAssets` and never fails the request, and the bounded `savedAssets`
     * payload keeps a single response inside the worker envelope. Images the
     * 20-image bound left untried are counted in `assetsNotFetched`, the way the
     * Firefox backend reports them.
     */
    async withSavedAssets({ page, assets, value, deadline, }) {
        const savedAssets = [];
        const failedAssets = [];
        const attempted = assets.slice(0, MAX_SAVED_ASSETS);
        let savedBytes = 0;
        for (const asset of attempted) {
            const src = asset.currentSrc || asset.src;
            const failure = (reason) => {
                failedAssets.push({ src, reason });
            };
            try {
                if (savedBytes >= MAX_SAVED_ASSET_REQUEST_BYTES) {
                    failure(`saving stopped: the ${MAX_SAVED_ASSET_REQUEST_BYTES} byte per-request saved-image budget is already used up`);
                    continue;
                }
                const fetched = await this.fetchAssetBytes({ page, url: src, deadline });
                const bytes = Buffer.byteLength(fetched.base64, 'base64');
                if (bytes > MAX_SAVED_ASSET_BYTES) {
                    failure(`image of ${bytes} bytes exceeds the ${MAX_SAVED_ASSET_BYTES} byte per-image limit`);
                    continue;
                }
                if (!SAVED_ASSET_MIME_TYPES.has(fetched.mimeType)) {
                    failure(`unsupported image type ${fetched.mimeType}`);
                    continue;
                }
                if (savedBytes + bytes > MAX_SAVED_ASSET_REQUEST_BYTES) {
                    failure(`image of ${bytes} bytes would exceed the ${MAX_SAVED_ASSET_REQUEST_BYTES} byte per-request saved-image budget`);
                    continue;
                }
                savedAssets.push({
                    base64: fetched.base64,
                    mimeType: fetched.mimeType,
                    src,
                    ...sourceUrls({ asset }),
                    ...(asset.alt ? { alt: asset.alt } : {}),
                });
                savedBytes += bytes;
            }
            catch (error) {
                failure(errorMessage(error));
            }
        }
        const notFetched = assets.length - attempted.length;
        return {
            ...value,
            savedAssets,
            ...(failedAssets.length > 0 ? { failedAssets } : {}),
            ...(notFetched > 0 ? { assetsNotFetched: notFetched } : {}),
        };
    }
    /**
     * Fetch one image. The page goes first so the request carries the page's
     * cookies and origin, which is what same-origin and CORS-enabled images need;
     * a page-side refusal — cross-origin without CORS headers, or the page's own
     * CSP — falls back to a Node-side fetch, which sends no cookies but reaches
     * public CDNs. The fallback never touches a loopback, private or link-local
     * address: without that bound a page could name any URL in its markup and
     * have the runtime probe the machine and its network for it.
     */
    async fetchAssetBytes({ page, url, deadline, }) {
        const timeoutMs = this.nativeOperationTimeout({ deadline, maximumMs: MAX_ASSET_FETCH_TIMEOUT_MS });
        if (timeoutMs <= 0) {
            throw new Error('the request deadline is exhausted');
        }
        let pageFailure = '';
        try {
            const fetched = await page.evaluate(fetchAssetInPage, { url, timeoutMs, maxBytes: MAX_SAVED_ASSET_BYTES });
            return { base64: fetched.base64, mimeType: resolveAssetMimeType({ declared: fetched.mimeType, url }) };
        }
        catch (error) {
            pageFailure = errorMessage(error);
        }
        if (isPrivateAssetFetchHost({ url })) {
            throw new Error(`page fetch failed (${pageFailure}); the runtime will not fetch a loopback, private or link-local address on the page's behalf`);
        }
        try {
            const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const declaredBytes = Number(response.headers.get('content-length') ?? '');
            if (Number.isFinite(declaredBytes) && declaredBytes > MAX_SAVED_ASSET_BYTES) {
                throw new Error(`image of ${declaredBytes} bytes exceeds the ${MAX_SAVED_ASSET_BYTES} byte per-image limit`);
            }
            const buffer = Buffer.from(await response.arrayBuffer());
            return {
                base64: buffer.toString('base64'),
                mimeType: resolveAssetMimeType({ declared: response.headers.get('content-type'), url }),
            };
        }
        catch (error) {
            throw new Error(`page fetch failed (${pageFailure}); node fetch failed (${errorMessage(error)})`);
        }
    }
    async collectExtractAssets({ page }) {
        return await page.evaluate(collectPageAssets, {
            maxEntries: MAX_COLLECTED_ASSET_ENTRIES,
            urlMaxLength: ASSET_URL_MAX_LENGTH,
            altMaxLength: ASSET_ALT_MAX_LENGTH,
            srcsetMaxLength: ASSET_SRCSET_MAX_LENGTH,
        });
    }
    network({ state, action, filter, }) {
        if (action === 'start') {
            this.stopNetworkCapture({ state });
            const capture = {
                page: state.page,
                filter,
                entries: [],
                listener: (response) => {
                    try {
                        const url = response.url();
                        if (capture.filter && !url.includes(capture.filter)) {
                            return;
                        }
                        capture.entries.push({
                            url,
                            method: response.request().method(),
                            resourceType: response.request().resourceType(),
                            status: response.status(),
                        });
                        if (capture.entries.length > MAX_NETWORK_ENTRIES) {
                            capture.entries.splice(0, capture.entries.length - MAX_NETWORK_ENTRIES);
                        }
                    }
                    catch (error) {
                        console.error('[managed-executor] network listener failed:', errorMessage(error));
                    }
                },
            };
            state.network = capture;
            state.page.on('response', capture.listener);
            return {
                text: 'Network capture started',
                value: { active: true, filter: filter ?? null, entries: [] },
            };
        }
        if (action === 'list') {
            const entries = state.network?.entries ?? [];
            return {
                value: filterEntries({ entries, filter }),
            };
        }
        const entries = state.network?.entries ?? [];
        this.stopNetworkCapture({ state });
        return {
            text: 'Network capture stopped',
            value: { active: false, entries: filterEntries({ entries, filter }) },
        };
    }
    stopNetworkCapture({ state }) {
        if (!state.network) {
            return;
        }
        state.network.page.off('response', state.network.listener);
        state.network = undefined;
    }
    logs({ state, limit }) {
        const requestedLimit = limit ?? MAX_LOG_RETURN_ENTRIES;
        if (!Number.isInteger(requestedLimit) || requestedLimit < 0) {
            throw new ManagedExecutorOperationError({
                code: 'invalid-request',
                message: 'page.logs limit must be a non-negative integer',
            });
        }
        const boundedLimit = Math.min(requestedLimit, MAX_LOG_RETURN_ENTRIES);
        return { logs: boundedLimit === 0 ? [] : state.logs.slice(-boundedLimit) };
    }
    async executeJavaScript({ page, code, deadline, markSideEffectsStarted, }) {
        const context = this.context;
        const browser = this.browser;
        if (!context || !browser || !this.facade) {
            throw new ManagedExecutorOperationError({
                code: 'profile-disconnected',
                message: 'Managed profile is not connected',
            });
        }
        const lease = new ManagedExecutionLease();
        const timerScope = new ManagedTimerScope(lease);
        const facade = new ManagedPlaywrightFacade({
            browser,
            context,
            allowedTargetIds: this.allowedTargetIds,
            lease,
        });
        const pageFacade = facade.wrapPage(page);
        const contextFacade = facade.wrapContext(context);
        const operationLogs = [];
        const leasedCdpSessions = [];
        const customConsole = {
            log: (...args) => {
                operationLogs.push(formatConsoleLine({ method: 'log', args }));
            },
            info: (...args) => {
                operationLogs.push(formatConsoleLine({ method: 'info', args }));
            },
            warn: (...args) => {
                operationLogs.push(formatConsoleLine({ method: 'warn', args }));
            },
            error: (...args) => {
                operationLogs.push(formatConsoleLine({ method: 'error', args }));
            },
            debug: (...args) => {
                operationLogs.push(formatConsoleLine({ method: 'debug', args }));
            },
        };
        this.userState.page = pageFacade;
        this.userState.context = contextFacade;
        const snapshot = async (options = {}) => {
            lease.assertActive();
            const targetPage = options.page ? facade.unwrapPage(options.page) : page;
            this.assertAllowedPage({ page: targetPage });
            const targetLocator = options.locator ? facade.unwrapLocator(options.locator) : undefined;
            const result = await this.snapshot({
                page: targetPage,
                locator: targetLocator,
                search: options.search,
                full: options.full,
                interactiveOnly: options.interactiveOnly,
                offset: options.offset,
                limit: options.limit,
                deadline,
                markSideEffectsStarted,
            });
            return result.text ?? '';
        };
        const refToLocator = ({ ref, page: targetPage }) => {
            lease.assertActive();
            const rawPage = targetPage ? facade.unwrapPage(targetPage) : page;
            this.assertAllowedPage({ page: rawPage });
            return this.requirePageState({ page: rawPage }).latestSnapshot?.refs.get(ref) ?? null;
        };
        const getLatestLogs = ({ page: targetPage, count } = {}) => {
            const rawPage = targetPage ? facade.unwrapPage(targetPage) : page;
            const pageState = this.requirePageState({ page: rawPage });
            const requestedCount = count ?? MAX_LOG_RETURN_ENTRIES;
            const boundedCount = Math.min(Math.max(requestedCount, 0), MAX_LOG_RETURN_ENTRIES);
            return boundedCount === 0 ? [] : pageState.logs.slice(-boundedCount);
        };
        const getCDPSession = async ({ page: targetPage }) => {
            lease.assertActive();
            const rawPage = facade.unwrapPage(targetPage);
            this.assertAllowedPage({ page: rawPage });
            const session = await getCDPSessionForPage({ page: rawPage });
            const leasedSession = new LeasedCDPSession({ session, lease });
            leasedCdpSessions.push(leasedSession);
            return leasedSession;
        };
        const screenshotHelper = async ({ page: targetPage } = {}) => {
            lease.assertActive();
            const rawPage = targetPage ? facade.unwrapPage(targetPage) : page;
            this.assertAllowedPage({ page: rawPage });
            const collector = [];
            await screenshotWithAccessibilityLabels({ page: rawPage, collector });
        };
        const vmContextObject = {
            ...SAFE_NODE_GLOBALS,
            clearInterval: (timer) => {
                timerScope.clearInterval(timer);
            },
            clearTimeout: (timer) => {
                timerScope.clearTimeout(timer);
            },
            console: customConsole,
            context: contextFacade,
            getCDPSession,
            getLatestLogs,
            page: pageFacade,
            refToLocator,
            screenshotWithAccessibilityLabels: screenshotHelper,
            setInterval: (handler, delay) => {
                return timerScope.setInterval(handler, delay);
            },
            setTimeout: (handler, delay) => {
                return timerScope.setTimeout(handler, delay);
            },
            snapshot,
            state: this.userState,
            waitForPageLoad,
            process: this.createProcessFacade(),
        };
        const vmContext = vm.createContext(vmContextObject);
        try {
            const script = new vm.Script(wrapCodeForExecution(code), {
                filename: path.join(this.sessionCwd ?? process.cwd(), '.managed-executor-eval.js'),
            });
            markSideEffectsStarted();
            const result = await script.runInContext(vmContext, {
                timeout: DEFAULT_PAGE_TIMEOUT_MS,
                displayErrors: true,
            });
            this.invalidateSnapshot({ page });
            return {
                value: serializeBrowserJson(result),
                ...(operationLogs.length > 0 ? { logs: operationLogs.slice(-MAX_LOG_RETURN_ENTRIES) } : {}),
            };
        }
        catch (error) {
            throw new ManagedExecutorOperationError({
                code: 'execution-failed',
                message: `page.execute failed: ${errorMessage(error)}`,
                cause: error,
            });
        }
        finally {
            lease.release();
            timerScope.dispose();
            leasedCdpSessions.forEach((session) => {
                session.dispose();
            });
            facade.dispose();
        }
    }
    createProcessFacade() {
        const worker = this;
        return new Proxy(process, {
            get(target, property, receiver) {
                if (property === 'exit' || property === 'abort' || property === 'chdir' || property === 'getBuiltinModule') {
                    return () => {
                        throw new Error(`process.${String(property)} is not available in a managed executor`);
                    };
                }
                if (property === 'cwd') {
                    return () => worker.sessionCwd ?? target.cwd();
                }
                return Reflect.get(target, property, receiver);
            },
        });
    }
    assertAllowedPage({ page }) {
        const targetId = page.targetId();
        if (!targetId || !this.allowedTargetIds.has(targetId)) {
            throw new ManagedExecutorOperationError({
                code: 'ownership-mismatch',
                message: 'The raw execution context can only access pages authorized by the managed relay',
            });
        }
    }
    requirePageState({ page }) {
        const targetId = page.targetId();
        if (!targetId) {
            throw new ManagedExecutorOperationError({
                code: 'resource-not-found',
                message: 'Selected page has no targetId',
            });
        }
        const state = this.pageStates.get(targetId) ?? this.registerPage(page);
        if (!state) {
            throw new ManagedExecutorOperationError({
                code: 'resource-not-found',
                message: `No page state exists for target ${targetId}`,
            });
        }
        return state;
    }
    invalidateSnapshot({ page }) {
        this.requirePageState({ page }).latestSnapshot = undefined;
    }
    async snapshot({ page, locator, search, full, interactiveOnly, offset = 0, limit, deadline, markSideEffectsStarted, }) {
        const pageState = this.requirePageState({ page });
        markSideEffectsStarted?.();
        // The default snapshot is the full readable tree (labels, contexts, text).
        // `interactiveOnly` narrows it to interactive elements; `full: true` forces the
        // complete readable tree regardless. Both outputs stay subject to the same
        // search/offset/limit windowing and MAX_SNAPSHOT_LINES/CHARS caps below.
        const useInteractiveOnly = full ? false : (interactiveOnly ?? false);
        const scopeTimeoutMs = deadline
            ? this.nativeOperationTimeout({ deadline, maximumMs: MAX_SELECTOR_TIMEOUT_MS })
            : MAX_SELECTOR_TIMEOUT_MS;
        const result = await getAriaSnapshot({
            page,
            locator,
            interactiveOnly: useInteractiveOnly,
            scopeTimeoutMs,
        });
        const selectorByShortRef = new Map(result.refs.flatMap((entry) => {
            const selector = result.getSelectorForRef(entry.ref);
            return selector ? [[entry.shortRef, selector]] : [];
        }));
        // Restrict the returned refs to the same search/offset/limit window applied to
        // the text. No match means empty refs; shortRef identities are preserved.
        const { text, visibleRefs } = formatSnapshotText({
            snapshotLines: result.snapshotLines,
            refs: result.refs,
            search,
            offset,
            limit,
        });
        const snapshotRefs = result.refs.flatMap((entry) => {
            if (!visibleRefs.has(entry.shortRef)) {
                return [];
            }
            const selector = selectorByShortRef.get(entry.shortRef);
            if (!selector) {
                return [];
            }
            return [{ ref: entry.shortRef, role: entry.role, name: entry.name, selector }];
        });
        const refs = new Map(snapshotRefs.map((entry) => [entry.ref, entry.selector]));
        pageState.snapshotGeneration += 1;
        const snapshotId = [
            'managed',
            pageState.targetId,
            pageState.pageGeneration,
            pageState.snapshotGeneration,
            crypto.randomUUID(),
        ].join(':');
        pageState.latestSnapshot = {
            id: snapshotId,
            pageGeneration: pageState.pageGeneration,
            refs,
        };
        return {
            text,
            snapshotId,
            value: {
                refs: snapshotRefs.map((entry) => {
                    return { ref: entry.ref, role: entry.role, name: entry.name };
                }),
            },
        };
    }
    nativeOperationTimeout({ deadline, maximumMs }) {
        const timeout = calculateNativeOperationTimeout({ deadline, now: Date.now(), maximumMs });
        if (timeout > 0) {
            return timeout;
        }
        throw new ManagedExecutorOperationError({
            code: 'timeout',
            message: 'Request deadline left no time to start the browser operation',
        });
    }
    errorResponse({ requestId, error, sideEffectsStarted, }) {
        const requestedOutcome = error instanceof ManagedExecutorOperationError ? error.outcome : 'not-started';
        if (error instanceof ManagedExecutorOperationError) {
            return {
                requestId,
                ok: false,
                error: {
                    code: error.code,
                    message: error.message,
                    outcome: resolveManagedOperationOutcome({ sideEffectsStarted, outcome: requestedOutcome }),
                },
            };
        }
        return {
            requestId,
            ok: false,
            error: {
                code: 'execution-failed',
                message: errorMessage(error),
                outcome: resolveManagedOperationOutcome({ sideEffectsStarted, outcome: requestedOutcome }),
            },
        };
    }
}
export function calculateNativeOperationTimeout({ deadline, now, maximumMs, }) {
    return Math.max(0, Math.min(maximumMs, Math.floor(deadline - now - RESPONSE_RESERVE_MS)));
}
export function attachObservedPageInfo({ data, tabId, url, operationKind, }) {
    if (data.pageInfo) {
        return data;
    }
    const canSupplyTitle = operationKind === 'page.navigate' || operationKind === 'page.back';
    const observedTitle = canSupplyTitle &&
        data.value &&
        typeof data.value === 'object' &&
        !Array.isArray(data.value) &&
        typeof data.value.title === 'string'
        ? data.value.title
        : undefined;
    return {
        ...data,
        pageInfo: {
            tabId,
            url,
            ...(observedTitle !== undefined ? { title: observedTitle } : {}),
        },
    };
}
export function resolveManagedOperationOutcome({ sideEffectsStarted, outcome, }) {
    return sideEffectsStarted ? 'unknown' : outcome;
}
export function formatSnapshotText({ snapshotLines, refs, search, offset, limit, maxChars = MAX_SNAPSHOT_CHARS, maxBytes = MAX_SNAPSHOT_BYTES, maxRefsBytes = MAX_SNAPSHOT_REFS_BYTES, maxLines = MAX_SNAPSHOT_LINES, }) {
    const searchedLines = search ? selectSearchLines({ lines: snapshotLines, search }) : snapshotLines;
    const boundedOffset = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    const boundedLimit = limit === undefined ? maxLines : Math.max(0, Math.floor(limit));
    const window = searchedLines.slice(boundedOffset, boundedOffset + Math.min(boundedLimit, maxLines));
    const refByShortRef = new Map(refs.map((entry) => [entry.shortRef, entry]));
    const outputLines = [];
    const outputRefs = [];
    const visibleRefs = new Set();
    const marker = '[truncated; use search or offset/limit in execute snapshot helper]';
    const textBudgetChars = Math.max(0, maxChars - marker.length - 1);
    const textBudgetBytes = Math.max(0, maxBytes - Buffer.byteLength(marker, 'utf8') - 1);
    let textChars = 0;
    let textBytes = 0;
    let budgetTruncated = false;
    for (const line of window) {
        const separator = outputLines.length === 0 ? '' : '\n';
        const lineChars = separator.length + line.text.length;
        const lineBytes = Buffer.byteLength(`${separator}${line.text}`, 'utf8');
        const ref = line.shortRef ? refByShortRef.get(line.shortRef) : undefined;
        const nextRefs = ref && !visibleRefs.has(ref.shortRef) ? [...outputRefs, ref] : outputRefs;
        const refsFit = Buffer.byteLength(JSON.stringify({ refs: nextRefs }), 'utf8') <= maxRefsBytes;
        if (textChars + lineChars > textBudgetChars || textBytes + lineBytes > textBudgetBytes || !refsFit) {
            budgetTruncated = true;
            if (!line.shortRef && textChars < textBudgetChars && textBytes < textBudgetBytes) {
                const prefix = sliceUnicodeText({
                    value: `${separator}${line.text}`,
                    maxChars: textBudgetChars - textChars,
                    maxBytes: textBudgetBytes - textBytes,
                });
                if (prefix) {
                    outputLines.push(prefix.slice(separator.length));
                }
            }
            break;
        }
        outputLines.push(line.text);
        textChars += lineChars;
        textBytes += lineBytes;
        if (ref && !visibleRefs.has(ref.shortRef)) {
            outputRefs.push(ref);
            visibleRefs.add(ref.shortRef);
        }
    }
    let text = outputLines.join('\n');
    if (budgetTruncated || window.length < searchedLines.length - boundedOffset) {
        text += `${text ? '\n' : ''}${marker}`;
    }
    return { text, visibleRefs };
}
function sliceUnicodeText({ value, maxChars, maxBytes, }) {
    let result = '';
    let chars = 0;
    let bytes = 0;
    for (const character of value) {
        const characterChars = character.length;
        const characterBytes = Buffer.byteLength(character, 'utf8');
        if (chars + characterChars > maxChars || bytes + characterBytes > maxBytes) {
            break;
        }
        result += character;
        chars += characterChars;
        bytes += characterBytes;
    }
    return result;
}
// A synthetic "No matches found" line carries no ref, so refs collapse to empty
// when the search matches nothing.
const NO_SEARCH_MATCHES_LINE = { text: 'No matches found' };
function selectSearchLines({ lines, search }) {
    const matches = lines
        .map((line, index) => ({ line, index }))
        .filter((entry) => entry.line.text.includes(search))
        .slice(0, 10);
    if (matches.length === 0) {
        return [NO_SEARCH_MATCHES_LINE];
    }
    const included = new Set();
    matches.forEach(({ index }) => {
        const start = Math.max(0, index - 5);
        const end = Math.min(lines.length - 1, index + 5);
        for (let current = start; current <= end; current += 1) {
            included.add(current);
        }
    });
    const indices = [...included].sort((left, right) => left - right);
    return indices.reduce((result, index, position) => {
        if (position > 0 && indices[position - 1] !== index - 1) {
            result.push({ text: '---' });
        }
        result.push(lines[index]);
        return result;
    }, []);
}
function normalizeSnapshotRef(selector) {
    const normalized = selector.trim();
    if (normalized.startsWith('aria-ref=')) {
        return normalized.slice('aria-ref='.length);
    }
    if (normalized.startsWith('@')) {
        return normalized.slice(1);
    }
    return null;
}
function filterEntries({ entries, filter }) {
    if (!filter) {
        return entries.slice(-MAX_NETWORK_ENTRIES);
    }
    return entries.filter((entry) => {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
            return false;
        }
        return typeof entry.url === 'string' && entry.url.includes(filter);
    });
}
function formatConsoleLine({ method, args }) {
    const values = args.map((arg) => {
        const serialized = serializeBrowserJson(arg);
        return typeof serialized === 'string' ? serialized : JSON.stringify(serialized);
    });
    return truncateString({ value: `[${method}] ${values.join(' ')}`, maxLength: 4_000 });
}
function appendImage({ images, base64, mimeType, }) {
    if (base64.length <= MAX_INLINE_IMAGE_BASE64) {
        images.push({ data: base64, mimeType });
    }
}
/**
 * Runs in the page: enumerate `<img>` elements for the assets manifest.
 * `data:` sources have no fetchable bytes and an image without a resolved URL
 * (lazy placeholders before their script runs) has nothing to report, so both
 * are skipped. The function is self-contained because it is serialized into the
 * page and cannot reach any module here.
 */
function collectPageAssets(input) {
    const { document: pageDocument } = globalThis;
    const assets = [];
    for (const image of Array.from(pageDocument.images)) {
        const currentSrc = (image.currentSrc || '').trim();
        const src = (image.src || '').trim();
        const resolved = currentSrc || src;
        if (!resolved || resolved.startsWith('data:')) {
            continue;
        }
        const alt = (image.getAttribute('alt') || '').trim();
        const srcset = (image.getAttribute('srcset') || '').trim();
        assets.push({
            src: src.length > input.urlMaxLength ? src.slice(0, input.urlMaxLength) : src,
            currentSrc: currentSrc.length > input.urlMaxLength ? currentSrc.slice(0, input.urlMaxLength) : currentSrc,
            srcset: srcset.length > input.srcsetMaxLength ? srcset.slice(0, input.srcsetMaxLength) : srcset,
            alt: alt.length > input.altMaxLength ? alt.slice(0, input.altMaxLength) : alt,
            naturalWidth: Number.isFinite(image.naturalWidth) ? image.naturalWidth : 0,
            naturalHeight: Number.isFinite(image.naturalHeight) ? image.naturalHeight : 0,
        });
        if (assets.length >= input.maxEntries) {
            break;
        }
    }
    return assets;
}
/**
 * Runs in the page: fetch one image with the page's cookies, bounded by a
 * page-side timeout so a stalled response cannot hold the whole request. A
 * declared size over the per-image limit is refused before the body is read,
 * because decoding a huge image into a string and then into base64 multiplies
 * it several times over.
 */
async function fetchAssetInPage(input) {
    const { fetch: pageFetch, btoa: pageBtoa } = globalThis;
    const request = (async () => {
        const response = await pageFetch(input.url, { credentials: 'include' });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        const declaredBytes = Number(response.headers.get('content-length') || '');
        if (Number.isFinite(declaredBytes) && declaredBytes > input.maxBytes) {
            throw new Error(`image of ${declaredBytes} bytes exceeds the ${input.maxBytes} byte per-image limit`);
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = '';
        // Chunked so a multi-megabyte image never lands in one argument list.
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        return { base64: pageBtoa(binary), mimeType: response.headers.get('content-type') || '' };
    })();
    let timer;
    const timeout = new Promise((_resolve, reject) => {
        timer = setTimeout(() => {
            reject(new Error(`page fetch timed out after ${input.timeoutMs} ms`));
        }, input.timeoutMs);
    });
    try {
        return await Promise.race([request, timeout]);
    }
    finally {
        clearTimeout(timer);
    }
}
function resolveAssetMimeType({ declared, url }) {
    const normalized = (declared ?? '').split(';')[0].trim().toLowerCase();
    if (SAVED_ASSET_MIME_TYPES.has(normalized)) {
        return normalized;
    }
    // A CDN that serves `application/octet-stream` still names the file in its
    // URL, and the store needs a type it can name a file with.
    const pathname = url.split(/[?#]/)[0];
    const lastSegment = pathname.slice(pathname.lastIndexOf('/') + 1);
    const dot = lastSegment.lastIndexOf('.');
    const extension = dot === -1 ? '' : lastSegment.slice(dot + 1).toLowerCase();
    return ASSET_MIME_TYPE_EXTENSIONS[extension] ?? normalized;
}
/**
 * Every URL the page names this image by: the `src` attribute and the srcset
 * candidate whose bytes were fetched. Only attached when they differ, because
 * the fetch URL always travels as `src`.
 */
function sourceUrls({ asset }) {
    const urls = Array.from(new Set([asset.src, asset.currentSrc])).filter((url) => {
        return url.length > 0;
    });
    return urls.length > 1 ? { sourceUrls: urls } : {};
}
/** Address ranges the runtime-side fetch must not reach: "this host", private, loopback, link-local. */
const BLOCKED_IPV4_RANGES = [
    { address: ipv4Address({ a: 0, b: 0, c: 0, d: 0 }), prefixBits: 8 },
    { address: ipv4Address({ a: 10, b: 0, c: 0, d: 0 }), prefixBits: 8 },
    { address: ipv4Address({ a: 127, b: 0, c: 0, d: 0 }), prefixBits: 8 },
    { address: ipv4Address({ a: 169, b: 254, c: 0, d: 0 }), prefixBits: 16 },
    { address: ipv4Address({ a: 172, b: 16, c: 0, d: 0 }), prefixBits: 12 },
    { address: ipv4Address({ a: 192, b: 168, c: 0, d: 0 }), prefixBits: 16 },
];
function ipv4Address({ a, b, c, d }) {
    return a * 256 ** 3 + b * 256 ** 2 + c * 256 + d;
}
function isBlockedIpv4Address(address) {
    return BLOCKED_IPV4_RANGES.some((range) => {
        const block = 2 ** (32 - range.prefixBits);
        return Math.floor(address / block) === Math.floor(range.address / block);
    });
}
/**
 * Whether the runtime-side fallback fetch would reach the machine itself or a
 * private network. The URL is page-derived, so only what a page can name
 * literally is checked: an IPv4 host, a bracketed IPv6 host with its loopback,
 * unspecified, unique-local, link-local and IPv4-mapped forms, and `localhost`
 * with its subdomains. Short, decimal, hexadecimal and octal IPv4 spellings
 * (`127.1`, `2130706433`, `0x7f000001`) do not need their own checks: the URL
 * parser normalizes every one of them to a dotted quad, which is what the
 * range check below reads.
 *
 * Boundaries: a public host name that resolves to a private address is not
 * caught here — that needs a resolution-time check with its own rebinding
 * window, while the page-side fetch can reach such an origin with the page's
 * own credentials anyway; the runtime only declines to do it on the page's
 * behalf. A redirect from a public URL to a private one is followed for the
 * same reason the fallback exists: refusing redirects would break the CDNs it
 * is here for.
 */
function isPrivateAssetFetchHost({ url }) {
    let host;
    try {
        host = new URL(url).hostname.toLowerCase();
    }
    catch {
        return false;
    }
    if (host.startsWith('[') && host.endsWith(']')) {
        host = host.slice(1, -1);
    }
    if (host === 'localhost' || host.endsWith('.localhost')) {
        return true;
    }
    if (host.includes(':')) {
        return isPrivateIpv6Host({ host });
    }
    const address = parseIpv4Literal({ host });
    return address === null ? false : isBlockedIpv4Address(address);
}
function isPrivateIpv6Host({ host }) {
    const groups = parseIpv6Groups({ host });
    if (!groups) {
        return false;
    }
    // fe80::/10 link-local and fc00::/7 unique-local by their leading bits.
    const leading = groups[0];
    if ((leading & 0xffc0) === 0xfe80 || (leading & 0xfe00) === 0xfc00) {
        return true;
    }
    // `::`, `::1` and the IPv4-mapped/compatible forms carry their host in the
    // low 32 bits; `::` reads as 0.0.0.0 and `::1` lands inside 0.0.0.0/8.
    const carriesIpv4 = groups[5] === 0 || groups[5] === 0xffff;
    if (!carriesIpv4 || !groups.slice(0, 5).every((group) => { return group === 0; })) {
        return false;
    }
    return isBlockedIpv4Address(groups[6] * 65536 + groups[7]);
}
/** The eight 16-bit groups of an IPv6 literal, or null when the host is not one. */
function parseIpv6Groups({ host }) {
    const halves = host.split('::');
    if (halves.length > 2) {
        return null;
    }
    const head = parseIpv6GroupsPart({ part: halves[0] });
    const tail = halves.length === 2 ? parseIpv6GroupsPart({ part: halves[1] }) : [];
    if (!head || !tail) {
        return null;
    }
    if (halves.length === 1) {
        return head.length === 8 ? head : null;
    }
    if (head.length + tail.length > 7) {
        return null;
    }
    return [...head, ...Array.from({ length: 8 - head.length - tail.length }, () => { return 0; }), ...tail];
}
function parseIpv6GroupsPart({ part }) {
    if (part.length === 0) {
        return [];
    }
    const groups = [];
    for (const group of part.split(':')) {
        if (group.length === 0 || group.length > 4 || !/^[0-9a-f]+$/.test(group)) {
            return null;
        }
        groups.push(Number.parseInt(group, 16));
    }
    return groups;
}
/** The dotted-quad value of an IPv4 host, or null when the host is not one. */
function parseIpv4Literal({ host }) {
    const parts = host.split('.');
    if (parts.length !== 4) {
        return null;
    }
    let address = 0;
    for (const part of parts) {
        if (!/^[0-9]{1,3}$/.test(part)) {
            return null;
        }
        const value = Number.parseInt(part, 10);
        if (value > 255) {
            return null;
        }
        address = address * 256 + value;
    }
    return address;
}
/**
 * Bound the manifest to what one response may carry: the entry cap comes from
 * the page-side read, the byte cap keeps the JSON channel inside the same
 * budget as the extract preview.
 */
function boundAssetManifest({ assets }) {
    const bounded = [];
    let bytes = 0;
    for (const asset of assets.slice(0, MAX_EXTRACT_ASSET_ENTRIES)) {
        const entryBytes = Buffer.byteLength(JSON.stringify(asset), 'utf8') + 1;
        if (bytes + entryBytes > MAX_EXTRACT_ASSETS_BYTES) {
            break;
        }
        bounded.push(asset);
        bytes += entryBytes;
    }
    return { assets: bounded, truncated: bounded.length < assets.length };
}
/** Model-facing listing of the manifest; the structured form stays in `value.assets`. */
function formatAssetManifestText({ assets, truncated, }) {
    if (assets.length === 0) {
        return 'No images found';
    }
    const header = `${assets.length} image${assets.length === 1 ? '' : 's'} found${truncated ? ' (listing the first ones)' : ''}`;
    const lines = assets.map((asset) => {
        const url = asset.currentSrc || asset.src;
        const size = asset.naturalWidth > 0 && asset.naturalHeight > 0 ? ` ${asset.naturalWidth}x${asset.naturalHeight}` : '';
        const alt = asset.alt ? ` alt="${asset.alt}"` : '';
        return `- ${url}${size}${alt}`;
    });
    return [header, ...lines].join('\n');
}
function resolveArtifactPath({ requestedPath, cwd }) {
    if (!isAbsolutePath(requestedPath)) {
        throw new ManagedExecutorOperationError({
            code: 'invalid-request',
            message: `Screenshot path must be absolute: ${requestedPath}`,
        });
    }
    const normalized = path.normalize(requestedPath);
    try {
        fs.mkdirSync(path.dirname(normalized), { recursive: true });
    }
    catch (error) {
        throw new ManagedExecutorOperationError({
            code: 'execution-failed',
            message: `Could not create screenshot directory${cwd ? ` for ${cwd}` : ''}: ${errorMessage(error)}`,
            cause: error,
        });
    }
    return normalized;
}
function validateNavigationUrl(url) {
    let parsed;
    try {
        parsed = new URL(url);
    }
    catch (error) {
        throw new ManagedExecutorOperationError({
            code: 'invalid-request',
            message: `Invalid navigation URL: ${errorMessage(error)}`,
            cause: error,
        });
    }
    const allowedProtocols = new Set(['about:', 'data:', 'http:', 'https:']);
    if (!allowedProtocols.has(parsed.protocol)) {
        throw new ManagedExecutorOperationError({
            code: 'invalid-request',
            message: `Navigation URL scheme ${parsed.protocol} is not allowed`,
        });
    }
}
function isAbsolutePath(value) {
    return path.isAbsolute(value) || /^[A-Za-z]:[\\/]/.test(value) || value.startsWith('\\\\');
}
function wrapCodeForEvaluation(code) {
    return `(async () => { ${code}\n })()`;
}
function wrapCodeForExecution(code) {
    const expression = getAutoReturnExpression(code);
    if (expression) {
        return `(async () => { return await (${expression}) })()`;
    }
    return `(async () => { ${code}\n })()`;
}
function getAutoReturnExpression(code) {
    try {
        const ast = acorn.parse(code, {
            ecmaVersion: 'latest',
            allowAwaitOutsideFunction: true,
            allowReturnOutsideFunction: true,
            sourceType: 'script',
        });
        if (ast.body.length !== 1) {
            return null;
        }
        const statement = ast.body[0];
        if (!statement || statement.type !== 'ExpressionStatement') {
            return null;
        }
        if (statement.expression.type === 'AssignmentExpression' || statement.expression.type === 'UpdateExpression') {
            return null;
        }
        if (statement.expression.type === 'UnaryExpression' && statement.expression.operator === 'delete') {
            return null;
        }
        if (statement.expression.type === 'SequenceExpression') {
            if (statement.expression.expressions.some((expression) => expression.type === 'AssignmentExpression')) {
                return null;
            }
        }
        return code.slice(statement.expression.start, statement.expression.end);
    }
    catch {
        return null;
    }
}
function assertNever(value) {
    throw new Error(`Unsupported managed page operation: ${String(value)}`);
}
function isBrowserPageOperation(operation) {
    return operation.kind.startsWith('page.');
}
export async function runManagedExecutorWorker() {
    const runtime = new ManagedExecutorWorkerRuntime();
    writeWorkerMessage({
        type: 'ready',
        protocolVersion: MANAGED_EXECUTOR_WORKER_PROTOCOL_VERSION,
    });
    let buffer = '';
    let commandQueue = Promise.resolve();
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
        try {
            const split = splitManagedWorkerLines({ buffer, chunk });
            buffer = split.remainder;
            if (Buffer.byteLength(buffer, 'utf8') > MAX_MANAGED_WORKER_MESSAGE_BYTES) {
                throw new Error('Managed executor worker input exceeded the protocol buffer limit');
            }
            split.lines.forEach((line) => {
                if (Buffer.byteLength(line, 'utf8') > MAX_MANAGED_WORKER_MESSAGE_BYTES) {
                    throw new Error('Managed executor worker command exceeded the protocol message limit');
                }
                const message = parseManagedWorkerCommand(line);
                if (!message) {
                    return;
                }
                commandQueue = commandQueue
                    .then(async () => {
                    await handleWorkerCommand({ runtime, command: message });
                })
                    .catch((error) => {
                    writeWorkerMessage({
                        type: 'error',
                        id: message.id,
                        error: { message: errorMessage(error) },
                    });
                });
            });
        }
        catch (error) {
            console.error('[managed-executor] invalid worker input:', errorMessage(error));
            process.exit(1);
        }
    });
    process.stdin.on('end', () => {
        commandQueue = commandQueue.then(async () => {
            await runtime.dispose();
        });
    });
}
async function handleWorkerCommand({ runtime, command, }) {
    if (command.type === 'execute') {
        const response = await runtime.execute(command.execution);
        writeWorkerMessage({ type: 'response', id: command.id, response });
        return;
    }
    await runtime.dispose();
    writeWorkerMessage({ type: 'disposed', id: command.id });
    process.stdout.end(() => {
        process.exit(0);
    });
}
function writeWorkerMessage(message) {
    let encoded;
    try {
        encoded = encodeManagedWorkerMessage(message);
    }
    catch (error) {
        console.error('[managed-executor] could not serialize worker message:', errorMessage(error));
        const fallback = message.type === 'response'
            ? {
                type: 'error',
                id: message.id,
                error: { message: 'Managed executor response exceeded the protocol message limit' },
            }
            : {
                type: 'error',
                error: { message: 'Managed executor worker response could not be serialized' },
            };
        try {
            process.stdout.write(encodeManagedWorkerMessage(fallback), () => {
                process.exit(1);
            });
        }
        catch (fallbackError) {
            console.error('[managed-executor] could not serialize worker fallback:', errorMessage(fallbackError));
            process.exit(1);
        }
        return;
    }
    process.stdout.write(encoded);
}
function isWorkerEntry() {
    const entry = process.argv[1];
    if (!entry) {
        return false;
    }
    const entryUrl = url.pathToFileURL(path.resolve(entry)).href;
    return entryUrl === import.meta.url;
}
if (isWorkerEntry()) {
    void runManagedExecutorWorker().catch((error) => {
        console.error('[managed-executor] worker failed:', errorMessage(error));
        process.exitCode = 1;
    });
}
//# sourceMappingURL=managed-executor-worker.js.map