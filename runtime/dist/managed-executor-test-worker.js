import fs from 'node:fs';
import path from 'node:path';
import { encodeManagedWorkerMessage, parseManagedWorkerCommand, splitManagedWorkerLines, } from './managed-executor-protocol.js';
process.on('exit', () => {
    fs.writeFileSync(path.join(process.cwd(), `worker-exit-${process.pid}.txt`), 'exited');
});
function writeMessage(message) {
    process.stdout.write(encodeManagedWorkerMessage(message));
}
function commandPath({ cwd, name }) {
    return path.join(cwd ?? process.cwd(), name);
}
async function handleCommand(command) {
    if (command.type === 'dispose') {
        writeMessage({ type: 'disposed', id: command.id });
        process.stdout.end(() => {
            process.exit(0);
        });
        return;
    }
    const request = command.execution.request;
    if (request.operation.kind !== 'page.execute') {
        writeMessage({
            type: 'response',
            id: command.id,
            response: failureResponse({ requestId: request.requestId, message: 'fixture only handles page.execute' }),
        });
        return;
    }
    if (request.operation.code === 'silent-startup') {
        fs.writeFileSync(commandPath({ cwd: request.cwd, name: 'silent-started.txt' }), String(process.pid));
        setTimeout(() => {
            fs.writeFileSync(commandPath({ cwd: request.cwd, name: 'silent-late.txt' }), String(process.pid));
        }, 120);
        return;
    }
    if (request.operation.code === 'delayed-80') {
        fs.writeFileSync(commandPath({ cwd: request.cwd, name: 'dispatched.txt' }), String(process.pid));
        setTimeout(() => {
            fs.writeFileSync(commandPath({ cwd: request.cwd, name: 'late.txt' }), String(process.pid));
            writeMessage({
                type: 'response',
                id: command.id,
                response: successResponse({ requestId: request.requestId, pid: process.pid }),
            });
        }, 80);
        return;
    }
    if (request.operation.code === 'malformed-response') {
        process.stderr.write('fixture diagnostic '.repeat(10_000));
        process.stdout.write(`${'x'.repeat(8 * 1024 * 1024 + 1)}\n`);
        return;
    }
    if (request.operation.code === 'stdin-broken') {
        process.stdin.on('error', () => { });
        process.stdin.destroy(new Error('fixture stdin broken'));
        setTimeout(() => {
            process.exit(0);
        }, 20);
        return;
    }
    if (request.operation.code === 'stderr-burst') {
        process.stderr.write('fixture diagnostic '.repeat(10_000));
    }
    writeMessage({
        type: 'response',
        id: command.id,
        response: successResponse({ requestId: request.requestId, pid: process.pid }),
    });
}
function successResponse({ requestId, pid }) {
    return {
        requestId,
        ok: true,
        data: { value: { pid } },
    };
}
function failureResponse({ requestId, message }) {
    return {
        requestId,
        ok: false,
        error: { code: 'execution-failed', message, outcome: 'not-started' },
    };
}
async function main() {
    writeMessage({ type: 'ready', protocolVersion: 1 });
    let buffer = '';
    let queue = Promise.resolve();
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
        const split = splitManagedWorkerLines({ buffer, chunk });
        buffer = split.remainder;
        split.lines.forEach((line) => {
            const command = parseManagedWorkerCommand(line);
            if (!command) {
                return;
            }
            queue = queue.then(async () => {
                await handleCommand(command);
            });
        });
    });
}
void main();
//# sourceMappingURL=managed-executor-test-worker.js.map