import { afterEach, describe, expect, test } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { startPlayWriterCDPRelayServer } from './cdp-relay.js';
import { makeTestTmpDir, removeTestTmpDir } from './test-tmp.js';
const nullCdpLogger = {
    log() {
        return undefined;
    },
    async flush() { },
    logFilePath: '',
};
const quietLogger = {
    log() { },
    error() { },
};
describe('relay lifecycle and state isolation', () => {
    const servers = [];
    const tempDirs = [];
    function makeTempDir() {
        const dir = makeTestTmpDir('relay-lifecycle-');
        tempDirs.push(dir);
        return dir;
    }
    async function start(options) {
        const server = await startPlayWriterCDPRelayServer({
            cdpLogger: nullCdpLogger,
            logger: quietLogger,
            ...options,
        });
        servers.push(server);
        return server;
    }
    afterEach(async () => {
        await Promise.all(servers.splice(0).map(async (server) => server.close()));
        for (const dir of tempDirs.splice(0))
            removeTestTmpDir(dir);
    });
    test('binds two ephemeral-port relays concurrently and exposes their actual ports', async () => {
        const first = await start({ port: 0, cloudSessionsFilePath: false });
        const second = await start({ port: 0, cloudSessionsFilePath: false });
        expect(first.port).toBeGreaterThan(0);
        expect(second.port).toBeGreaterThan(0);
        expect(first.port).not.toBe(second.port);
        const firstVersion = await fetch(`http://127.0.0.1:${first.port}/version`);
        expect(firstVersion.status).toBe(200);
        await first.close();
        expect((await fetch(`http://127.0.0.1:${second.port}/version`)).status).toBe(200);
    });
    test('an idle relay never deletes a cloud-sessions file it did not write on shutdown', async () => {
        const dir = makeTempDir();
        const cloudFile = path.join(dir, 'cloud-sessions.json');
        const server = await start({ port: 0, cloudSessionsFilePath: cloudFile });
        // Written AFTER startup cleanup: simulates another relay sharing this path.
        const otherState = JSON.stringify([
            { cloudSessionId: 'other-vm', cloudBaseUrl: 'http://127.0.0.1:1', cloudToken: 'tok' },
        ]);
        fs.writeFileSync(cloudFile, otherState);
        await server.close();
        expect(fs.existsSync(cloudFile)).toBe(true);
        expect(fs.readFileSync(cloudFile, 'utf-8')).toBe(otherState);
    });
    test('startup crash-recovery cleanup uses the configured cloud-sessions file, not legacy HOME', async () => {
        const dir = makeTempDir();
        const cloudFile = path.join(dir, 'cloud-sessions.json');
        // Corrupt JSON is removed by cleanup without triggering any network call.
        fs.writeFileSync(cloudFile, '{not json');
        const server = await start({ port: 0, cloudSessionsFilePath: cloudFile });
        expect(fs.existsSync(cloudFile)).toBe(false);
        await server.close();
    });
    test('cloudSessionsFilePath false disables cloud recovery file IO entirely', async () => {
        const server = await start({ port: 0, cloudSessionsFilePath: false });
        const res = await fetch(`http://127.0.0.1:${server.port}/version`);
        expect(res.status).toBe(200);
        await expect(server.close()).resolves.toBeUndefined();
    });
});
//# sourceMappingURL=relay-lifecycle.unit.test.js.map