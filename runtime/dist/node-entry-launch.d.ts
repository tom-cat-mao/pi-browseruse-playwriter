export type NodeEntrySpawnSpec = {
    command: string;
    args: string[];
};
export declare function resolveNodeEntrySpawnSpec({ entryPath, extraArgs, }: {
    entryPath: string;
    extraArgs?: string[];
}): NodeEntrySpawnSpec;
export declare function resolveRuntimeScriptSpawnSpec({ jsEntryPath, tsEntryPath, extraArgs, }: {
    jsEntryPath: string;
    tsEntryPath: string;
    extraArgs?: string[];
}): NodeEntrySpawnSpec;
//# sourceMappingURL=node-entry-launch.d.ts.map