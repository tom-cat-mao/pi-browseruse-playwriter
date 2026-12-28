/**
 * Screen recording utility for playwriter using chrome.tabCapture.
 * Recording happens in the extension context, so it survives page navigation.
 *
 * This module communicates with the relay server which forwards commands to the extension.
 * sessionId (pw-tab-* format) is used to identify which tab to record.
 */
import os from 'node:os';
import path from 'node:path';
import { shouldUseHeadlessByDefault } from './browser-config.js';
/**
 * Build headers for the relay's privileged /recording/* HTTP endpoints.
 * Reads PLAYWRITER_TOKEN from env so in-process callers (executor running
 * inside `playwriter serve --token …`) authenticate against their own relay.
 * The `serve` command sets the env var at startup.
 */
function recordingHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = process.env.PLAYWRITER_TOKEN;
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}
/**
 * Generate a CLI command that starts a managed Playwriter browser with the
 * bundled extension preloaded. This enables screen recording without a manual
 * extension click on fresh automation sessions.
 */
export function getChromeRestartCommand() {
    const headlessFlag = shouldUseHeadlessByDefault({ platform: os.platform() }) ? ' --headless' : '';
    return `playwriter browser start${headlessFlag}`;
}
const DEFAULT_ASPECT_RATIO = { width: 16, height: 9 };
/** Default max recording duration: 15 minutes in milliseconds */
const DEFAULT_MAX_DURATION_MS = 15 * 60 * 1000;
/**
 * Compute the largest viewport that fits inside `current` at the target aspect ratio.
 * Never increases width or height beyond current values — only shrinks the
 * dimension that's "too large" relative to the target ratio.
 */
export function fitToAspectRatio(current, ratio = DEFAULT_ASPECT_RATIO) {
    const targetRatio = ratio.width / ratio.height;
    const currentRatio = current.width / current.height;
    if (currentRatio > targetRatio) {
        // Too wide — keep height, shrink width
        return { width: Math.round(current.height * targetRatio), height: current.height };
    }
    // Too tall (or already exact) — keep width, shrink height
    return { width: current.width, height: Math.round(current.width / targetRatio) };
}
/**
 * Check if an error is related to missing activeTab permission for recording.
 */
