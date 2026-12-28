/**
 * Screen recording utility for playwriter using chrome.tabCapture.
 * Recording happens in the extension context, so it survives page navigation.
 *
 * This module communicates with the relay server which forwards commands to the extension.
 * sessionId (pw-tab-* format) is used to identify which tab to record.
 */
import type { BrowserContext, Page } from '@xmorse/playwright-core';
import type { StartStreamParams, StartStreamResult, StreamStatusResult } from './protocol.js';
import { GhostCursorController } from './ghost-cursor-controller.js';
/**
 * Generate a CLI command that starts a managed Playwriter browser with the
 * bundled extension preloaded. This enables screen recording without a manual
 * extension click on fresh automation sessions.
 */
export declare function getChromeRestartCommand(): string;
/**
 * Compute the largest viewport that fits inside `current` at the target aspect ratio.
 * Never increases width or height beyond current values — only shrinks the
 * dimension that's "too large" relative to the target ratio.
 */
export declare function fitToAspectRatio(current: {
    width: number;
    height: number;
}, ratio?: {
    width: number;
    height: number;
}): {
    width: number;
    height: number;
};
export interface StartRecordingOptions {
    /** Target page to record */
    page: Page;
    /** CDP tab session ID (pw-tab-* format) to identify which tab to record */
    sessionId?: string;
    /** Frame rate (default: 30) */
    frameRate?: number;
    /** Video bitrate in bps (default: 2500000 = 2.5 Mbps) */
    videoBitsPerSecond?: number;
    /** Audio bitrate in bps (default: 128000 = 128 kbps) */
    audioBitsPerSecond?: number;
    /** Include audio from tab (default: false) */
    audio?: boolean;
    /** Path to save the video file */
    outputPath: string;
    /** Relay server port (default: 19988) */
    relayPort?: number;
    /** Aspect ratio to fit viewport to before recording (default: { width: 16, height: 9 }).
     *  Set to null to skip viewport resizing. */
    aspectRatio?: {
        width: number;
        height: number;
    } | null;
    /** Max recording duration in ms (default: 15 min = 900000). Auto-stops recording
     *  when exceeded to prevent accidentally filling disk. Set to 0 or Infinity to disable. */
    maxDurationMs?: number;
}
export interface StopRecordingOptions {
    /** Target page that is being recorded */
    page: Page;
    /** CDP tab session ID (pw-tab-* format) to identify which tab to stop recording */
    sessionId?: string;
    /** Relay server port (default: 19988) */
    relayPort?: number;
}
export interface RecordingState {
    isRecording: boolean;
    startedAt?: number;
    tabId?: number;
}
export interface ExecutionTimestamp {
    start: number;
    end: number;
}
interface CreateRecordingApiOptions {
    context: BrowserContext;
    defaultPage: Page;
    relayPort: number;
    ghostCursorController: GhostCursorController;
    onStart: () => void;
    onFinish: () => void;
    getExecutionTimestamps: () => ExecutionTimestamp[];
}
interface StartRecordingWithDefaultsOptions extends Omit<StartRecordingOptions, 'relayPort'> {
}
interface StopRecordingWithDefaultsOptions extends Omit<StopRecordingOptions, 'relayPort'> {
}
interface IsRecordingWithDefaultsOptions {
    page?: Page;
    sessionId?: string;
}
interface CancelRecordingWithDefaultsOptions {
    page?: Page;
    sessionId?: string;
}
export declare function createRecordingApi(options: CreateRecordingApiOptions): {
    start: (opts?: StartRecordingWithDefaultsOptions) => Promise<RecordingState>;
    stop: (opts?: StopRecordingWithDefaultsOptions) => Promise<{
        path: string;
        duration: number;
        size: number;
        executionTimestamps: ExecutionTimestamp[];
    }>;
    isRecording: (opts?: IsRecordingWithDefaultsOptions) => Promise<RecordingState>;
    cancel: (opts?: CancelRecordingWithDefaultsOptions) => Promise<void>;
};
/**
 * Start recording the page.
 * The recording is handled by the extension, so it survives page navigation.
 */
export declare function startRecording(options: StartRecordingOptions): Promise<RecordingState>;
/**
 * Stop recording and save to file.
 * Returns the path to the saved video file.
 */
export declare function stopRecording(options: StopRecordingOptions): Promise<{
    path: string;
    duration: number;
    size: number;
}>;
/**
 * Check if recording is currently active.
 */
export declare function isRecording(options: {
    page: Page;
    sessionId?: string;
    relayPort?: number;
}): Promise<RecordingState>;
export interface StartStreamOptions extends Omit<StartStreamParams, 'sessionId'> {
    /** Target page to stream (defaults to the executor's current page) */
    page?: Page;
    /** CDP tab session ID (pw-tab-*) to identify which tab to stream */
    sessionId?: string;
}
/** Start streaming a tab to one or more RTMP destinations. */
export declare function startStream(options: StartStreamOptions & {
    relayPort?: number;
}): Promise<StartStreamResult & {
    success: true;
}>;
/** Stop an active stream. Closes ffmpeg gracefully and waits for it to exit. */
export declare function stopStream(options: {
    page?: Page;
    sessionId?: string;
    relayPort?: number;
}): Promise<{
    duration: number;
    bytesReceived: number;
}>;
/** Get status and encoder stats for the active stream (if any). */
export declare function streamStatus(options: {
    page?: Page;
    sessionId?: string;
    relayPort?: number;
}): Promise<StreamStatusResult>;
/**
 * Create the `stream` API exposed in the executor sandbox. Resolves the target
 * tab's pw-tab-* sessionId from the page like the recording API does. Unlike
 * recording there is no viewport resize or max-duration timer: streams pick an
 * explicit output resolution (ffmpeg scales) and run indefinitely.
 */
export declare function createStreamApi(options: {
    defaultPage: Page;
    relayPort: number;
}): {
    start: (opts: StartStreamOptions) => Promise<StartStreamResult & {
        success: true;
    }>;
    stop: (opts?: {
        page?: Page;
        sessionId?: string;
    }) => Promise<{
        duration: number;
        bytesReceived: number;
    }>;
    status: (opts?: {
        page?: Page;
        sessionId?: string;
    }) => Promise<StreamStatusResult>;
};
/**
 * Cancel recording without saving.
 */
export declare function cancelRecording(options: {
    page: Page;
    sessionId?: string;
    relayPort?: number;
}): Promise<void>;
export {};
//# sourceMappingURL=screen-recording.d.ts.map