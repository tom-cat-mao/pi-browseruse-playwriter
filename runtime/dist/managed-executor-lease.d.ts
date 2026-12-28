import type { ProtocolMapping } from 'devtools-protocol/types/protocol-mapping.js';
import type { ICDPSession } from './cdp-session.js';
export declare class ManagedExecutionLease {
    private active;
    isActive(): boolean;
    assertActive(): void;
    release(): void;
}
export declare class ManagedTimerScope {
    private readonly lease;
    private readonly timeouts;
    private readonly intervals;
    constructor(lease: ManagedExecutionLease);
    setTimeout(handler: unknown, delay?: number): ReturnType<typeof setTimeout>;
    clearTimeout(timer: ReturnType<typeof setTimeout>): void;
    setInterval(handler: unknown, delay?: number): ReturnType<typeof setInterval>;
    clearInterval(timer: ReturnType<typeof setInterval>): void;
    dispose(): void;
}
export declare class LeasedCDPSession implements ICDPSession {
    private readonly session;
    private readonly lease;
    private readonly subscriptions;
    constructor({ session, lease }: {
        session: ICDPSession;
        lease: ManagedExecutionLease;
    });
    send<K extends keyof ProtocolMapping.Commands>(method: K, params?: ProtocolMapping.Commands[K]['paramsType'][0], sessionId?: string | null): Promise<ProtocolMapping.Commands[K]['returnType']>;
    on<K extends keyof ProtocolMapping.Events>(event: K, callback: (params: ProtocolMapping.Events[K][0]) => void): this;
    off<K extends keyof ProtocolMapping.Events>(event: K, callback: (params: ProtocolMapping.Events[K][0]) => void): this;
    detach(): Promise<void>;
    dispose(): void;
}
//# sourceMappingURL=managed-executor-lease.d.ts.map