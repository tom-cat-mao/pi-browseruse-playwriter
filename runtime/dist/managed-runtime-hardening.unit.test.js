import net from 'node:net';
import { describe, expect, it } from 'vitest';
import { MANAGED_DEFAULT_TIMEOUT_MS, MANAGED_MAX_TIMEOUT_MS, } from './browser-protocol.js';
import { FIREFOX_EXECUTOR_PROTOCOL_VERSION } from './firefox-executor-protocol.js';
import { validateFirefoxExecutionTimeout } from './firefox-executor-pool.js';
import { validateManagedExecutionTimeout } from './managed-executor-pool.js';
import { MANAGED_EXECUTOR_WORKER_PROTOCOL_VERSION, MAX_MANAGED_WORKER_MESSAGE_BYTES, } from './managed-executor-protocol.js';
import { MANAGED_DEFAULT_TIMEOUT_MS as RELAY_DEFAULT_TIMEOUT_MS, MANAGED_MAX_TIMEOUT_MS as RELAY_MAX_TIMEOUT_MS, buildManagedCdpUrl, } from './managed-relay.js';
import { startServer } from './start-relay-server.js';
import { relayRequiresToken } from './utils.js';
async function getFreePort() {
    return await new Promise((resolve, reject) => {
        const server = net.createServer();
        server.on('error', reject);
        server.listen(0, '127.0.0.1', () => {
            const address = server.address();
            if (!address || typeof address === 'string') {
                server.close(() => {
                    reject(new Error('Failed to allocate a free port'));
                });
                return;
            }
            server.close(() => {
                resolve(address.port);
            });
        });
    });
}
async function expectPortAvailable(port) {
    await new Promise((resolve, reject) => {
        const server = net.createServer();
        server.on('error', reject);
        server.listen(port, '0.0.0.0', () => {
            server.close((error) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve();
            });
        });
    });
}
describe('buildManagedCdpUrl', () => {
    it('builds bracketed IPv6 CDP URLs while preserving query parameters', () => {
        const params = new URLSearchParams({
            extensionId: 'eeklahpecooapnailfaebkjjembkjhhg',
            browserSessionId: 'session-1',
            profileId: 'profile-1',
            browserEpoch: 'epoch-1',
            connectionEpoch: 'conn-1',
            token: 'secret token',
        });
        const cdpUrl = buildManagedCdpUrl({ host: '::1', port: 21891, clientId: 'managed-test', params });
        const parsed = new URL(cdpUrl);
        expect(cdpUrl.startsWith('ws://[::1]:21891/cdp/managed-test?')).toBe(true);
        expect(parsed.protocol).toBe('ws:');
        expect(parsed.hostname).toBe('[::1]');
        expect(parsed.port).toBe('21891');
        for (const [key, value] of params) {
            expect(parsed.searchParams.get(key)).toBe(value);
        }
    });
    it('normalizes wildcard, bracketed IPv6, and http URL hosts', () => {
        for (const host of ['0.0.0.0', '::', '[::]', '0:0:0:0:0:0:0:0']) {
            const cdpUrl = buildManagedCdpUrl({
                host,
                port: 21892,
                clientId: 'c',
                params: new URLSearchParams({ browserSessionId: 's' }),
            });
            const parsed = new URL(cdpUrl);
            expect(parsed.hostname).toBe('127.0.0.1');
            expect(parsed.port).toBe('21892');
            expect(parsed.searchParams.get('browserSessionId')).toBe('s');
        }
        expect(buildManagedCdpUrl({ host: '[::1]', port: 21893, clientId: 'c', params: new URLSearchParams() })).toMatch(/^ws:\/\/\[::1\]:21893\/cdp\/c\?/);
        const fromUrl = buildManagedCdpUrl({
            host: 'http://[::1]:21894',
            port: 21894,
            clientId: 'c',
            params: new URLSearchParams({ token: 't' }),
        });
        expect(fromUrl.startsWith('ws://[::1]:21894/cdp/c?')).toBe(true);
        expect(new URL(fromUrl).searchParams.get('token')).toBe('t');
        const urlWithoutExplicitPort = buildManagedCdpUrl({
            host: 'http://[::1]',
            port: 21895,
            clientId: 'c',
            params: new URLSearchParams(),
        });
        expect(new URL(urlWithoutExplicitPort).port).toBe('21895');
    });
    it('rejects conflicting URL and runtime ports', () => {
        expect(() => {
            buildManagedCdpUrl({ host: 'http://127.0.0.1:21901', port: 21902, clientId: 'c', params: new URLSearchParams() });
        }).toThrow(/conflicts/);
    });
});
describe('relayRequiresToken', () => {
    it('does not require a token for loopback hosts', () => {
        for (const host of ['127.0.0.1', '127.42.1.9', 'localhost', '::1', '[::1]', 'http://127.0.0.1:21000']) {
            expect(relayRequiresToken({ host })).toBe(false);
        }
    });
    it('requires a non-empty token for any non-loopback host', () => {
        for (const host of ['0.0.0.0', '::', '[::]', '192.168.1.10', '10.0.0.1', '127.evil.com']) {
            expect(relayRequiresToken({ host })).toBe(true);
            expect(relayRequiresToken({ host, token: '' })).toBe(true);
            expect(relayRequiresToken({ host, token: 'secret' })).toBe(false);
        }
    });
});
describe('startServer token guard', () => {
    it('rejects a non-loopback bind without a token before listening', async () => {
        const port = await getFreePort();
        const previousToken = process.env.PLAYWRITER_TOKEN;
        delete process.env.PLAYWRITER_TOKEN;
        try {
            await expect(startServer({ host: '0.0.0.0', port })).rejects.toThrow(/token/i);
        }
        finally {
            if (previousToken !== undefined) {
                process.env.PLAYWRITER_TOKEN = previousToken;
            }
        }
        await expectPortAvailable(port);
    });
});
describe('executor timeout and protocol constants', () => {
    it('uses a single source for managed timeouts and message byte budgets', () => {
        expect(MANAGED_DEFAULT_TIMEOUT_MS).toBe(30_000);
        expect(MANAGED_MAX_TIMEOUT_MS).toBe(120_000);
        expect(RELAY_DEFAULT_TIMEOUT_MS).toBe(MANAGED_DEFAULT_TIMEOUT_MS);
        expect(RELAY_MAX_TIMEOUT_MS).toBe(MANAGED_MAX_TIMEOUT_MS);
        expect(MAX_MANAGED_WORKER_MESSAGE_BYTES).toBe(8 * 1024 * 1024);
        expect(MANAGED_EXECUTOR_WORKER_PROTOCOL_VERSION).toBe(1);
        expect(FIREFOX_EXECUTOR_PROTOCOL_VERSION).toBe(1);
    });
    it('applies identical timeout bounds in both pools', () => {
        for (const timeoutMs of [1, 120_000]) {
            expect(validateManagedExecutionTimeout({ timeoutMs })).toEqual({ ok: true, timeoutMs });
            expect(validateFirefoxExecutionTimeout({ timeoutMs })).toBeNull();
        }
        expect(validateManagedExecutionTimeout({ timeoutMs: 120_001 }).ok).toBe(false);
        expect(validateFirefoxExecutionTimeout({ timeoutMs: 120_001 })).toMatch(/120000/);
    });
});
//# sourceMappingURL=managed-runtime-hardening.unit.test.js.map