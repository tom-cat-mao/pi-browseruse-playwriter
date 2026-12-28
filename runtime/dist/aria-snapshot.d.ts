import type { Page, Locator, ElementHandle, Frame, FrameLocator } from '@xmorse/playwright-core';
import type { Protocol } from 'devtools-protocol';
import type { ICDPSession } from './cdp-session.js';
export type SnapshotFormat = 'raw';
export declare const DEFAULT_SNAPSHOT_FORMAT: SnapshotFormat;
export interface AriaRef {
    role: string;
    name: string;
    ref: string;
    shortRef: string;
    backendNodeId?: Protocol.DOM.BackendNodeId;
}
export type AriaSnapshotNode = {
    role: string;
    name: string;
    locator?: string;
    ref?: string;
    shortRef?: string;
    backendNodeId?: Protocol.DOM.BackendNodeId;
    children: AriaSnapshotNode[];
};
export interface ScreenshotResult {
    path: string;
    base64: string;
    mimeType: 'image/png';
    snapshot: string;
    labelCount: number;
}
/**
 * LLM-optimal max dimension. Claude auto-resizes images larger than 1568px
 * on any edge, adding latency. Token cost: (width * height) / 750.
 */
export declare const LLM_MAX_DIMENSION = 1568;
export interface ResizeImageOptions {
    /** Input: file path or Buffer */
    input: string | Buffer;
    /** Max pixels on longest edge. Default 1568 (Claude-optimal).
     *  Ignored if explicit width/height provided. */
    maxDimension?: number;
    /** Explicit target width in px (aspect ratio preserved unless both width+height set) */
    width?: number;
    /** Explicit target height in px */
    height?: number;
    /** How to fit when both width+height specified. Default 'inside' (preserve aspect ratio, no crop) */
    fit?: 'inside' | 'cover' | 'contain' | 'fill';
    /** JPEG quality 1-100. Default 80 */
    quality?: number;
    /** Output format. Default 'jpeg'. Use 'png' for lossless output (e.g. Kitty Graphics). */
    format?: 'jpeg' | 'png';
    /** Output file path. Defaults to overwriting the input file (when input is a path) */
    output?: string;
}
export interface ResizeImageResult {
    buffer: Buffer;
    mimeType: 'image/png' | 'image/jpeg';
    /** Only set if output path was provided */
    path?: string;
}
/**
 * Resize an image using sharp. Useful for shrinking screenshots before reading
 * them back into context so they consume fewer tokens.
 *
 * Default behavior (no width/height): fits within 1568×1568px, preserving
 * aspect ratio, never upscales. This is optimal for Claude vision.
 *
 * Explicit width/height: resizes to those dimensions using the fit strategy.
 */
export declare function resizeImageForAgent(options: ResizeImageOptions): Promise<ResizeImageResult>;
export interface AriaSnapshotResult {
    snapshot: string;
    snapshotLines: SnapshotOutputLine[];
    tree: AriaSnapshotNode[];
    refs: AriaRef[];
    refToElement: Map<string, {
        role: string;
        name: string;
        shortRef: string;
    }>;
    refToSelector: Map<string, string>;
    /**
     * Get a CSS selector for a ref. Use with page.locator().
     * For stable test IDs, returns [data-testid="..."] or [id="..."]
     * For fallback refs, returns a role-based selector.
     */
    getSelectorForRef: (ref: string) => string | null;
    getRefsForLocators: (locators: Array<Locator | ElementHandle>) => Promise<Array<AriaRef | null>>;
    getRefForLocator: (locator: Locator | ElementHandle) => Promise<AriaRef | null>;
    getRefStringForLocator: (locator: Locator | ElementHandle) => Promise<string | null>;
}
export declare function buildShortRefMap({ refs }: {
    refs: Array<{
        ref: string;
    }>;
}): Map<string, string>;
export declare function describeScopeResolution({ matchCount, }: {
    matchCount: number;
}): {
    ok: true;
} | {
    ok: false;
    error: string;
};
export declare function describeScopeCapture({ nodeId, }: {
    nodeId: Protocol.DOM.NodeId | null;
}): {
    ok: true;
    nodeId: Protocol.DOM.NodeId;
} | {
    ok: false;
    error: string;
};
type DomNodeInfo = {
    nodeId: Protocol.DOM.NodeId;
    parentId?: Protocol.DOM.NodeId;
    backendNodeId: Protocol.DOM.BackendNodeId;
    nodeType?: number;
    nodeName: string;
    attributes: Map<string, string>;
    structuralSelector?: string;
};
type ShadowRootLink = {
    hostNodeId: Protocol.DOM.NodeId;
    shadowRootType: Protocol.DOM.ShadowRootType;
};
export type SnapshotLine = {
    text: string;
    baseLocator?: string;
    hasChildren?: boolean;
    role?: string;
    name?: string;
    indent?: number;
    ref?: string;
};
export type SnapshotNode = {
    role: string;
    name: string;
    baseLocator?: string;
    ref?: string;
    backendNodeId?: Protocol.DOM.BackendNodeId;
    indentOffset?: number;
    ignored?: boolean;
    children: SnapshotNode[];
};
export declare function buildSnapshotLines(nodes: SnapshotNode[], indent?: number): SnapshotLine[];
export declare function buildRawSnapshotTree(options: {
    nodeId: Protocol.Accessibility.AXNodeId;
    axById: Map<Protocol.Accessibility.AXNodeId, Protocol.Accessibility.AXNode>;
    isNodeInScope: (node: Protocol.Accessibility.AXNode) => boolean;
}): SnapshotNode | null;
export declare function filterInteractiveSnapshotTree(options: {
    node: SnapshotNode;
    ancestorNames: string[];
    labelContext: boolean;
    refFilter?: (entry: {
        role: string;
        name: string;
    }) => boolean;
    domByBackendId: Map<Protocol.DOM.BackendNodeId, DomNodeInfo>;
    promotedContentEditableIds?: Set<Protocol.DOM.BackendNodeId>;
    createRefForNode: (options: {
        backendNodeId?: Protocol.DOM.BackendNodeId;
        role: string;
        name: string;
    }) => string | null;
}): {
    nodes: SnapshotNode[];
    names: Set<string>;
};
export declare function filterFullSnapshotTree(options: {
    node: SnapshotNode;
    ancestorNames: string[];
    refFilter?: (entry: {
        role: string;
        name: string;
    }) => boolean;
    domByBackendId: Map<Protocol.DOM.BackendNodeId, DomNodeInfo>;
    promotedContentEditableIds?: Set<Protocol.DOM.BackendNodeId>;
    createRefForNode: (options: {
        backendNodeId?: Protocol.DOM.BackendNodeId;
        role: string;
        name: string;
    }) => string | null;
}): {
    nodes: SnapshotNode[];
    names: Set<string>;
};
export type SnapshotOutputLine = {
    text: string;
    shortRef?: string;
};
export declare function finalizeSnapshotOutput(lines: SnapshotLine[], nodes: SnapshotNode[], shortRefMap: Map<string, string>): {
    snapshot: string;
    snapshotLines: SnapshotOutputLine[];
    tree: AriaSnapshotNode[];
};
export declare function buildDomIndex(nodes: Protocol.DOM.Node[]): {
    domById: Map<Protocol.DOM.NodeId, DomNodeInfo>;
    domByBackendId: Map<Protocol.DOM.BackendNodeId, DomNodeInfo>;
    childrenByParent: Map<Protocol.DOM.NodeId, Protocol.DOM.NodeId[]>;
    shadowRootLinkByRootNodeId: Map<Protocol.DOM.NodeId, ShadowRootLink>;
};
/**
 * Get an accessibility snapshot with utilities to look up refs for elements.
 * Uses the browser accessibility tree (CDP) and maps nodes to DOM attributes.
 *
 * Refs are generated from stable test IDs when available (data-testid, data-test-id, etc.)
 * or fall back to e1, e2, e3...
 *
 * @param page - Playwright page
 * @param locator - Optional locator to scope the snapshot to a subtree
 * @param refFilter - Optional filter for which elements get refs
 *
 * @example
 * ```ts
 * const { snapshot, getSelectorForRef } = await getAriaSnapshot({ page })
 * // Snapshot shows locators like [id="submit-btn"] or role=button[name="Submit"]
 * const selector = getSelectorForRef('submit-btn')
 * await page.locator(selector).click()
 * ```
 */
