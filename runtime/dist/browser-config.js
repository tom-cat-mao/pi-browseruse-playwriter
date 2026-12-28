import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from '@xmorse/playwright-core';
import { findInstalledChrome } from './browser-install.js';
function expandHomeDirectory({ filePath, homeDir }) {
    if (!filePath.startsWith('~/')) {
        return filePath;
    }
    return path.join(homeDir, filePath.slice(2));
}
function dedupePaths(pathsToCheck) {
    return Array.from(new Set(pathsToCheck));
}
function getPlaywrightChromiumCandidate() {
    const executablePath = chromium.executablePath();
    if (!executablePath) {
        return [];
    }
    return [executablePath];
}
function getPathEntries(env) {
    const rawPath = env.PATH || env.Path || '';
    return rawPath
        .split(path.delimiter)
        .filter(Boolean)
        .map((entry) => {
        return entry.trim();
    });
}
function getExecutableNames(platform) {
    if (platform === 'win32') {
        return ['chrome.exe', 'chromium.exe'];
    }
    return ['chrome', 'chromium', 'chromium-browser'];
}
function getPathExecutableCandidates({ platform, env, }) {
    const executableNames = getExecutableNames(platform);
    return getPathEntries(env).flatMap((entry) => {
        return executableNames.map((name) => {
            return path.join(entry, name);
        });
    });
}
export function getBrowserExecutableCandidates({ platform = os.platform(), env = process.env, homeDir = os.homedir(), } = {}) {
    const platformCandidates = (() => {
        if (platform === 'darwin') {
            return [
                '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
                '~/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
                '/Applications/Chromium.app/Contents/MacOS/Chromium',
                '~/Applications/Chromium.app/Contents/MacOS/Chromium',
            ];
        }
        if (platform === 'win32') {
            const localAppData = env.LOCALAPPDATA || '';
            const programFiles = env.PROGRAMFILES || 'C:\\Program Files';
            const programFilesX86 = env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
            return [
                path.join(programFiles, 'Google', 'Chrome for Testing', 'Application', 'chrome.exe'),
                path.join(programFilesX86, 'Google', 'Chrome for Testing', 'Application', 'chrome.exe'),
                path.join(localAppData, 'Google', 'Chrome for Testing', 'Application', 'chrome.exe'),
                path.join(programFiles, 'Chromium', 'Application', 'chromium.exe'),
                path.join(programFilesX86, 'Chromium', 'Application', 'chromium.exe'),
                path.join(localAppData, 'Chromium', 'Application', 'chromium.exe'),
            ];
        }
        return [
            '/opt/google/chrome-for-testing/chrome',
            '/usr/local/bin/chrome',
            '/usr/bin/chrome',
            '/usr/bin/chromium',
            '/usr/bin/chromium-browser',
            '/snap/bin/chromium',
        ];
    })();
    const pathCandidates = getPathExecutableCandidates({ platform, env });
    return dedupePaths([...platformCandidates, ...pathCandidates, ...getPlaywrightChromiumCandidate()].map((filePath) => {
        return expandHomeDirectory({ filePath, homeDir });
    }));
}
export function resolveBrowserExecutablePath({ browserPath, env = process.env, platform = os.platform(), homeDir = os.homedir(), existsSync = fs.existsSync, } = {}) {
    const explicitPath = browserPath?.trim();
    if (explicitPath) {
        const resolvedExplicitPath = expandHomeDirectory({ filePath: explicitPath, homeDir });
        if (!existsSync(resolvedExplicitPath)) {
            throw new Error(`Browser binary not found at: ${resolvedExplicitPath}`);
        }
        return resolvedExplicitPath;
    }
    const envPath = env.PLAYWRITER_BROWSER_PATH?.trim();
    if (envPath) {
        const resolvedEnvPath = expandHomeDirectory({ filePath: envPath, homeDir });
        if (!existsSync(resolvedEnvPath)) {
            throw new Error(`PLAYWRITER_BROWSER_PATH does not exist: ${resolvedEnvPath}`);
        }
        return resolvedEnvPath;
    }
    // Check Chrome downloaded by `playwriter install` first (highest priority)
    const installedChrome = findInstalledChrome();
    if (installedChrome) {
        return installedChrome;
    }
    const candidates = getBrowserExecutableCandidates({ platform, env, homeDir });
    const resolvedPath = candidates.find((candidate) => {
        return existsSync(candidate);
    });
    if (resolvedPath) {
        return resolvedPath;
    }
    const searchedPathsText = candidates.map((candidate) => {
        return `- ${candidate}`;
    });
    throw new Error('Could not find a supported browser binary. Run `playwriter browser install` to download Chrome for Testing, or pass a binary path.' +
        `\n\nSearched paths:\n- ~/.playwriter/browsers/ (playwriter browser install)\n${searchedPathsText.join('\n')}`);
}
export function shouldUseHeadlessByDefault({ platform = os.platform(), env = process.env, } = {}) {
    if (platform !== 'linux') {
        return false;
    }
    return !env.DISPLAY && !env.WAYLAND_DISPLAY;
}
export function getBrowserExecutablePath(browserPath) {
    return resolveBrowserExecutablePath({ browserPath });
}
//# sourceMappingURL=browser-config.js.map