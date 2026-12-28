// Verifies CLI help stays runnable without loading browser-start-only dependencies.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, expect, test } from 'vitest';
const execFileAsync = promisify(execFile);
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const playwriterDir = path.resolve(currentDir, '..');
const viteNodeBinary = path.join(playwriterDir, 'node_modules', '.bin', process.platform === 'win32' ? 'vite-node.cmd' : 'vite-node');
async function runCli(args) {
    return execFileAsync(viteNodeBinary, ['src/cli.ts', ...args], {
        cwd: playwriterDir,
        env: process.env,
    });
}
describe('playwriter cli help', () => {
    test('renders root help without crashing', async () => {
        const { stdout, stderr } = await runCli(['--help']);
        expect(stdout).toContain('playwriter');
        expect(stdout).toContain('serve');
        expect(stderr).toBe('');
    }, 30000);
    test('renders serve help without crashing', async () => {
        const { stdout, stderr } = await runCli(['serve', '--help']);
        expect(stdout).toContain('Start the relay server on this machine');
        expect(stdout).toContain('--replace');
        expect(stderr).toBe('');
    }, 30000);
    test('unknown command exits with code 1', async () => {
        try {
            await runCli(['run']);
            expect.unreachable('should have thrown');
        }
        catch (error) {
            expect(error.code).toBe(1);
            expect(error.stderr).toContain('Unknown command: run');
            expect(error.stderr).toContain('playwriter --help');
        }
    }, 30000);
    test('unknown subcommand exits with code 1', async () => {
        try {
            await runCli(['session', 'nonexistent']);
            expect.unreachable('should have thrown');
        }
        catch (error) {
            expect(error.code).toBe(1);
            expect(error.stdout).toContain('Unknown command: session nonexistent');
            expect(error.stdout).toContain('session new');
        }
    }, 30000);
});
//# sourceMappingURL=cli-help.test.js.map