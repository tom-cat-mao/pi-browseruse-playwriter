/**
 * Cross-platform process termination for a TCP port.
 *
 * This mirrors the approach used by the `kill-port-process` npm package:
 * https://github.com/hilleer/kill-port-process
 *
 * Notes:
 * - Windows: discover listeners via PowerShell/netstat and kill via taskkill.
 * - Unix: discover listeners via lsof (preferred) or fuser (fallback) and kill via
 *   process.kill(). This intentionally avoids shell pipelines (grep/awk/xargs).
 */
export type KillPortSignal = 'SIGTERM' | 'SIGKILL';
/**
 * Return PIDs (if any) that are currently LISTENing on the given TCP port.
 *
 * This is intentionally separate from killPortProcess(): callers sometimes need
 * to detect/diagnose EADDRINUSE before attempting to start a server.
 */
export declare function getListeningPidsForPort({ port }: {
    port: number;
}): Promise<number[]>;
/**
 * Kill any listening process bound to the provided TCP port.
 */
export declare function killPortProcess({ port, signal, }: {
    port: number;
    signal?: KillPortSignal;
}): Promise<void>;
//# sourceMappingURL=kill-port.d.ts.map