import { spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTestTmpDir, removeTestTmpDir } from './test-tmp.js';
const playwriterDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const viteNodeBinary = path.join(playwriterDir, 'node_modules', '.bin', process.platform === 'win32' ? 'vite-node.cmd' : 'vite-node');
const spawnedChildren = [];
const tempDirs = [];
function createChildEnv({ port, dir }) {
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
        if (key.startsWith('PI_BROWSER_') || key.startsWith('PLAYWRITER_')) {
            delete env[key];
        }
    }
    env.PLAYWRITER_PORT = String(port);
    env.PLAYWRITER_HOST = '127.0.0.1';
    env.PLAYWRITER_TOKEN = '';
    env.PLAYWRITER_LOG_FILE_PATH = path.join(dir, 'relay-server.log');
    env.PLAYWRITER_CDP_LOG_FILE_PATH = path.join(dir, 'cdp.jsonl');
    return env;
}
function runRelayServerChild(env) {
    let stderrText = '';
    const child = spawn(viteNodeBinary, ['--script', 'src/start-relay-server.ts'], {
        cwd: playwriterDir,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout?.on('data', () => {
        // Drain stdout so a verbose startup cannot fill the pipe buffer.
    });
    child.stderr?.on('data', (chunk) => {
        stderrText += chunk.toString('utf8');
    });
    spawnedChildren.push(child);
    return { child, stderr: () => stderrText };
}
async function waitForChildExit(child, timeoutMs) {
    return await new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            settled = true;
            reject(new Error(`Relay server child did not exit within ${timeoutMs}ms`));
        }, timeoutMs);
        child.once('error', (error) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            reject(error);
        });
        child.once('exit', (code) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            resolve(code);
        });
    });
}
async function closeHttpServer(server) {
    if (!server.listening) {
        return;
    }
    await new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
    });
}
afterEach(async () => {
    for (const child of spawnedChildren.splice(0)) {
        if (child.exitCode === null && child.signalCode === null) {
            child.kill('SIGKILL');
            await new Promise((resolve) => {
                child.once('exit', () => {
                    resolve();
                });
            });
        }
    }
    for (const dir of tempDirs.splice(0)) {
        removeTestTmpDir(dir);
    }
});
describe('start-relay-server process entry', () => {
    it('exits non-zero on a port occupied by a non-relay and leaves the owner listening', async () => {
        const dir = makeTestTmpDir('relay-entry-occupied-');
        tempDirs.push(dir);
        const server = http.createServer((req, res) => {
            res.statusCode = 404;
            res.end('not a playwriter relay');
        });
        await new Promise((resolve, reject) => {
            server.once('error', reject);
            server.listen(0, '127.0.0.1', () => {
                resolve();
            });
        });
        try {
            const address = server.address();
            if (!address || typeof address === 'string') {
                throw new Error('Fixture server failed to bind an ephemeral port');
            }
            const { port } = address;
            const { child, stderr } = runRelayServerChild(createChildEnv({ port, dir }));
            const code = await waitForChildExit(child, 5000);
            expect(code, stderr()).not.toBe(0);
            expect(server.listening).toBe(true);
            const response = await fetch(`http://127.0.0.1:${port}/version`);
            expect(response.status).toBe(404);
        }
        finally {
            await closeHttpServer(server);
        }
    }, 15000);
    it('exits 1 with stderr output when startup rejects outside EADDRINUSE', async () => {
        const dir = makeTestTmpDir('relay-entry-reject-');
        tempDirs.push(dir);
        const { child, stderr } = runRelayServerChild(createChildEnv({ port: 70000, dir }));
        const code = await waitForChildExit(child, 5000);
        expect(code).toBe(1);
        expect(stderr()).toContain('Failed to start CDP relay server');
    }, 15000);
});
//# sourceMappingURL=start-relay-server.integration.test.js.map