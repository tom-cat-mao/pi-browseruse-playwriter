import type { BrowserContext, Page } from '@xmorse/playwright-core';
export declare function getRecordingsDir(): string;
export declare function recordingFilePath(recordingId: string): string;
/** Highest recording id present on disk, or null when there are no recordings.
 *  Used to default `recorder events` to the most recent recording. */
export declare function latestRecordingId(): string | null;
/** Parse a recording file. New files are a JSON array; old ones are jsonl. */
export declare function parseRecording(content: string): RecordedEvent[];
interface RecorderLogger {
    log: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
}
interface ActionInContext {
    action: {
        name: string;
        selector?: string;
        [key: string]: unknown;
    };
    frame?: {
        pageAlias?: string;
        framePath?: string[];
    };
}
interface SignalInContext {
    signal: {
        name: string;
        url?: string;
        [key: string]: unknown;
    };
    frame?: {
        pageAlias?: string;
    };
}
declare module '@xmorse/playwright-core' {
    interface BrowserContext {
        _enableRecorder(params: {
            language: string;
            mode: string;
            recorderMode: string;
        }, sink: {
            actionAdded?: (page: Page, actionInContext: ActionInContext, code: string) => void;
            actionUpdated?: (page: Page, actionInContext: ActionInContext, code: string) => void;
            signalAdded?: (page: Page, signalInContext: SignalInContext) => void;
        }): Promise<void>;
        _disableRecorder(): Promise<void>;
    }
}
export interface RecordedEvent {
    /** Seconds since recording start, 1 decimal */
    t: number;
    type: string;
    [key: string]: unknown;
}
export type RecordingSummary = {
    recordingId: string;
    sessionId: string;
    pageUrls: string[];
    lastUrl: string;
};
/** Error with an HTTP status code hint for the relay routes */
export declare class RecordingError extends Error {
    statusCode: number;
    recordings?: RecordingSummary[];
    constructor(message: string, statusCode: number);
}
/** Toolbar /recorder/start sends no sessionId. Never fail on many sessions. */
export declare function pickRecorderStartSession(options: {
    explicitSessionId?: string;
    sessions: Array<{
        id: string;
        extensionId: string | null;
    }>;
    busySessionIds: readonly string[];
}): {
    kind: 'use';
    sessionId: string;
} | {
    kind: 'create';
};
export declare function formatAmbiguousRecordingsError(recordings: RecordingSummary[]): string;
export declare const DEFAULT_RECORDING_MAX_DURATION_MS: number;
export declare const DEFAULT_RECORDER_ENABLE_TIMEOUT_MS = 15000;
export declare const DEFAULT_RECORDER_DISABLE_TIMEOUT_MS = 2000;
export declare const MAX_ACTIVE_RECORDINGS = 10;
export declare function isTelemetryUrl(url: string): boolean;
export declare function projectThinEvent(event: RecordedEvent): RecordedEvent;
export type RecordingStopReason = 'user' | 'max-duration' | 'context-closed' | 'start-failed' | 'replaced';
export interface ActionRecorderOptions {
    context: BrowserContext;
    sessionId: string;
    recordingId: string;
    logger: RecorderLogger;
    maxDurationMs?: number;
    enableTimeoutMs?: number;
    disableTimeoutMs?: number;
    /** Test seam: resolve after enable, before the recording is marked ready. */
    holdAfterEnable?: () => Promise<void>;
}
export declare class ActionRecorder {
    readonly recordingId: string;
    readonly sessionId: string;
    readonly filePath: string;
    readonly startedAt: number;
    /** Called once when the recording stops (manual stop or context close) */
    onDidStop: (() => void) | null;
    private context;
    private logger;
    private state;
    private maxDurationMs;
    private enableTimeoutMs;
    private disableTimeoutMs;
    private holdAfterEnable;
    private maxDurationTimer;
    private abortStart;
    private events;
    private captureChain;
    private pendingCaptures;
    private persistTimer;
    private pageHandlers;
    private onPageHandler;
    private onContextCloseHandler;
    private onRequestFinishedHandler;
    private onRequestFailedHandler;
    private framesDir;
    private frameCount;
    private screencasts;
    constructor(options: ActionRecorderOptions);
    get eventCount(): number;
    pageUrls(): string[];
    lastPageUrl(): string;
    summarize(): RecordingSummary;
    /** @param at epoch ms when the event was observed (defaults to now) */
    private writeEvent;
    private persist;
    private flushPersist;
    private relativeTime;
    private elapsedMs;
    start(): Promise<void>;
    stop(options?: {
        reason?: RecordingStopReason;
    }): Promise<{
        eventCount: number;
        filePath: string;
    }>;
    private enableRecorder;
    private raceStart;
    private failStart;
    private disableRecorder;
    private scheduleMaxDurationStop;
    private clearMaxDurationTimer;
    private detachListeners;
    private attachPageListeners;
    private onRecorderAction;
    private isInactive;
    private startPageScreencast;
    private stopPageScreencast;
    private stopAllScreencasts;
    private lastAction;
    private enqueueCapture;
    private recordNetworkRequest;
}
export declare class ActionRecordingManager {
    private recordings;
    private logger;
    private onActiveChanged;
    constructor({ logger, onActiveChanged, }: {
        logger: RecorderLogger;
        onActiveChanged?: (active: boolean) => void;
    });
    private addRecording;
    private removeRecording;
    private markActive;
    private nextRecordingId;
    activeRecordingForSession(sessionId: string): ActionRecorder | null;
    start({ context, sessionId, maxDurationMs, enableTimeoutMs, disableTimeoutMs, holdAfterEnable, }: {
        context: BrowserContext;
        sessionId: string;
        maxDurationMs?: number;
        enableTimeoutMs?: number;
        disableTimeoutMs?: number;
        holdAfterEnable?: () => Promise<void>;
    }): Promise<ActionRecorder>;
    stop({ recordingId }: {
        recordingId?: string;
    }): Promise<{
        recordingId: string;
        eventCount: number;
        filePath: string;
    }>;
    list(): Array<{
        recordingId: string;
        sessionId: string;
        startedAt: number;
        eventCount: number;
        filePath: string;
        pageUrls: string[];
        lastUrl: string;
    }>;
}
export {};
//# sourceMappingURL=action-recorder.d.ts.map