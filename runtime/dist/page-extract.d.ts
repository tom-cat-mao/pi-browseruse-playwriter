/**
 * HTML -> Markdown/text extraction pipeline for the managed `page.extract`
 * operation.
 *
 * The browser side only produces high-fidelity HTML; this module runs on the
 * Node side so there is a single extraction implementation for both backends,
 * testable without a browser.
 *
 * Library choice (measured on the three fixtures in `test-fixtures/`, see
 * `docs/exec/content-extract-redesign-plan.md` for the wave that consumes it):
 *
 * - defuddle + linkedom is the implementation. Defuddle keeps document
 *   structure that Readability destroys: it renders `<table>` as a Markdown
 *   pipe table and rewrites relative links to absolute URLs, while
 *   @mozilla/readability + turndown flattened the retention-tier table in
 *   `doc-table.html` into an unreadable run of cells. On a typical article
 *   both are equally clean (no boilerplate, no ads, no nav). linkedom is
 *   ~2.5 MB unpacked and ~20 ms per page versus jsdom's ~4.4 MB and ~100 ms,
 *   with byte-identical output.
 * - Defuddle's boilerplate scorer can mistake the first post of a discussion
 *   page for the whole article (`forum-noisy.html`: 299 of 1216 visible
 *   characters, every reply dropped). A second pass scoped to `<body>` keeps
 *   the replies while still stripping ads, sidebars and footers, so the
 *   pipeline reruns extraction with that scope when the automatic pass comes
 *   back suspiciously sparse. `includeReplies`, `removeLowScoring` and
 *   `removeContentPatterns` had no effect on this case.
 * - A selector-scoped extraction arrives as one element's `outerHTML`, so the
 *   input is a bare `<div>`/`<section>` rather than a document. Defuddle then
 *   has no `<body>` to fall back on and scores the fragment by its own class
 *   and id: a container whose name carries no article keyword scores as
 *   boilerplate and the whole body is dropped while the result still looks
 *   successful (`fragment-div.html`: 0 of 2370 visible characters, `ok` with
 *   `truncated: false`). Inputs without an `<html>` or `<body>` tag are
 *   therefore wrapped in a minimal document first, which also gives the
 *   body-scoped retry something to scope to.
 *
 * This module only produces text in memory. Writing artifacts to disk is the
 * artifact store's job.
 */
import type { BrowserErrorCode, BrowserJson } from './browser-protocol.js';
export interface PageExtractInput {
    html: string;
    /** Document URL, used for absolute link rewriting and metadata. */
    url?: string;
    /**
     * Document title. An element-scoped input carries no `<head>`, so a caller
     * that already knows the page title may pass it on; the fragment skeleton
     * uses it, and an absent title stays empty.
     */
    title?: string;
    format: 'markdown' | 'text';
    /** Keep matching lines with context (same windowing as page.snapshot). */
    search?: string;
    offset?: number;
    limit?: number;
    /**
     * Return the whole extraction instead of the bounded preview window. Only
     * callers that persist the result (artifacts) use this: the model-facing
     * preview always stays inside the character budget.
     */
    full?: boolean;
}
export interface PageExtractMetadata {
    author?: string;
    siteName?: string;
    publishedTime?: string;
    excerpt?: string;
}
export interface PageExtractOutput {
    text: string;
    title?: string;
    metadata?: PageExtractMetadata;
    /** True when the returned text is a window of the full extraction. */
    truncated: boolean;
    /** UTF-8 byte length of the full extraction, before search/offset/limit. */
    totalBytes: number;
}
/**
 * Raised when the pipeline cannot deliver the content it was asked for. The
 * extraction itself ran, so this is not a parsing error: the extractor dropped
 * the body and reporting success would hand the caller an empty document that
 * looks complete. The code is the protocol's generic execution failure, which
 * both backends already map to a failed operation.
 */
export declare class PageExtractError extends Error {
    readonly code: BrowserErrorCode;
    constructor(message: string);
}
/** Character budget for the returned preview, aligned with page.snapshot. */
export declare const EXTRACT_MAX_CHARS = 40000;
export declare function extractPageContent(input: PageExtractInput): Promise<PageExtractOutput>;
/**
 * Apply search, pagination and the character budget to an assembled document.
 * Exported because backends that already hold serialized text (the `html`
 * extraction format) must go through the same budget as the Markdown pipeline.
 * A single over-long line is cut at the budget instead of being dropped or
 * returned whole.
 */
export declare function windowExtractedText({ text, search, offset, limit, maxChars, }: {
    text: string;
    search?: string;
    offset?: number;
    limit?: number;
    maxChars?: number;
}): {
    text: string;
    truncated: boolean;
};
/**
 * Bound the text a backend hands to the relay for persistence. A cut payload is
 * reported through the returned flag so the response can say so.
 */
export declare function boundExtractArtifactText({ text }: {
    text: string;
}): {
    text: string;
    truncated: boolean;
};
/**
 * `value.artifactText` is the full extraction the relay persists; it is only
 * attached when the caller asked for a file and is removed again before the
 * response reaches the model.
 */
export declare function withExtractArtifactText({ value, persisted, }: {
    value: Record<string, BrowserJson>;
    persisted?: {
        text: string;
        truncated: boolean;
    };
}): Record<string, BrowserJson>;
//# sourceMappingURL=page-extract.d.ts.map