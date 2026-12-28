export type BrowserLaunchOptions = {
    extensionPath: string;
    userDataDir: string;
    headless: boolean;
    noSandbox?: boolean;
    url?: string;
};
export declare function getDefaultBrowserUserDataDir(): string;
export declare function getBrowserExtensionArgs({ extensionPath }: {
    extensionPath: string;
}): string[];
export declare function getBrowserLaunchArgs({ extensionPath, userDataDir, headless, noSandbox, url, }: BrowserLaunchOptions): string[];
export declare function startBrowserProcess({ browserPath, args, userDataDir, }: {
    browserPath: string;
    args: string[];
    userDataDir: string;
}): {
    pid: number;
};
//# sourceMappingURL=browser-launch.d.ts.map