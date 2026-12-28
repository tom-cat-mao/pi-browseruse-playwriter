/** Build a playwriter.dev/live URL from the exact CDP WebSocket URL.
 *  Passes the full wss endpoint as ?wss= param so the client connects
 *  to the exact host (Browser Use can shard across cdp1, cdp2, etc.). */
export declare function buildLiveUrl(cdpUrl: string, baseUrl?: string): string;
export interface CloudAuth {
    token: string;
    baseUrl: string;
    /** When true, token is an API key sent via x-api-key header instead of Bearer */
    isApiKey?: boolean;
}
export declare function loadCloudAuth(): CloudAuth | null;
export declare function saveCloudAuth(auth: CloudAuth): void;
export interface CloudSessionStatus {
    cloudSessionId: string;
    browserUseSessionId: string;
    index: number;
    createdAt: number;
    status: 'active' | 'stopped';
    cdpUrl: string | null;
    liveUrl: string | null;
    timeoutAt: string;
}
export interface ConnectResult {
    cloudSessionId: string;
    cdpUrl: string | null;
    liveUrl: string | null;
    /** BU VM hard timeout (ISO string from server) */
    timeoutAt?: string;
}
export declare class CloudClient {
    private baseUrl;
    private token;
    private isApiKey;
    constructor(auth: CloudAuth);
    private request;
    getStatus(): Promise<{
        sessions: CloudSessionStatus[];
    }>;
    connect(options: {
        proxyRegion?: string;
        customProxy?: {
            host: string;
            port: number;
            username?: string;
            password?: string;
        };
        /** Cloud browser timeout in minutes (1-240, default 60) */
        timeout?: number;
    }): Promise<ConnectResult>;
    disconnect(cloudSessionId: string): Promise<void>;
    /** Get a single session's status by cloudSessionId (from the status list). */
    getSessionStatus(cloudSessionId: string): Promise<CloudSessionStatus | null>;
}
/** Create a CloudClient from saved auth, or null if not logged in. */
export declare function getCloudClient(): CloudClient | null;
//# sourceMappingURL=cloud-client.d.ts.map