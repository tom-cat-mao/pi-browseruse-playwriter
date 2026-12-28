export type Logger = {
    log(...args: unknown[]): Promise<void>;
    error(...args: unknown[]): Promise<void>;
    /** Flush buffered log lines to disk (call before process.exit) */
    flush(): Promise<void>;
    logFilePath: string;
};
type FileLoggerOptions = {
    logFilePath?: string;
    maxBufferedLines?: number;
    maxFileBytes?: number;
};
/**
 * File logger for the relay server. Logging is best-effort observability: a
 * failing or slow log file must never poison the write queue or bring the
 * relay down, so every filesystem error is swallowed and the queue itself is
 * built from operations that never reject. The in-memory buffer is bounded,
 * dropping the oldest lines under sustained backpressure, and the file is
 * rotated in place once it grows past a byte budget.
 */
export declare function createFileLogger({ logFilePath, maxBufferedLines, maxFileBytes }?: FileLoggerOptions): Logger;
export {};
//# sourceMappingURL=create-logger.d.ts.map