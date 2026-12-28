import type { BrowserJson, BrowserResponse, ManagedExecution } from './browser-protocol.js';
export declare const MANAGED_EXECUTOR_WORKER_PROTOCOL_VERSION = 1;
export declare const MAX_MANAGED_WORKER_MESSAGE_BYTES: number;
export interface ManagedExecutorWorkerExecuteCommand {
    type: 'execute';
    id: string;
    execution: ManagedExecution;
}
export interface ManagedExecutorWorkerDisposeCommand {
    type: 'dispose';
    id: string;
}
export type ManagedExecutorWorkerCommand = ManagedExecutorWorkerExecuteCommand | ManagedExecutorWorkerDisposeCommand;
export interface ManagedExecutorWorkerReadyMessage {
    type: 'ready';
    protocolVersion: typeof MANAGED_EXECUTOR_WORKER_PROTOCOL_VERSION;
}
export interface ManagedExecutorWorkerResponseMessage {
    type: 'response';
    id: string;
    response: BrowserResponse;
}
export interface ManagedExecutorWorkerDisposedMessage {
    type: 'disposed';
    id: string;
}
export interface ManagedExecutorWorkerErrorMessage {
    type: 'error';
    id?: string;
    error: {
        message: string;
        stack?: string;
    };
}
export type ManagedExecutorWorkerMessage = ManagedExecutorWorkerReadyMessage | ManagedExecutorWorkerResponseMessage | ManagedExecutorWorkerDisposedMessage | ManagedExecutorWorkerErrorMessage;
export type ManagedExecutorWorkerWireMessage = ManagedExecutorWorkerCommand | ManagedExecutorWorkerMessage;
export declare function serializeBrowserJson(value: unknown): BrowserJson;
export declare function truncateString({ value, maxLength }: {
    value: string;
    maxLength: number;
}): string;
export declare function errorMessage(error: unknown): string;
export declare function encodeManagedWorkerMessage(message: ManagedExecutorWorkerWireMessage): string;
export declare function parseManagedWorkerMessage(line: string): ManagedExecutorWorkerMessage | null;
export declare function parseManagedWorkerCommand(line: string): ManagedExecutorWorkerCommand | null;
export declare function splitManagedWorkerLines({ buffer, chunk, }: {
    buffer: string;
    chunk: string;
}): {
    lines: string[];
    remainder: string;
};
//# sourceMappingURL=managed-executor-protocol.d.ts.map