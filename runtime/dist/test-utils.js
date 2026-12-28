import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from '@xmorse/playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import { startPlayWriterCDPRelayServer } from './cdp-relay.js';
import { createFileLogger } from './create-logger.js';
import { createCdpLogger } from './cdp-log.js';
import { makeTestTmpDir, removeTestTmpDir } from './test-tmp.js';
const execFileAsync = promisify(execFile);
const playwriterDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function getExtensionDir() {
    return path.resolve(playwriterDir, '..', 'extension');
}
async function buildExtension({ port, distDirName }) {
    // Legacy Chrome suites assert the upstream dev extension identity; build it
    // with an explicit port into a unique output dir so parallel runs never share
    // or overwrite another run's bundle. Never kill an existing port owner.
    const pnpmCommand = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
    await execFileAsync(pnpmCommand, ['build:legacy'], {
        cwd: getExtensionDir(),
        env: {
            ...process.env,
            TESTING: '1',
            PLAYWRITER_PORT: String(port),
            PLAYWRITER_EXTENSION_DIST: distDirName,
        },
        maxBuffer: 16 * 1024 * 1024,
    });
}
export async function getExtensionServiceWorker(context) {
    let serviceWorkers = context.serviceWorkers().filter((sw) => sw.url().startsWith('chrome-extension://'));
    if (serviceWorkers.length === 0) {
        await context.waitForEvent('serviceworker', {
            predicate: (sw) => sw.url().startsWith('chrome-extension://'),
        });
    }
    // Check all chrome-extension service workers for the playwriter one (the one
    // that exposes toggleExtensionForActiveTab). This handles cases where
    // additional test fixture extensions are loaded alongside playwriter.
    for (let i = 0; i < 50; i++) {
        const allSws = context.serviceWorkers().filter((sw) => sw.url().startsWith('chrome-extension://'));
        for (const sw of allSws) {
            try {
                const isReady = await sw.evaluate(() => {
                    // @ts-ignore
                    return typeof globalThis.toggleExtensionForActiveTab === 'function';
                });
                if (isReady) {
                    return sw;
                }
            }
            catch {
                // Service worker might not be ready yet
            }
        }
        await new Promise((r) => setTimeout(r, 100));
    }
    // Fallback to first service worker
    return context.serviceWorkers().filter((sw) => sw.url().startsWith('chrome-extension://'))[0];
}
export async function setupTestContext({ port = 0, tempDirPrefix, toggleExtension = false, additionalExtensions = [], }) {
    const testRootDir = makeTestTmpDir(tempDirPrefix);
    const userDataDir = path.join(testRootDir, 'profile');
    const distDirName = `dist-test-${crypto.randomBytes(6).toString('hex')}`;
    const extensionDistDir = path.join(getExtensionDir(), distDirName);
    const logFilePath = path.join(testRootDir, 'relay-server.log');
    const cdpLogFilePath = path.join(testRootDir, 'cdp.jsonl');
    const logger = createFileLogger({ logFilePath });
    const cdpLogger = createCdpLogger({ logFilePath: cdpLogFilePath });
    let relayServer;
    let browserContext;
    try {
        // Bind the relay FIRST on port 0 and keep it bound for the whole extension
        // build: the extension is baked with an OS-assigned port that cannot collide.
        relayServer = await startPlayWriterCDPRelayServer({
            port,
            logger,
            cdpLogger,
            cloudSessionsFilePath: false,
        });
        const boundPort = relayServer.port;
        console.log(`Building extension for ephemeral relay port ${boundPort}...`);
        await buildExtension({ port: boundPort, distDirName });
        const extensionPath = extensionDistDir;
        const allExtensionPaths = [extensionPath, ...additionalExtensions].join(',');
        browserContext = await chromium.launchPersistentContext(userDataDir, {
            channel: 'chromium',
            headless: !process.env.HEADFUL,
            colorScheme: 'dark',
            args: [`--disable-extensions-except=${allExtensionPaths}`, `--load-extension=${allExtensionPaths}`],
        });
        const serviceWorker = await getExtensionServiceWorker(browserContext);
        if (toggleExtension) {
            const page = await browserContext.newPage();
            await page.goto('about:blank');
            await serviceWorker.evaluate(async () => {
                await globalThis.toggleExtensionForActiveTab();
            });
        }
        return {
            browserContext,
            userDataDir,
            relayServer,
            port: boundPort,
            extensionPath,
            logFilePath,
            cdpLogFilePath,
            extensionDistDir,
            testRootDir,
            logger,
            cdpLogger,
        };
    }
    catch (error) {
        if (browserContext)
            await browserContext.close().catch(() => { });
        if (relayServer)
            await relayServer.close().catch(() => { });
        await Promise.all([logger.flush(), cdpLogger.flush()]).catch(() => { });
        fs.rmSync(extensionDistDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        removeTestTmpDir(testRootDir);
        throw error;
    }
}
export async function cleanupTestContext(ctx, cleanup) {
    if (!ctx) {
        if (cleanup)
            await cleanup();
        return;
    }
    if (ctx.browserContext) {
        await ctx.browserContext.close().catch((e) => console.error('Failed to close browser context:', e));
    }
    if (cleanup) {
        await cleanup().catch((e) => console.error('Failed to run test cleanup hook:', e));
    }
    if (ctx.relayServer) {
        await ctx.relayServer.close().catch((e) => console.error('Failed to close relay server:', e));
    }
    await Promise.all([ctx.logger.flush(), ctx.cdpLogger.flush()]).catch(() => { });
    try {
        fs.rmSync(ctx.extensionDistDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
        removeTestTmpDir(ctx.testRootDir);
    }
    catch (e) {
        console.error('Failed to cleanup test directories:', e);
    }
}
export async function createSseServer() {
    let sseResponse = null;
    let sseFinished = false;
    let sseClosed = false;
    let sseWriteCount = 0;
    let sseInterval = null;
    const openResponses = new Set();
    const openSockets = new Set();
    const server = http.createServer((req, res) => {
        if (req.url === '/') {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>SSE Test</title>
  </head>
  <body>
    <script>
      window.__sseMessages = [];
      window.__sseOpen = false;
      window.__sseError = null;
      window.startSse = function () {
        const source = new EventSource('/sse');
        window.__sseSource = source;
        source.onopen = function () {
          window.__sseOpen = true;
        };
        source.onmessage = function (event) {
          window.__sseMessages.push(event.data);
        };
        source.onerror = function () {
          window.__sseError = 'SSE error';
        };
        return true;
      };
      window.stopSse = function () {
        if (window.__sseSource) {
          window.__sseSource.close();
        }
      };
    </script>
  </body>
</html>`);
            return;
        }
        if (req.url === '/sse') {
            res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache, no-transform',
                Connection: 'keep-alive',
            });
            res.write('retry: 1000\n\n');
            res.write('data: hello\n\n');
            sseResponse = res;
            sseWriteCount += 1;
            openResponses.add(res);
            res.on('finish', () => {
                sseFinished = true;
            });
            res.on('close', () => {
                sseClosed = true;
                openResponses.delete(res);
                if (sseInterval) {
                    clearInterval(sseInterval);
                    sseInterval = null;
                }
            });
            sseInterval = setInterval(() => {
                res.write('data: ping\n\n');
                sseWriteCount += 1;
            }, 200);
            return;
        }
        res.writeHead(404);
        res.end('Not found');
    });
    server.on('connection', (socket) => {
        openSockets.add(socket);
        socket.on('close', () => {
            openSockets.delete(socket);
        });
    });
    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            resolve();
        });
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
        throw new Error('Failed to bind SSE server');
    }
    return {
        baseUrl: `http://127.0.0.1:${address.port}`,
        getState: () => ({
            connected: sseResponse !== null,
            finished: sseFinished,
            closed: sseClosed,
            writeCount: sseWriteCount,
        }),
        close: async () => {
            for (const response of openResponses) {
                response.destroy();
            }
            for (const socket of openSockets) {
                socket.destroy();
            }
            if (sseInterval) {
                clearInterval(sseInterval);
                sseInterval = null;
            }
            await new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) {
                        reject(error);
                        return;
                    }
                    resolve();
                });
            });
        },
    };
}
export async function withTimeout({ promise, timeoutMs, errorMessage, }) {
    return await new Promise((resolve, reject) => {
        const timeoutId = setTimeout(() => {
            reject(new Error(errorMessage));
        }, timeoutMs);
        promise
            .then((value) => {
            clearTimeout(timeoutId);
            resolve(value);
        })
            .catch((error) => {
            clearTimeout(timeoutId);
            reject(error);
        });
    });
}
/** Tagged template for inline JS code strings used in MCP execute calls */
export function js(strings, ...values) {
    return strings.reduce((result, str, i) => result + str + (values[i] || ''), '');
}
export function tryJsonParse(str) {
    try {
        return JSON.parse(str);
    }
    catch {
        return str;
    }
}
/**
 * Safely close a browser connected via connectOverCDP.
 *
 * Playwright's CRConnection uses async message handling (messageWrap) that can cause
 * a race condition where _onClose() runs before all pending _onMessage() handlers complete.
 * This results in "Assertion error" from crConnection.js when a CDP response arrives
 * after callbacks were cleared by dispose().
 *
 * This helper waits for the message queue to drain before closing, avoiding the race.
 *
 * @param browser - Browser instance from chromium.connectOverCDP()
 * @param drainDelayMs - Time to wait for pending messages to be processed (default: 50ms)
 */