function isActiveTabPermissionError(error) {
    return (error.includes('Extension has not been invoked') ||
        error.includes('activeTab') ||
        error.includes('enable recording'));
}
function resolveRecordingTargetPage(options) {
    return options.ghostCursorController.resolveRecordingTargetPage({
        context: options.context,
        defaultPage: options.defaultPage,
        target: options.target,
    });
}
function withRecordingDefaults(options) {
    const { relayPort, defaultPage, fn } = options;
    return async (input = {}) => {
        const targetPage = input.page || defaultPage;
        const sessionId = input.sessionId || targetPage.sessionId() || undefined;
        return fn({ page: targetPage, sessionId, relayPort, ...input });
    };
}
export function createRecordingApi(options) {
    const { context, defaultPage, relayPort, ghostCursorController, onStart, onFinish, getExecutionTimestamps } = options;
    // Stores the original viewport before aspect-ratio resize so we can restore on stop/cancel
    let preRecordingViewport = null;
    // Auto-stop timer to prevent unbounded recordings
    let maxDurationTimer = null;
    const startWithDefaults = withRecordingDefaults({
        relayPort,
        defaultPage,
        fn: startRecording,
    });
    const stopWithDefaults = withRecordingDefaults({
        relayPort,
        defaultPage,
        fn: stopRecording,
    });
    const isRecordingWithDefaults = async (opts = {}) => {
        const targetPage = opts.page || defaultPage;
        const sessionId = opts.sessionId || targetPage.sessionId() || undefined;
        return isRecording({ page: targetPage, sessionId, relayPort });
    };
    const cancelWithDefaults = async (opts = {}) => {
        const targetPage = opts.page || defaultPage;
        const sessionId = opts.sessionId || targetPage.sessionId() || undefined;
        await cancelRecording({ page: targetPage, sessionId, relayPort });
    };
    const start = async (opts) => {
        const targetPage = resolveRecordingTargetPage({ context, defaultPage, ghostCursorController, target: opts });
        // Resize viewport to target aspect ratio (default 16:9) before recording.
        // Only shrinks — never increases width or height beyond current values.
        const aspectRatio = opts?.aspectRatio === undefined ? DEFAULT_ASPECT_RATIO : opts.aspectRatio;
        if (aspectRatio) {
            const current = targetPage.viewportSize();
            if (current) {
                const fitted = fitToAspectRatio(current, aspectRatio);
                if (fitted.width !== current.width || fitted.height !== current.height) {
                    preRecordingViewport = current;
                    await targetPage.setViewportSize(fitted);
                }
            }
        }
        const result = await startWithDefaults(opts);
        onStart();
        // Schedule auto-stop to prevent unbounded recordings filling disk.
        // Default 15 min. Set maxDurationMs to 0 or Infinity to disable.
        const maxMs = opts?.maxDurationMs ?? DEFAULT_MAX_DURATION_MS;
        if (maxMs > 0 && maxMs < Infinity) {
            maxDurationTimer = setTimeout(() => {
                maxDurationTimer = null;
                stop(opts ? { page: opts.page, sessionId: opts.sessionId } : undefined).catch(() => { });
            }, maxMs);
        }
        return result;
    };
    const clearMaxDurationTimer = () => {
        if (maxDurationTimer) {
            clearTimeout(maxDurationTimer);
            maxDurationTimer = null;
        }
    };
    const restoreViewport = async (targetPage) => {
        if (!preRecordingViewport) {
            return;
        }
        const saved = preRecordingViewport;
        preRecordingViewport = null;
        await targetPage.setViewportSize(saved);
    };
    const stop = async (opts) => {
        clearMaxDurationTimer();
        const targetPage = resolveRecordingTargetPage({ context, defaultPage, ghostCursorController, target: opts });
        const result = await stopWithDefaults(opts);
        const executionTimestamps = [...getExecutionTimestamps()];
        onFinish();
        await restoreViewport(targetPage);
        return { ...result, executionTimestamps };
    };
    const cancel = async (opts) => {
        clearMaxDurationTimer();
        const targetPage = resolveRecordingTargetPage({ context, defaultPage, ghostCursorController, target: opts });
        await cancelWithDefaults(opts);
        onFinish();
        await restoreViewport(targetPage);
    };
    return {
        start,
        stop,
        isRecording: isRecordingWithDefaults,
        cancel,
    };
}
/**
 * Start recording the page.
 * The recording is handled by the extension, so it survives page navigation.
 */
export async function startRecording(options) {
    const { sessionId, frameRate = 30, videoBitsPerSecond = 2500000, audioBitsPerSecond = 128000, audio = false, outputPath, relayPort = 19988, } = options;
    // Resolve relative paths to absolute using the caller's cwd.
    // The relay server may have a different cwd, so we must resolve here.
    const absoluteOutputPath = path.resolve(outputPath);
    const response = await fetch(`http://127.0.0.1:${relayPort}/recording/start`, {
        method: 'POST',
        headers: recordingHeaders(),
        body: JSON.stringify({
            sessionId,
            frameRate,
            videoBitsPerSecond,
            audioBitsPerSecond,
            audio,
            outputPath: absoluteOutputPath,
        }),
    });
    const result = (await response.json());
    if (!result.success) {
        const errorMsg = result.error || 'Unknown error';
        // If the error is about missing activeTab permission, provide helpful guidance
        if (isActiveTabPermissionError(errorMsg)) {
            const restartCmd = getChromeRestartCommand();
            throw new Error(`Failed to start recording: ${errorMsg}\n\n` +
                `For automated recording, start a managed Playwriter browser with the bundled extension loaded:\n\n` +
                `  ${restartCmd}\n\n` +
                `Or click the Playwriter extension icon on the tab once to grant permission.`);
        }
        throw new Error(`Failed to start recording: ${errorMsg}`);
    }
    return {
        isRecording: true,
        startedAt: result.startedAt,
        tabId: result.tabId,
    };
}
/**
 * Stop recording and save to file.
 * Returns the path to the saved video file.
 */
