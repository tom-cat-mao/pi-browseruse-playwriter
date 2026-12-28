import type { BrowserPageOperation, BrowserResponse, BrowserResultData, ManagedExecution } from './browser-protocol.js';
import { type SnapshotOutputLine } from './aria-snapshot.js';
export interface ManagedExecutorWorkerRuntimeOptions {
    allowedTargetIds?: Set<string>;
}
/**
 * One runtime owns one Playwright CDP connection. It never creates a context,
 * page, or browser and never calls browser.close()/context.close(): the
 * parent process owns the control connection lifecycle and terminating this
 * worker is the disconnect operation.
 */
export declare class ManagedExecutorWorkerRuntime {
    private browser;
    private context;
    private facade;
    private browserDisconnectedListener;
    private contextPageListener;
    private readonly pageStates;
    private readonly pageGenerations;
    private readonly allowedTargetIds;
    private readonly userState;
    private sessionCwd;
    private connectionEpoch;
    private cdpUrl;
    private disposed;
    constructor(options?: ManagedExecutorWorkerRuntimeOptions);
    execute(execution: ManagedExecution): Promise<BrowserResponse>;
    dispose(): Promise<void>;
    private validateExecution;
    private ensureConnection;
    private clearConnectionAfterDisconnect;
    private registerPage;
    private detachPageState;
    private appendPageLog;
    private setSessionCwd;
    private getPage;
    private executeOperation;
    private dispatchOperation;
    private navigate;
    /**
     * Real browser history back — never a goto() to the previous URL, so the site
     * keeps whatever it restores from its own history entry. Sites that rebuild
     * scroll/form state from JS may still not restore it; we report the resulting
     * URL and never assert more than we know.
     */
    private goBack;
    private click;
    private fill;
    private resolveActionLocator;
    private evaluate;
    private screenshot;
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
    private extract;
    /**
     * The manifest format: a DOM-only image inventory that fetches no bytes. The
     * preview listing goes through the same window budget as every other format,
     * and the JSON manifest is bounded separately, so a gallery page cannot hand
     * the model a payload larger than any other extraction.
     */
    private extractAssetsManifest;
    /**
     * Attach the image channel the caller asked for. `none` leaves the payload
     * alone; `urls` adds the DOM manifest; `save` adds the same manifest plus the
     * fetched bytes, always in `value.savedAssets` so the relay — not the model —
     * owns them. Both image modes report the same inventory, so a caller can see
     * what was there next to what was saved.
     */
    private withExtractImages;
    /**
     * Fetch bytes for the first images of the manifest. Every image is
     * independent: a refused, oversized or unsupported one lands in
     * `failedAssets` and never fails the request, and the bounded `savedAssets`
     * payload keeps a single response inside the worker envelope. Images the
     * 20-image bound left untried are counted in `assetsNotFetched`, the way the
     * Firefox backend reports them.
     */
    private withSavedAssets;
    /**
     * Fetch one image. The page goes first so the request carries the page's
     * cookies and origin, which is what same-origin and CORS-enabled images need;
     * a page-side refusal — cross-origin without CORS headers, or the page's own
     * CSP — falls back to a Node-side fetch, which sends no cookies but reaches
     * public CDNs. The fallback never touches a loopback, private or link-local
     * address: without that bound a page could name any URL in its markup and
     * have the runtime probe the machine and its network for it.
     */
    private fetchAssetBytes;
    private collectExtractAssets;
    private network;
    private stopNetworkCapture;
    private logs;
    private executeJavaScript;
    private createProcessFacade;
    private assertAllowedPage;
    private requirePageState;
    private invalidateSnapshot;
    private snapshot;
    private nativeOperationTimeout;
    private errorResponse;
}
export declare function calculateNativeOperationTimeout({ deadline, now, maximumMs, }: {
    deadline: number;
    now: number;
    maximumMs: number;
}): number;
export declare function attachObservedPageInfo({ data, tabId, url, operationKind, }: {
    data: BrowserResultData;
    tabId: string;
    url: string;
    operationKind: BrowserPageOperation['kind'];
}): BrowserResultData;
export declare function resolveManagedOperationOutcome({ sideEffectsStarted, outcome, }: {
    sideEffectsStarted: boolean;
    outcome: 'not-started' | 'unknown';
}): 'not-started' | 'unknown';
type SnapshotRefMetadata = {
    shortRef: string;
    role: string;
    name: string;
};
export declare function formatSnapshotText({ snapshotLines, refs, search, offset, limit, maxChars, maxBytes, maxRefsBytes, maxLines, }: {
    snapshotLines: SnapshotOutputLine[];
    refs: SnapshotRefMetadata[];
    search?: string;
    offset: number;
    limit?: number;
    maxChars?: number;
    maxBytes?: number;
    maxRefsBytes?: number;
    maxLines?: number;
}): {
    text: string;
    visibleRefs: Set<string>;
};
export declare function runManagedExecutorWorker(): Promise<void>;
export {};
//# sourceMappingURL=managed-executor-worker.d.ts.map