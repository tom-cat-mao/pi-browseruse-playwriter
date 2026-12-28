// Unit tests for ActionRecordingManager start timeout, zombie cleanup, and max duration.
import { describe, expect, test } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ActionRecordingManager, getRecordingsDir, formatAmbiguousRecordingsError, isTelemetryUrl, MAX_ACTIVE_RECORDINGS, parseRecording, pickRecorderStartSession, projectThinEvent, } from './action-recorder.js';
function createFakeContext(options) {
    return {
        _enableRecorder: options.enable ?? (async () => { }),
        _disableRecorder: options.disable ?? (async () => { }),
        pages: () => [],
        on: () => { },
        off: () => { },
    };
}
async function withTempRecordings(fn) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-rec-unit-'));
    const previous = process.env.PLAYWRITER_RECORDINGS_DIR;
    process.env.PLAYWRITER_RECORDINGS_DIR = dir;
    try {
        await fn(dir);
    }
    finally {
        if (previous === undefined) {
            delete process.env.PLAYWRITER_RECORDINGS_DIR;
        }
        else {
            process.env.PLAYWRITER_RECORDINGS_DIR = previous;
        }
        fs.rmSync(dir, { recursive: true, force: true });
    }
}
describe('getRecordingsDir', () => {
    test('prefers PLAYWRITER_RECORDINGS_DIR, then PI_BROWSER_DATA_DIR, then legacy ~/.playwriter', () => {
        const savedPw = process.env.PLAYWRITER_RECORDINGS_DIR;
        const savedData = process.env.PI_BROWSER_DATA_DIR;
        try {
            delete process.env.PLAYWRITER_RECORDINGS_DIR;
            delete process.env.PI_BROWSER_DATA_DIR;
            expect(getRecordingsDir()).toBe(path.join(os.homedir(), '.playwriter', 'recordings'));
            process.env.PI_BROWSER_DATA_DIR = '/var/tmp/managed-browser-data';
            expect(getRecordingsDir()).toBe(path.join('/var/tmp/managed-browser-data', 'recordings'));
            process.env.PLAYWRITER_RECORDINGS_DIR = '/var/tmp/explicit-recordings';
            expect(getRecordingsDir()).toBe('/var/tmp/explicit-recordings');
        }
        finally {
            if (savedPw === undefined)
                delete process.env.PLAYWRITER_RECORDINGS_DIR;
            else
                process.env.PLAYWRITER_RECORDINGS_DIR = savedPw;
            if (savedData === undefined)
                delete process.env.PI_BROWSER_DATA_DIR;
            else
                process.env.PI_BROWSER_DATA_DIR = savedData;
        }
    });
});
function wait(ms) {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
describe('isTelemetryUrl', () => {
    test('drops analytics collectors and keeps site APIs', () => {
        expect(isTelemetryUrl('https://www.google-analytics.com/j/collect?v=1')).toBe(true);
        expect(isTelemetryUrl('https://region1.google-analytics.com/g/collect?v=2')).toBe(true);
        expect(isTelemetryUrl('https://uj5wyc0l7x-dsn.algolia.net/1/indexes/Item_dev/query')).toBe(false);
        expect(isTelemetryUrl('https://news.ycombinator.com/x')).toBe(false);
        expect(isTelemetryUrl('https://api.twitter.com/2/tweets')).toBe(false);
        expect(isTelemetryUrl('https://example.com/api?next=https://analytics.example')).toBe(false);
    });
});
describe('ActionRecordingManager start lifecycle', () => {
    test('start times out a hung _enableRecorder and leaves no active recording', async () => {
        await withTempRecordings(async () => {
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
            });
            const start = manager.start({
                context: createFakeContext({
                    enable: () => {
                        return new Promise(() => { });
                    },
                }),
                sessionId: '1',
                enableTimeoutMs: 40,
            });
            await expect(start).rejects.toThrow(/failed to start within 40ms/i);
            expect(manager.list()).toEqual([]);
        });
    });
    test('stop during a hung start removes the recording so a new start can run', async () => {
        await withTempRecordings(async () => {
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
            });
            const start = manager.start({
                context: createFakeContext({
                    enable: () => {
                        return new Promise(() => { });
                    },
                }),
                sessionId: '1',
                enableTimeoutMs: 200,
            });
            await wait(10);
            expect(manager.list()).toHaveLength(1);
            const stopped = await manager.stop({});
            expect(stopped.recordingId).toBeTruthy();
            await expect(start).rejects.toThrow(/stopped before it finished starting/i);
            expect(manager.list()).toEqual([]);
            const recorder = await manager.start({
                context: createFakeContext({}),
                sessionId: '1',
                enableTimeoutMs: 40,
            });
            expect(recorder.recordingId).not.toBe(stopped.recordingId);
            await manager.stop({});
        });
    });
    test('recording auto-stops after maxDurationMs', async () => {
        await withTempRecordings(async (dir) => {
            const active = [];
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
                onActiveChanged: (value) => {
                    active.push(value);
                },
            });
            const recorder = await manager.start({
                context: createFakeContext({}),
                sessionId: '1',
                maxDurationMs: 40,
            });
            expect(manager.list()).toHaveLength(1);
            await wait(120);
            expect(manager.list()).toEqual([]);
            expect(active).toEqual([true, false]);
            const events = parseRecording(fs.readFileSync(path.join(dir, `${recorder.recordingId}.json`), 'utf-8'));
            const stopped = events.filter((event) => {
                return event.type === 'recording-stopped';
            });
            expect(stopped).toHaveLength(1);
            expect(stopped[0].reason).toBe('max-duration');
        });
    });
    test('notifies onActiveChanged on every successful start, not only the first', async () => {
        await withTempRecordings(async () => {
            const active = [];
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
                onActiveChanged: (value) => {
                    active.push(value);
                },
            });
            await manager.start({
                context: createFakeContext({}),
                sessionId: '1',
            });
            await manager.start({
                context: createFakeContext({}),
                sessionId: '2',
            });
            expect(active).toEqual([true, true]);
            const firstId = manager.list()[0].recordingId;
            await manager.stop({ recordingId: firstId });
            expect(active).toEqual([true, true]);
            await manager.stop({});
            expect(active).toEqual([true, true, false]);
        });
    });
    test('start still fails when disable also hangs', async () => {
        await withTempRecordings(async () => {
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
            });
            const start = manager.start({
                context: createFakeContext({
                    enable: () => {
                        return new Promise(() => { });
                    },
                    disable: () => {
                        return new Promise(() => { });
                    },
                }),
                sessionId: '1',
                enableTimeoutMs: 40,
                disableTimeoutMs: 40,
            });
            await expect(start).rejects.toThrow(/failed to start within 40ms/i);
            expect(manager.list()).toEqual([]);
        });
    });
    test('stop after enable but before start finishes does not report success', async () => {
        await withTempRecordings(async () => {
            let release;
            const hold = new Promise((resolve) => {
                release = resolve;
            });
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
            });
            const start = manager.start({
                context: createFakeContext({}),
                sessionId: '1',
                holdAfterEnable: () => {
                    return hold;
                },
            });
            await wait(10);
            expect(manager.list()).toHaveLength(1);
            await manager.stop({});
            release?.();
            await expect(start).rejects.toThrow(/stopped before it finished starting/i);
            expect(manager.list()).toEqual([]);
        });
    });
});
describe('pickRecorderStartSession', () => {
    test('uses an explicit session id', () => {
        expect(pickRecorderStartSession({
            explicitSessionId: '9',
            sessions: [
                { id: '1', extensionId: 'ext' },
                { id: '2', extensionId: 'ext' },
            ],
            busySessionIds: ['1'],
        })).toEqual({ kind: 'use', sessionId: '9' });
    });
    test('picks a free extension session when many exist', () => {
        expect(pickRecorderStartSession({
            sessions: [
                { id: '1', extensionId: null },
                { id: '2', extensionId: 'ext' },
                { id: '3', extensionId: 'ext' },
            ],
            busySessionIds: ['2'],
        })).toEqual({ kind: 'use', sessionId: '3' });
    });
    test('creates when every extension session is already recording', () => {
        expect(pickRecorderStartSession({
            sessions: [
                { id: '1', extensionId: 'ext' },
                { id: '2', extensionId: 'ext' },
            ],
            busySessionIds: ['1', '2'],
        })).toEqual({ kind: 'create' });
    });
    test('creates when only headless sessions exist', () => {
        expect(pickRecorderStartSession({
            sessions: [{ id: '1', extensionId: null }],
            busySessionIds: [],
        })).toEqual({ kind: 'create' });
    });
});
describe('ActionRecordingManager active recording cap', () => {
    test('stops the oldest recording instead of failing a new start', async () => {
        await withTempRecordings(async (dir) => {
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
            });
            const first = await manager.start({
                context: createFakeContext({}),
                sessionId: '1',
            });
            for (let i = 2; i <= MAX_ACTIVE_RECORDINGS; i++) {
                await manager.start({
                    context: createFakeContext({}),
                    sessionId: String(i),
                });
            }
            expect(manager.list()).toHaveLength(MAX_ACTIVE_RECORDINGS);
            const next = await manager.start({
                context: createFakeContext({}),
                sessionId: 'overflow',
            });
            const activeIds = manager.list().map((recording) => {
                return recording.recordingId;
            });
            expect(activeIds).toHaveLength(MAX_ACTIVE_RECORDINGS);
            expect(activeIds).not.toContain(first.recordingId);
            expect(activeIds).toContain(next.recordingId);
            const stopped = parseRecording(fs.readFileSync(path.join(dir, `${first.recordingId}.json`), 'utf-8'));
            expect(stopped.some((event) => {
                return event.type === 'recording-stopped' && event.reason === 'replaced';
            })).toBe(true);
        });
    });
});
describe('ActionRecordingManager stop disambiguation', () => {
    test('stop without an id throws with page urls when two recordings are active', async () => {
        await withTempRecordings(async () => {
            const manager = new ActionRecordingManager({
                logger: { log: () => { }, error: () => { } },
            });
            const first = await manager.start({
                context: createFakeContext({}),
                sessionId: '1',
            });
            const second = await manager.start({
                context: createFakeContext({}),
                sessionId: '2',
            });
            await expect(manager.stop({})).rejects.toMatchObject({
                statusCode: 400,
                message: expect.stringContaining('Multiple active recordings'),
                recordings: [
                    { recordingId: first.recordingId, sessionId: '1' },
                    { recordingId: second.recordingId, sessionId: '2' },
                ],
            });
            expect(manager.list()).toHaveLength(2);
            const stopped = await manager.stop({ recordingId: first.recordingId });
            expect(stopped.recordingId).toBe(first.recordingId);
            expect(manager.list()).toHaveLength(1);
            await manager.stop({});
        });
    });
    test('formatAmbiguousRecordingsError lists current or last urls', () => {
        expect(formatAmbiguousRecordingsError([
            { recordingId: '3', sessionId: '1', pageUrls: ['https://app.example.com/settings'], lastUrl: '' },
            { recordingId: '5', sessionId: '2', pageUrls: [], lastUrl: 'https://github.com/remorses/playwriter' },
        ])).toMatchInlineSnapshot(`
      "Multiple active recordings. Pass a recording id.

        3  session 1  https://app.example.com/settings
        5  session 2  https://github.com/remorses/playwriter"
    `);
    });
});
describe('projectThinEvent', () => {
    test('keeps a truncated page-error message', () => {
        const thin = projectThinEvent({
            t: 1,
            type: 'page-error',
            message: 'x'.repeat(250),
        });
        expect(typeof thin.message).toBe('string');
        expect(String(thin.message).startsWith('x')).toBe(true);
        expect(String(thin.message).length).toBeLessThan(250);
        expect(String(thin.message)).toContain('more chars');
    });
});
//# sourceMappingURL=action-recorder.unit.test.js.map