export async function safeCloseCDPBrowser(browser, drainDelayMs = 50) {
    // Wait for any queued message handlers to run
    // This gives Playwright's messageWrap time to process pending CDP responses
    await new Promise((r) => setTimeout(r, drainDelayMs));
    await browser.close();
}
/** Minimal local HTTP server for tests that need cross-origin iframes or custom routes */
export async function createSimpleServer({ routes }) {
    const openSockets = new Set();
    const server = http.createServer((req, res) => {
        const url = req.url || '/';
        const body = routes[url];
        if (!body) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('not found');
            return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(body);
    });
    server.on('connection', (socket) => {
        openSockets.add(socket);
        socket.on('close', () => {
            openSockets.delete(socket);
        });
    });
    await new Promise((resolve) => {
        server.listen(0, '127.0.0.1', () => {
            resolve();
        });
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
        await new Promise((resolve, reject) => {
            server.close((error) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve();
            });
        });
        throw new Error('Failed to start test server');
    }
    return {
        baseUrl: `http://127.0.0.1:${address.port}`,
        close: async () => {
            for (const socket of openSockets) {
                socket.destroy();
            }
            await new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) {
                        reject(error);
                        return;
                    }
                    resolve();
                });
            });
        },
    };
}
//# sourceMappingURL=test-utils.js.map