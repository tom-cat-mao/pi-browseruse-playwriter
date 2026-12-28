import type { BrowserDomCommand, BrowserExtractFormat, BrowserExtractImagesMode, BrowserJson, BrowserResponse } from './browser-protocol.js';
export declare const FIREFOX_EXECUTOR_PROTOCOL_VERSION = 1;
export declare const MAX_FIREFOX_EXECUTOR_MESSAGE_BYTES: number;
/**
 * Byte channel budget for `page.extract` images: the worker asks the extension
 * background to fetch image bytes, the extension answers with base64. The
 * channel is the only Firefox path that moves binary data, so it carries its
 * own bounds instead of the 8 MiB control-message limit.
 */
export declare const MAX_FIREFOX_ASSET_COUNT = 20;
/** Largest single image the channel carries, before base64 expansion. */
export declare const MAX_FIREFOX_ASSET_BYTES: number;
/** Largest total of image bytes one extraction may carry. */
export declare const MAX_FIREFOX_ASSET_TOTAL_BYTES: number;
/** Frame budget for asset payloads: base64 is 4/3 of the bytes plus envelope slack. */
export declare const MAX_FIREFOX_ASSET_FRAME_BYTES: number;
/** One batch deadline inside the extension; a hanging image cannot hold the extraction open. */
export declare const FIREFOX_ASSET_FETCH_TIMEOUT_MS = 20000;
/** How long the runtime waits for one batch: longer than the extension's own deadline. */
export declare const FIREFOX_ASSET_REQUEST_TIMEOUT_MS = 30000;
export declare const MAX_FIREFOX_ASSET_BASE64_LENGTH: number;
export declare const MAX_FIREFOX_ASSET_TOTAL_BASE64_LENGTH: number;
/** Bounds on one asset target: an absolute http(s) URL, never a data: URL. */
export declare const MAX_FIREFOX_ASSET_URL_LENGTH = 8192;
export declare const MAX_FIREFOX_ASSET_ALT_LENGTH = 1000;
export declare const MAX_FIREFOX_ASSET_MIME_TYPE_LENGTH = 255;
export declare const MAX_FIREFOX_ASSET_REASON_LENGTH = 1000;
/** One image the worker wants bytes for; `src` is the absolute http(s) URL. */
export interface FirefoxAssetTarget {
    src: string;
    alt?: string;
}
/** Websocket method the runtime uses to ask the extension for image bytes. */
export declare const FIREFOX_ASSET_REQUEST_METHOD = "browserAssetRequest";
/** Per-image outcome: a failed image never fails its siblings. */
export type FirefoxAssetOutcome = {
    src: string;
    ok: true;
    base64: string;
    mimeType: string;
} | {
    src: string;
    ok: false;
    reason: string;
};
/**
 * Worker → extension request, dispatched by the runtime over the extension
 * websocket. It names the tab it belongs to so the extension can refuse a
 * session that does not own the page the images came from.
 */
export interface FirefoxAssetFetchRequest {
    requestId: string;
    sessionId: string;
    tabId: string;
    browserEpoch: string;
    targets: FirefoxAssetTarget[];
}
/** Extension → worker answer; `error` reports a channel failure for every target at once. */
export interface FirefoxAssetFetchResponse {
    requestId: string;
    assets: FirefoxAssetOutcome[];
    error?: string;
}
export interface FirefoxWorkerExecution {
    requestId: string;
    tabId: string;
    code: string;
    deadline: number;
    cwd: string;
    url: string;
}
/**
 * `page.extract` for the Firefox backend. The worker asks the DOM driver for
 * the serialized document and runs the shared Node pipeline itself, so the
 * relay never blocks on parsing and both backends extract identically.
 */
export interface FirefoxWorkerExtract {
    requestId: string;
    sessionId: string;
    tabId: string;
    browserEpoch: string;
    format: BrowserExtractFormat;
    selector?: string;
    search?: string;
    offset?: number;
    limit?: number;
    /** Image handling; 'save' needs the extension background byte channel. */
    images?: BrowserExtractImagesMode;
    /** The whole extraction travels in `value.artifactText` for the relay to write. */
    persist: boolean;
}
export type FirefoxWorkerCommand = {
    type: 'execute';
    id: string;
    execution: FirefoxWorkerExecution;
} | {
    type: 'extract';
    id: string;
    execution: FirefoxWorkerExtract;
} | {
    type: 'dom-response';
    id: string;
    rpcId: string;
    response: BrowserResponse;
} | {
    type: 'asset-response';
    id: string;
    rpcId: string;
    response: FirefoxAssetFetchResponse;
};
export type FirefoxWorkerMessage = {
    type: 'ready';
    protocolVersion: typeof FIREFOX_EXECUTOR_PROTOCOL_VERSION;
} | {
    type: 'dom-request';
    id: string;
    rpcId: string;
    command: BrowserDomCommand;
} | {
    type: 'asset-request';
    id: string;
    rpcId: string;
    request: FirefoxAssetFetchRequest;
} | {
    type: 'response';
    id: string;
    response: BrowserResponse;
};
export declare function isFirefoxWorkerRecord(value: unknown): value is Record<string, unknown>;
export declare function isFirefoxBrowserJson(value: unknown): value is BrowserJson;
export declare function isFirefoxBrowserResponse(value: unknown): value is BrowserResponse;
export declare function validateFirefoxMessageSize(message: unknown): void;
export declare function parseFirefoxWorkerMessage(value: unknown): FirefoxWorkerMessage | null;
export declare function parseFirefoxWorkerCommand(value: unknown): FirefoxWorkerCommand | null;
export declare function parseFirefoxAssetFetchRequest(value: unknown): FirefoxAssetFetchRequest | null;
export declare function parseFirefoxAssetFetchResponse(value: unknown): FirefoxAssetFetchResponse | null;
//# sourceMappingURL=firefox-executor-protocol.d.ts.map