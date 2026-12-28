import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ALLOWED_EXTENSION_IDS } from './utils.js';
export function getDefaultBrowserUserDataDir() {
    return path.join(os.homedir(), '.playwriter', 'browser-profile');
}
export function getBrowserExtensionArgs({ extensionPath }) {
    return [
        ...ALLOWED_EXTENSION_IDS.map((extensionId) => {
            return `--allowlisted-extension-id=${extensionId}`;
        }),
        `--disable-extensions-except=${path.resolve(extensionPath)}`,
        `--load-extension=${path.resolve(extensionPath)}`,
    ];
}
export function getBrowserLaunchArgs({ extensionPath, userDataDir, headless, noSandbox = false, url = 'about:blank', }) {
    const args = [
        `--user-data-dir=${path.resolve(userDataDir)}`,
        '--profile-directory=Default',
        '--no-first-run',
        '--no-default-browser-check',
        '--auto-accept-this-tab-capture',
        ...getBrowserExtensionArgs({ extensionPath }),
    ];
    if (headless) {
        args.push('--headless=new');
    }
    if (noSandbox) {
        args.push('--no-sandbox', '--disable-setuid-sandbox');
    }
    args.push(url);
    return args;
}
export function startBrowserProcess({ browserPath, args, userDataDir, }) {
    fs.mkdirSync(path.resolve(userDataDir), { recursive: true });
    const browserProcess = spawn(browserPath, args, {
        detached: true,
        stdio: 'ignore',
    });
    browserProcess.unref();
    if (!browserProcess.pid) {
        throw new Error(`Failed to start browser process for ${browserPath}`);
    }
    return { pid: browserProcess.pid };
}
//# sourceMappingURL=browser-launch.js.map