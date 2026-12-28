/**
 * PlaywrightExecutor - Manages browser connection and code execution per session.
 * Used by both MCP and CLI to execute Playwright code with persistent state.
 */
import type { Page, BrowserContext } from '@xmorse/playwright-core';
import { type SnapshotFormat } from './aria-snapshot.js';
export type { SnapshotFormat };
/**
 * Check if a path looks like a Windows absolute path (e.g. C:\Users or D:/foo).
 * Works on any platform — uses a regex instead of path.isAbsolute() which is
 * platform-dependent.
 */
export declare function isWindowsAbsolutePath(p: string): boolean;
/**
 * On POSIX, attempt to translate a Windows absolute path to its WSL mount equivalent.
 * E.g. C:\Users\me\project → /mnt/c/Users/me/project.
 * Returns null if the current platform is Windows (no translation needed),
 * if the path isn't a Windows path, or if the WSL mount point doesn't exist.
 */
export declare function tryTranslateWindowsPathToWSL(windowsPath: string): string | null;
/**
 * Resolve a session cwd that may have come from a different OS.
 * Returns { cwd, warning } where cwd is the resolved absolute path (or null
 * if unusable) and warning is a user-facing message if translation was needed
 * or the path was rejected.
 */
export declare function resolveSessionCwd(rawCwd: string | undefined): {
    cwd: string | null;
    warning: string | null;
};
export declare class CodeExecutionTimeoutError extends Error {
    constructor(timeout: number);
}
/**
 * Parse code and check if it's a single expression that should be auto-returned.
 * Returns the exact expression source (without trailing semicolon) using AST
 * node offsets, or null if the code should not be auto-wrapped. See #58.
 */
export declare function getAutoReturnExpression(code: string): string | null;
/** Backward-compatible helper: returns true if code should be auto-wrapped. */
export declare function shouldAutoReturn(code: string): boolean;
/**
 * Wraps user code in an async IIFE for vm execution.
 * Uses AST node offsets to extract the expression without trailing semicolons,
 * avoiding SyntaxError when embedding inside `return await (...)`. See #58.
 */
export declare function wrapCode(code: string): string;
export interface ExecuteScreenshot {
    path: string;
    base64: string;
    mimeType: 'image/png';
    snapshot: string;
    labelCount: number;
}
export interface ExecuteResult {
    text: string;
    images: Array<{
        data: string;
        mimeType: string;
    }>;
    screenshots: ExecuteScreenshot[];
    isError: boolean;
}
export interface ExecutorLogger {
    log(...args: any[]): void;
    error(...args: any[]): void;
}
export interface CdpConfig {
    host?: string;
    port?: number;
    token?: string;
    extensionId?: string | null;
    /** Direct CDP WebSocket URL — bypasses relay + extension, connects straight to Chrome */
    directCdpUrl?: string;
    /** Launch a headless Chrome via chromium.launch() instead of connecting to an existing one.
     *  Uses direct Playwright browser management, no extension or relay CDP routing needed. */
    headless?: boolean;
}
export interface SessionMetadata {
    extensionId: string | null;
    browser: string | null;
    profile: {
        email: string;
        id: string;
    } | null;
}
export interface SessionInfo {
    id: string;
    stateKeys: string[];
    extensionId: string | null;
    browser: string | null;
    profile: {
        email: string;
        id: string;
    } | null;
    cwd: string | null;
}
export interface CloudSessionInfo {
    /** Timestamp (epoch ms) when the BU VM will hard-timeout */
    timeoutAt?: number;
    /** Whether proxy is enabled — when true, images/video/fonts are blocked to save bandwidth.
     *  Set to false via --disable-proxy-bandwidth-acceleration to allow all resources. */
    blockProxyResources?: boolean;
}
export interface ExecutorOptions {
    cdpConfig: CdpConfig;
    sessionMetadata?: SessionMetadata;
    logger?: ExecutorLogger;
    /** Working directory for scoped fs access */
    cwd?: string;
    /** Set when this executor is connected to a cloud Browser Use VM */
    cloudSession?: CloudSessionInfo;
}
/**
 * Duck-type check for a Playwright ChannelOwner (Response, Page, Browser,
 * Request, Frame, BrowserContext, etc.). Used to skip auto-printing these
 * objects from the REPL — they're meant for programmatic use, and dumping
 * them risks leaking internal fields. Users can still `console.log(obj)` to
 * inspect them via the safe handler in playwright-core. See issue #82.
 */
