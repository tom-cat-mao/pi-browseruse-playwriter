export type CdpLogEntry = {
    timestamp: string;
    direction: 'from-playwright' | 'to-playwright' | 'from-extension' | 'to-extension';
    clientId?: string;
    source?: 'extension' | 'server';
    message: unknown;
};
export type CdpLogger = {
    log(entry: CdpLogEntry): void;
    /** Wait for all pending writes (and any in-flight rotation) to complete */
    flush(): Promise<void>;
    logFilePath: string;
};
type CdpLoggerOptions = {
    logFilePath?: string;
    maxStringLength?: number;
    maxEntries?: number;
    maxBufferedLines?: number;
};
/**
 * JSONL logger for raw CDP traffic. Like the relay file logger this is
 * best-effort: append/rotation failures are swallowed so a broken or full disk
 * cannot poison the write queue or crash the relay, and the in-memory buffer
 * is bounded. Kept file grows to at most `maxEntries` lines before rotating to
 * the most recent half.
 */
export declare function createCdpLogger({ logFilePath, maxStringLength, maxEntries, maxBufferedLines, }?: CdpLoggerOptions): CdpLogger;
export {};
//# sourceMappingURL=cdp-log.d.ts.map