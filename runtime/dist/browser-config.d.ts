type BrowserLookupOptions = {
    browserPath?: string;
    env?: NodeJS.ProcessEnv;
    platform?: NodeJS.Platform;
    homeDir?: string;
    existsSync?: (filePath: string) => boolean;
};
export declare function getBrowserExecutableCandidates({ platform, env, homeDir, }?: Omit<BrowserLookupOptions, 'browserPath' | 'existsSync'>): string[];
export declare function resolveBrowserExecutablePath({ browserPath, env, platform, homeDir, existsSync, }?: BrowserLookupOptions): string;
export declare function shouldUseHeadlessByDefault({ platform, env, }?: Omit<BrowserLookupOptions, 'browserPath' | 'homeDir' | 'existsSync'>): boolean;
export declare function getBrowserExecutablePath(browserPath?: string): string;
export {};
//# sourceMappingURL=browser-config.d.ts.map