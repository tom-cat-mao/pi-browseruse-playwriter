import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
const worktreeTmpDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'tmp');
/** Temp dirs for tests always live inside the worktree ./tmp directory. */
export function makeTestTmpDir(prefix) {
    fs.mkdirSync(worktreeTmpDir, { recursive: true });
    return fs.mkdtempSync(path.join(worktreeTmpDir, `${prefix}-`));
}
export function removeTestTmpDir(dir) {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
//# sourceMappingURL=test-tmp.js.map