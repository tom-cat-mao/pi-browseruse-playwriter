import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import url from 'node:url';
import { resolveRuntimeScriptSpawnSpec } from './node-entry-launch.js';
const __filename = url.fileURLToPath(import.meta.url);
export function getMcpTransportLaunchSpec(args = []) {
    const currentDirectory = path.dirname(__filename);
    return resolveRuntimeScriptSpawnSpec({
        jsEntryPath: path.resolve(currentDirectory, '../dist/cli.js'),
        tsEntryPath: path.resolve(currentDirectory, './cli.ts'),
        extraArgs: args,
    });
}
export async function createTransport({ args = [], port } = {}) {
    const env = {
        ...process.env,
        DEBUG: 'playwriter:mcp:test',
        DEBUG_COLORS: '0',
        DEBUG_HIDE_DATE: '1',
    };
    if (port) {
        env.PLAYWRITER_PORT = String(port);
    }
    const spec = getMcpTransportLaunchSpec(args);
    const transport = new StdioClientTransport({
        command: spec.command,
        args: spec.args,
        cwd: path.join(path.dirname(__filename), '..'),
        stderr: 'pipe',
        env,
    });
    return {
        transport,
        stderr: transport.stderr,
    };
}
export async function createMCPClient(options) {
    const client = new Client({
        name: options?.clientName ?? 'test',
        version: '1.0.0',
    });
    const { transport, stderr } = await createTransport({ args: options?.args, port: options?.port });
    let stderrBuffer = '';
    stderr?.on('data', (data) => {
        process.stderr.write(data);
        stderrBuffer += data.toString();
    });
    await client.connect(transport);
    await client.ping();
    const cleanup = async () => {
        try {
            await client.close();
        }
        catch (e) {
            console.error('Error during MCP client cleanup:', e);
            // Ignore errors during cleanup
        }
    };
    return {
        client,
        stderr: stderrBuffer,
        cleanup,
    };
}
//# sourceMappingURL=mcp-client.js.map