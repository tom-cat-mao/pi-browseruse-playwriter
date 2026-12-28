/**
 * Download and install Chrome for Testing into ~/.playwriter/browsers/.
 * Similar to agent-browser's install command: fetches the latest stable
 * Chrome for Testing build from Google's official automation channel.
 */
export declare function getBrowsersDir(): string;
/**
 * Find Chrome installed by `playwriter install` in ~/.playwriter/browsers/.
 * Returns the path to the Chrome binary, or null if not found.
 */
export declare function findInstalledChrome(): string | null;
export declare function installChrome(): Promise<{
    version: string;
    binaryPath: string;
}>;
//# sourceMappingURL=browser-install.d.ts.map