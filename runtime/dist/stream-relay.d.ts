/**
 * Streaming relay functionality for the CDP relay server.
 *
 * Reuses the recording pipeline (extension chrome.tabCapture + MediaRecorder
 * sends fragmented MP4 chunks over WS) but instead of accumulating chunks in
 * memory like RecordingRelay, pipes each chunk to an ffmpeg child process that
 * re-encodes in real time and pushes to one or more RTMP destinations.
 *
 * IMPORTANT findings baked into this design:
 * - The extension MediaRecorder uses mimeType 'video/mp4' (fragmented MP4,
 *   NOT WebM) with a fixed 1000ms timeslice. fMP4 pipes into `ffmpeg -i pipe:0`
 *   fine because the init segment arrives first and no seeking is needed.
 * - The input is already H.264/AAC but VFR with uncontrolled keyframes, so we
 *   must re-encode to satisfy RTMP platform keyframe rules (X Live: <=3s,
 *   Twitch: 2s recommended). We use a 2s GOP which satisfies both.
 * - No WS protocol changes: streaming reuses startRecording/stopRecording/
 *   recordingData messages, so old extensions keep working.
 * - ffmpeg lives in the relay process, so streams survive CLI exit and run
 *   indefinitely (the 15-min recording auto-stop is client-side only).
 */
import type { StartStreamParams, StartStreamResult, StopStreamParams, StopStreamResult, StreamStatusResult, RecordingDataMessage, RecordingCancelledMessage } from './protocol.js';
export interface StreamFfmpegOptions {
    rtmpUrls: string[];
    width: number;
    height: number;
    fps: number;
    videoBitrateKbps: number;
    audioBitrateKbps: number;
    /** true = use tab audio from the capture; false = inject silent audio track */
    audio: boolean;
    /** x264 preset, only applied for libx264 */
    preset: string;
    /** ffmpeg -c:v value, e.g. libx264 or h264_videotoolbox */
    codec: string;
    /** Keyframe interval in seconds. Default 3 (X Live recommended, also its max).
     *  Twitch recommends 2. */
    keyframeSeconds: number;
}
/**
 * Build the ffmpeg argv for live RTMP streaming. Pure function, exported for
 * snapshot testing.
 *
 * - GOP = keyframeSeconds*fps. Default 3s matches X Live's recommended encoder
 *   settings (and its max). Pass 2 for Twitch's recommendation.
 * - `-tune zerolatency` only for libx264 (hardware encoders reject it)
 * - When audio is disabled we inject anullsrc because X Live rejects streams
 *   without an audio track. `-shortest` makes the infinite silent source stop
 *   when the video input ends.
 * - Multiple destinations use the tee muxer with onfail=ignore so one dead
 *   endpoint doesn't kill the others. tee requires `-flags +global_header`.
 */
export declare function buildStreamFfmpegArgs(options: StreamFfmpegOptions): string[];
/** Escape characters that are special to ffmpeg's tee muxer slave syntax. */
export declare function escapeTeeUrl(url: string): string;
/**
 * Redact the stream key from an RTMP URL for logging/status.
 * RTMP URLs contain secrets (rtmp://host/app/STREAM_KEY) - never log them fully.
 * File paths (used in tests) are returned as-is.
 */
export declare function redactStreamUrl(url: string): string;
/** Parse an ffmpeg progress line like:
 *  `frame=  123 fps= 30 q=28.0 size=1024KiB time=00:00:04.10 bitrate=2045.6kbits/s drop=0 speed=1x` */
export declare function parseFfmpegProgressLine(line: string): {
    fps?: number;
    bitrateKbps?: number;
    droppedFrames?: number;
} | null;
export declare class StreamRelay {
    private activeStreams;
    private lastMetadataTabId;
    /** Error info from the last stream that died unexpectedly, for status reporting */
    private lastStreamError;
    private sendToExtension;
    private isExtensionConnected;
    private logger?;
    constructor(sendToExtension: (params: {
        method: string;
        params?: unknown;
        timeout?: number;
    }) => Promise<unknown>, isExtensionConnected: () => boolean, logger?: {
        log(...args: unknown[]): void;
        error(...args: unknown[]): void;
    });
    /** Handle incoming binary data (capture chunks) from the extension.
     *  Returns true when the chunk belonged to an active stream. */
    handleBinaryData(buffer: Buffer): boolean;
    /** Handle recordingData message from extension. Returns true when it belonged
     *  to an active stream (so cdp-relay can skip logging noise). */
    handleRecordingData(message: RecordingDataMessage): boolean;
    handleRecordingCancelled(message: RecordingCancelledMessage): boolean;
    hasActiveStreamForTab(tabId: number): boolean;
    startStream(params: StartStreamParams): Promise<StartStreamResult>;
    private wireFfmpegHandlers;
    private failStream;
    private findStream;
    stopStream(params: StopStreamParams): Promise<StopStreamResult>;
    streamStatus(params: {
        sessionId?: string;
    }): StreamStatusResult;
    /** Kill all active streams (extension disconnected, relay shutting down). */
    destroyAll(reason: string): void;
    get hasActiveStreams(): boolean;
}
//# sourceMappingURL=stream-relay.d.ts.map