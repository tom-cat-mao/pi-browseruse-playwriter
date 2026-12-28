export declare const LEGACY_EXTENSION_DIST_DIR = "dist-legacy";
export declare function parseExtensionRelayPort(source: string): number | null;
export declare function readExtensionRelayPort({ extensionPath }: {
    extensionPath: string;
}): number | null;
export declare function getLegacyExtensionBuildPaths({ packageDir }: {
    packageDir: string;
}): {
    extensionSourceDir: string;
    extensionPath: string;
};
export declare function findMatchingLegacyExtension({ candidates, port, }: {
    candidates: string[];
    port: number;
}): string | undefined;
export declare function getLegacyExtensionBuildSpec({ legacyPort }: {
    legacyPort: number;
}): {
    distDirName: string;
    args: string[];
    displayCommand: string;
};
export declare function resolveLegacyBrowserExtensionPath({ bundledExtensionPath, legacyPort, packageDir, }: {
    bundledExtensionPath: string;
    legacyPort: number;
    packageDir?: string;
}): string;
//# sourceMappingURL=legacy-browser-extension.d.ts.map