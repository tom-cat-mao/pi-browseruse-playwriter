/**
 * Always-on ghost cursor controller (Node side).
 *
 * Wires page.onMouseAction → applyGhostCursorMouseAction for every page.
 * Chains with any pre-existing onMouseAction callback. Cursor-apply is
 * fire-and-forget via a per-page queue so it does not block action completion.
 */
import type { BrowserContext, Page } from '@xmorse/playwright-core';
import { type GhostCursorClientOptions } from './ghost-cursor.js';
interface GhostCursorLogger {
    error: (...args: unknown[]) => void;
}
interface RecordingTargetOptions {
    page?: Page;
    sessionId?: string;
}
export declare class GhostCursorController {
    private readonly previousMouseActionByPage;
    private readonly cursorApplyQueueByPage;
    private readonly attachedPages;
    private readonly logger;
    constructor(options: {
        logger: GhostCursorLogger;
    });
    resolveRecordingTargetPage(options: {
        context: BrowserContext;
        defaultPage: Page;
        target?: RecordingTargetOptions;
    }): Page;
    /** Wire onMouseAction. Idempotent. */
    attachToPage(options: {
        page: Page;
    }): void;
    detachFromPage(options: {
        page: Page;
    }): void;
    show(options: {
        page: Page;
        cursorOptions?: GhostCursorClientOptions;
    }): Promise<void>;
    hide(options: {
        page: Page;
    }): Promise<void>;
}
export {};
//# sourceMappingURL=ghost-cursor-controller.d.ts.map