export declare function getAriaSnapshot({ page, frame, locator, refFilter, interactiveOnly, cdp, scopeTimeoutMs, }: {
    page: Page;
    frame?: Frame | FrameLocator;
    locator?: Locator;
    refFilter?: (info: {
        role: string;
        name: string;
    }) => boolean;
    interactiveOnly?: boolean;
    cdp?: ICDPSession;
    scopeTimeoutMs?: number;
}): Promise<AriaSnapshotResult>;
/**
 * Show Vimium-style labels on interactive elements.
 * Labels are colored badges positioned above each element showing the ref.
 * Use with screenshots so agents can see which elements are interactive.
 *
 * Labels auto-hide after 30 seconds to prevent stale labels.
 * Call this function again if the page HTML changes to get fresh labels.
 *
 * @param page - Playwright page
 * @param locator - Optional locator to scope labels to a subtree
 * @param interactiveOnly - Only show labels for interactive elements (default: true)
 *
 * @example
 * ```ts
 * const { snapshot, labelCount } = await showAriaRefLabels({ page })
 * await page.screenshot({ path: '/tmp/screenshot.png' })
 * // Agent sees [submit-btn] label on "Submit" button
 * await page.locator('[data-testid="submit-btn"]').click()
 * ```
 */
export declare function showAriaRefLabels({ page, locator, interactiveOnly, logger, }: {
    page: Page;
    locator?: Locator;
    interactiveOnly?: boolean;
    logger?: {
        info?: (...args: unknown[]) => void;
        error?: (...args: unknown[]) => void;
    };
}): Promise<{
    snapshot: string;
    labelCount: number;
}>;
/**
 * Remove all aria ref labels from the page.
 */
export declare function hideAriaRefLabels({ page }: {
    page: Page;
}): Promise<void>;
/**
 * Take a screenshot with accessibility labels overlaid on interactive elements.
 * Shows Vimium-style labels, captures the screenshot, then removes the labels.
 * The screenshot is automatically included in the MCP response.
 *
 * @param page - Playwright page
 * @param locator - Optional locator to scope labels to a subtree
 * @param collector - Array to collect screenshots (passed by MCP execute tool)
 *
 * @example
 * ```ts
 * await screenshotWithAccessibilityLabels({ page })
 * // Screenshot is automatically included in the MCP response
 * // Use ref from the snapshot to interact with elements
 * await page.locator('[data-testid="submit-btn"]').click()
 * ```
 */
export declare function screenshotWithAccessibilityLabels({ page, locator, interactiveOnly, collector, logger, }: {
    page: Page;
    locator?: Locator;
    interactiveOnly?: boolean;
    collector: ScreenshotResult[];
    logger?: {
        info?: (...args: unknown[]) => void;
        error?: (...args: unknown[]) => void;
    };
}): Promise<void>;
export { getAriaSnapshot as getAriaSnapshotWithRefs };
//# sourceMappingURL=aria-snapshot.d.ts.map