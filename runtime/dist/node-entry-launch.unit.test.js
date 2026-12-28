import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { getMcpTransportLaunchSpec } from './mcp-client.js';
import { resolveNodeEntrySpawnSpec, resolveRuntimeScriptSpawnSpec } from './node-entry-launch.js';
const tempDirectories = [];
function makeTempDir() {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'node-entry-launch-'));
    tempDirectories.push(directory);
    return directory;
}
afterEach(() => {
    while (tempDirectories.length > 0) {
        const directory = tempDirectories.pop();
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
describe('resolveNodeEntrySpawnSpec', () => {
    it('runs .js entries with process.execPath and places extraArgs after the entry path', () => {
        const directory = makeTempDir();
        const entryPath = path.join(directory, 'script.js');
        fs.writeFileSync(entryPath, '');
        const spec = resolveNodeEntrySpawnSpec({ entryPath, extraArgs: ['--host', '127.0.0.1'] });
        expect(spec).toEqual({
            command: process.execPath,
            args: [entryPath, '--host', '127.0.0.1'],
        });
    });
    it('runs .ts entries via tsx cli.mjs with process.execPath and business args after the entry', () => {
        const directory = makeTempDir();
        const entryPath = path.join(directory, 'script.ts');
        fs.writeFileSync(entryPath, '');
        const spec = resolveNodeEntrySpawnSpec({ entryPath, extraArgs: ['--token', 'secret-token'] });
        expect(spec.command).toBe(process.execPath);
        expect(spec.args[0]).toMatch(/cli\.mjs$/);
        expect(fs.existsSync(spec.args[0])).toBe(true);
        expect(spec.args[1]).toBe(entryPath);
        expect(spec.args.slice(2)).toEqual(['--token', 'secret-token']);
    });
    it('treats .mts and .cts as TypeScript entries', () => {
        const directory = makeTempDir();
        for (const fileName of ['script.mts', 'script.cts']) {
            const entryPath = path.join(directory, fileName);
            fs.writeFileSync(entryPath, '');
            const spec = resolveNodeEntrySpawnSpec({ entryPath });
            expect(spec.command).toBe(process.execPath);
            expect(spec.args[0]).toMatch(/cli\.mjs$/);
            expect(spec.args[1]).toBe(entryPath);
        }
    });
});
describe('resolveRuntimeScriptSpawnSpec', () => {
    it('prefers an existing compiled JS entry over the TS source', () => {
        const directory = makeTempDir();
        const jsEntryPath = path.join(directory, 'cli.js');
        const tsEntryPath = path.join(directory, 'cli.ts');
        fs.writeFileSync(jsEntryPath, '');
        fs.writeFileSync(tsEntryPath, '');
        const spec = resolveRuntimeScriptSpawnSpec({ jsEntryPath, tsEntryPath, extraArgs: ['--help'] });
        expect(spec).toEqual({ command: process.execPath, args: [jsEntryPath, '--help'] });
    });
    it('falls back to the TS entry with process.execPath when JS is missing', () => {
        const directory = makeTempDir();
        const jsEntryPath = path.join(directory, 'missing.js');
        const tsEntryPath = path.join(directory, 'cli.ts');
        fs.writeFileSync(tsEntryPath, '');
        const spec = resolveRuntimeScriptSpawnSpec({ jsEntryPath, tsEntryPath, extraArgs: ['--port', '1234'] });
        expect(spec.command).toBe(process.execPath);
        expect(spec.args[0]).toMatch(/cli\.mjs$/);
        expect(spec.args[1]).toBe(tsEntryPath);
        expect(spec.args.slice(2)).toEqual(['--port', '1234']);
    });
});
describe('getMcpTransportLaunchSpec', () => {
    it('launches cli.js or cli.ts through process.execPath without pnpm or vite-node', () => {
        const businessArgs = ['--host', '127.0.0.1', '--token', 'abc123'];
        const spec = getMcpTransportLaunchSpec(businessArgs);
        expect(spec.command).toBe(process.execPath);
        expect(spec.args).not.toContain('vite-node');
        expect(spec.args).not.toContain('pnpm');
        const entryArg = spec.args[0].endsWith('cli.mjs') ? spec.args[1] : spec.args[0];
        expect(path.basename(entryArg)).toMatch(/^cli\.(js|ts)$/);
        expect(fs.existsSync(entryArg)).toBe(true);
        expect(spec.args.slice(-businessArgs.length)).toEqual(businessArgs);
    });
    it('resolves to the compiled dist/cli.js when it exists', () => {
        const distCliPath = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../dist/cli.js');
        if (!fs.existsSync(distCliPath)) {
            return;
        }
        const spec = getMcpTransportLaunchSpec(['--port', '4321']);
        expect(spec).toEqual({
            command: process.execPath,
            args: [distCliPath, '--port', '4321'],
        });
    });
});
//# sourceMappingURL=node-entry-launch.unit.test.js.map