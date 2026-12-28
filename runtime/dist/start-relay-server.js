import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPlayWriterCDPRelayServer } from './cdp-relay.js';
import { createFileLogger } from './create-logger.js';
import { waitForRelayVersion } from './relay-client.js';
import { LOG_CDP_FILE_PATH, relayRequiresToken } from './utils.js';
function resolvePortFromEnv(port) {
    if (port != null) {
        return port;
    }
    const envPort = Number(process.env.PLAYWRITER_PORT);
    if (Number.isFinite(envPort) && envPort > 0) {
        return Math.floor(envPort);
    }
    return 19988;
}
export async function startServer({ port, host = '127.0.0.1', token, logger: providedLogger, } = {}) {
    // The relay is spawned as a detached process by relay-client, which passes
    // config through the environment instead of argv. Read it back here so a
    // detached start keeps PLAYWRITER_PORT and PLAYWRITER_TOKEN.
    const resolvedPort = resolvePortFromEnv(port);
    const resolvedToken = token || process.env.PLAYWRITER_TOKEN || undefined;
    if (relayRequiresToken({ host, token: resolvedToken })) {
        throw new Error(`Authentication token is required when binding to non-loopback host ${host}. Set --token or PLAYWRITER_TOKEN.`);
    }
    const logger = providedLogger ?? createFileLogger();
    let server;
    try {
        server = await startPlayWriterCDPRelayServer({ port: resolvedPort, host, token: resolvedToken, logger });
    }
    catch (err) {
        // When two relay processes race to start (issue #75), the loser gets
        // EADDRINUSE. Check if the winner is a valid relay and exit cleanly
        // instead of crashing with a scary error in the logs.
        const errWithCode = err;
        if (errWithCode?.code === 'EADDRINUSE') {
            // The winner may have bound the port but not be ready to answer /version
            // yet, so poll for up to 2 seconds before giving up.
            const version = await waitForRelayVersion({ port: resolvedPort });
            if (version) {
                await logger.log(`Another relay (v${version}) already bound to port ${resolvedPort}, exiting gracefully`);
                process.exit(0);
            }
            await logger.error(`Port ${resolvedPort} is in use by a non-relay process`);
            process.exit(1);
        }
        throw err;
    }
    console.log('CDP Relay Server running. Press Ctrl+C to stop.');
    console.log('Logs are being written to:', logger.logFilePath);
    console.log('CDP logs are being written to:', LOG_CDP_FILE_PATH);
    process.on('SIGINT', () => {
        console.log('\nShutting down...');
        server.close();
        process.exit(0);
    });
    process.on('SIGTERM', () => {
        console.log('\nShutting down...');
        server.close();
        process.exit(0);
    });
    return server;
}
function isMainModule() {
    const entry = process.argv[1];
    return Boolean(entry) && path.resolve(entry) === fileURLToPath(import.meta.url);
}
if (isMainModule()) {
    process.title = 'playwriter-ws-server';
    const logger = createFileLogger();
    process.on('uncaughtException', async (err) => {
        await logger.error('Uncaught Exception:', err);
        process.exit(1);
    });
    process.on('unhandledRejection', async (reason) => {
        await logger.error('Unhandled Rejection:', reason);
        process.exit(1);
    });
    process.on('exit', (code) => {
        void logger.log(`Process exiting with code: ${code}`);
    });
    startServer({ logger }).catch((error) => {
        const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
        console.error(`Failed to start CDP relay server: ${message}`);
        void logger.error(error);
        process.exit(1);
    });
}
//# sourceMappingURL=start-relay-server.js.map