export declare function isPlaywrightChannelOwner(value: any): boolean;
export declare class PlaywrightExecutor {
    private isConnected;
    private page;
    private browser;
    private context;
    private userState;
    private browserLogs;
    private pageLogCursor;
    private lastSnapshots;
    private lastRefToLocator;
    private outputEvents;
    private nextOutputEventId;
    private lastDeliveredOutputEventId;
    private recordingStartedAt;
    private executionTimestamps;
    private activeOutputScopes;
    private pagesWithListeners;
    private suppressPageCloseWarnings;
    private scopedFs;
    private sandboxedRequire;
    private cdpConfig;
    private logger;
    private sessionMetadata;
    private sessionCwd;
    private hasWarnedExtensionOutdated;
    private ghostCursorController;
    /** Non-null when this executor is backed by a cloud Browser Use VM */
    private cloudSession;
    /** Last minute bucket for which a cloud timeout warning was enqueued (dedup) */
    private lastCloudTimeoutWarningMinute;
    constructor(options: ExecutorOptions);
    private createSandboxedRequire;
    private setDeviceScaleFactorForMacOS;
    /** Block images, video, and font resources via Network.setBlockedURLs to save
     *  residential proxy bandwidth. Single CDP command, zero per-request overhead.
     *  Applied per-context on every page (existing and future). */
    private applyProxyResourceBlocking;
    private clearUserState;
    private clearConnectionState;
    enqueueWarning(message: string): void;
    private enqueueOutputEvent;
    /** Update the cloud session timeout from external tracking (relay timer). */
    updateCloudTimeout(timeoutAt: number): void;
    private beginOutputScope;
    private flushOutputForScope;
    private pruneDeliveredOutputEvents;
    private stateKeysForPage;
    private warnIfExtensionOutdated;
    private setupPageListeners;
    private setupPageCloseDetection;
    private setupNewPageLogging;
    private setupPageConsoleListener;
    private addBrowserLog;
    private pagesRelatedToPage;
    private checkExtensionStatus;
    private isDirectCdpMode;
    private isHeadlessMode;
    /**
     * Connect to Chrome and set up context/page. Shared by ensureConnection and reset.
     * In headless mode, launches Chrome via chromium.launch().
     * In direct CDP mode, connects straight to Chrome's WebSocket.
     * In extension mode, checks extension status then connects via relay.
     */
    private connectToBrowser;
    /**
     * Launch a headless Chrome via chromium.launch(). No extension, no relay CDP routing.
     * Reuses an existing shared browser if one was already launched for headless mode.
     * Does NOT add per-session disconnect listeners to avoid accumulation on the shared
     * browser; instead, ensureConnection checks browser.isConnected() on each call.
     */
    private connectHeadlessBrowser;
    /** Shared headless browser instance across all headless sessions.
     *  Uses a launch promise to prevent concurrent first-session races from
     *  spawning multiple browsers. The disconnect handler is registered once
     *  at launch time and clears both statics so the next session relaunches. */
    private static _sharedHeadlessBrowser;
    private static _sharedHeadlessBrowserPromise;
    /** Active headless executors sharing the browser. Using a Set instead of a
     *  counter makes tracking idempotent: reset() re-adds the same executor (no-op),
     *  and concurrent deletes can't double-decrement. When the set empties after
     *  a session delete, the shared browser is auto-closed. */
    private static _headlessExecutors;
    private static getOrLaunchHeadlessBrowser;
    /** Close the headless context for this session (called on session delete).
     *  When the last headless executor is removed, the shared browser is also
     *  closed automatically so the Chrome process doesn't linger. */
    closeHeadlessContext(): Promise<void>;
    /** Close the shared headless browser (called on relay shutdown or when last
     *  session is deleted). Nulls statics before awaiting close so concurrent
     *  callers of getOrLaunchHeadlessBrowser() launch a fresh browser instead
     *  of reusing one that is mid-shutdown. */
    static closeSharedHeadlessBrowser(): Promise<void>;
    private ensureConnection;
    /** Used by the action recorder (`playwriter recorder`) to attach
     *  context-level instrumentation. Connects to the browser if needed. */
    getBrowserContext(): Promise<BrowserContext>;
    private getCurrentPage;
    reset(): Promise<{
        page: Page;
        context: BrowserContext;
    }>;
    execute(code: string, timeout?: number): Promise<ExecuteResult>;
    private ensurePageForContext;
    /** Get info about current connection state */
    getStatus(): {
        connected: boolean;
        pageUrl: string | null;
        pagesCount: number;
    };
    /** Get keys of user-defined state */
    getStateKeys(): string[];
    getSessionMetadata(): SessionMetadata;
    getSessionInfo({ id }: {
        id: string;
    }): SessionInfo;
}
/**
 * Session manager for multiple executors, keyed by session ID.
 */
export declare class ExecutorManager {
    private executors;
    private cdpConfig;
    private logger;
    constructor(options: {
        cdpConfig: CdpConfig | ((sessionId: string) => CdpConfig);
        logger?: ExecutorLogger;
    });
    getExecutor(options: {
        sessionId: string;
        cwd?: string;
        sessionMetadata?: SessionMetadata;
        /** Override cdpConfig for this session (e.g. direct CDP connection) */
        cdpConfig?: CdpConfig;
        /** Cloud session info (set when connecting to a Browser Use VM) */
        cloudSession?: CloudSessionInfo;
    }): PlaywrightExecutor;
    deleteExecutor(sessionId: string): boolean;
    getSession(sessionId: string): PlaywrightExecutor | null;
    listSessions(): SessionInfo[];
}
//# sourceMappingURL=executor.d.ts.map