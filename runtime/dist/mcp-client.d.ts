import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { Stream } from 'node:stream';
export interface CreateTransportOptions {
    clientName?: string;
    port?: number;
    args?: string[];
}
export declare function getMcpTransportLaunchSpec(args?: string[]): {
    command: string;
    args: string[];
};
export declare function createTransport({ args, port }?: {
    args?: string[];
    port?: number;
}): Promise<{
    transport: Transport;
    stderr: Stream | null;
}>;
export declare function createMCPClient(options?: CreateTransportOptions): Promise<{
    client: Client;
    stderr: string;
    cleanup: () => Promise<void>;
}>;
//# sourceMappingURL=mcp-client.d.ts.map