export async function stopRecording(options) {
    const { sessionId, relayPort = 19988 } = options;
    const response = await fetch(`http://127.0.0.1:${relayPort}/recording/stop`, {
        method: 'POST',
        headers: recordingHeaders(),
        body: JSON.stringify({ sessionId }),
    });
    const result = (await response.json());
    if (!result.success) {
        throw new Error(`Failed to stop recording: ${result.error}`);
    }
    return { path: result.path, duration: result.duration, size: result.size };
}
/**
 * Check if recording is currently active.
 */
export async function isRecording(options) {
    const { sessionId, relayPort = 19988 } = options;
    const url = new URL(`http://127.0.0.1:${relayPort}/recording/status`);
    if (sessionId) {
        url.searchParams.set('sessionId', sessionId);
    }
    // GET request — only the Authorization header matters here
    const response = await fetch(url.toString(), { headers: recordingHeaders() });
    const result = (await response.json());
    return { isRecording: result.isRecording, startedAt: result.startedAt, tabId: result.tabId };
}
/** Start streaming a tab to one or more RTMP destinations. */
export async function startStream(options) {
    const { page: _page, relayPort = 19988, ...params } = options;
    const response = await fetch(`http://127.0.0.1:${relayPort}/stream/start`, {
        method: 'POST',
        headers: recordingHeaders(),
        body: JSON.stringify(params),
    });
    const result = (await response.json());
    if (!result.success) {
        const errorMsg = result.error || 'Unknown error';
        if (isActiveTabPermissionError(errorMsg)) {
            const restartCmd = getChromeRestartCommand();
            throw new Error(`Failed to start stream: ${errorMsg}\n\n` +
                `For automated streaming, start a managed Playwriter browser with the bundled extension loaded:\n\n` +
                `  ${restartCmd}\n\n` +
                `Or click the Playwriter extension icon on the tab once to grant permission.`);
        }
        throw new Error(`Failed to start stream: ${errorMsg}`);
    }
    return result;
}
/** Stop an active stream. Closes ffmpeg gracefully and waits for it to exit. */
export async function stopStream(options) {
    const { sessionId, relayPort = 19988 } = options;
    const response = await fetch(`http://127.0.0.1:${relayPort}/stream/stop`, {
        method: 'POST',
        headers: recordingHeaders(),
        body: JSON.stringify({ sessionId }),
    });
    const result = (await response.json());
    if (!result.success) {
        throw new Error(`Failed to stop stream: ${result.error}`);
    }
    return { duration: result.duration, bytesReceived: result.bytesReceived };
}
/** Get status and encoder stats for the active stream (if any). */
export async function streamStatus(options) {
    const { sessionId, relayPort = 19988 } = options;
    const url = new URL(`http://127.0.0.1:${relayPort}/stream/status`);
    if (sessionId) {
        url.searchParams.set('sessionId', sessionId);
    }
    const response = await fetch(url.toString(), { headers: recordingHeaders() });
    return (await response.json());
}
/**
 * Create the `stream` API exposed in the executor sandbox. Resolves the target
 * tab's pw-tab-* sessionId from the page like the recording API does. Unlike
 * recording there is no viewport resize or max-duration timer: streams pick an
 * explicit output resolution (ffmpeg scales) and run indefinitely.
 */
export function createStreamApi(options) {
    const { defaultPage, relayPort } = options;
    const resolveSessionId = (opts) => {
        const targetPage = opts?.page || defaultPage;
        return opts?.sessionId || targetPage.sessionId() || undefined;
    };
    return {
        start: async (opts) => {
            return startStream({ ...opts, sessionId: resolveSessionId(opts), relayPort });
        },
        stop: async (opts = {}) => {
            return stopStream({ ...opts, sessionId: resolveSessionId(opts), relayPort });
        },
        status: async (opts = {}) => {
            return streamStatus({ ...opts, sessionId: resolveSessionId(opts), relayPort });
        },
    };
}
/**
 * Cancel recording without saving.
 */
export async function cancelRecording(options) {
    const { sessionId, relayPort = 19988 } = options;
    const response = await fetch(`http://127.0.0.1:${relayPort}/recording/cancel`, {
        method: 'POST',
        headers: recordingHeaders(),
        body: JSON.stringify({ sessionId }),
    });
    const result = (await response.json());
    if (!result.success) {
        throw new Error(`Failed to cancel recording: ${result.error}`);
    }
}
//# sourceMappingURL=screen-recording.js.map