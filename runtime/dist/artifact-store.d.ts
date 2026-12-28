import type { BrowserArtifact } from './browser-protocol.js';
/** Largest single artifact the store accepts. */
export declare const ARTIFACT_FILE_LIMIT_BYTES: number;
/** Largest artifact total the store accepts per session before rejecting further writes. */
export declare const ARTIFACT_SESSION_LIMIT_BYTES: number;
export type ArtifactStoreErrorCode = 'invalid-request';
export declare class ArtifactStoreError extends Error {
    readonly code: ArtifactStoreErrorCode;
    constructor({ code, message }: {
        code: ArtifactStoreErrorCode;
        message: string;
    });
}
export type WriteArtifactOptions = {
    /** Base64 payload exactly as it arrived from a browser. */
    base64?: string;
    /** Already decoded payload, for runtime-side producers. */
    buffer?: Buffer;
    mimeType: string;
    /** Human-readable label; also names the file after being sanitized. */
    label?: string;
    sourceUrl?: string;
    sessionId?: string;
    /**
     * Exact file for the artifact, when the caller asked for one: a relative
     * path resolves against the artifacts root, an absolute one is taken as is.
     * Either way it stays confined to that root: a caller-picked path is honored
     * inside it and rejected outside it, exactly like a generated name.
     */
    targetPath?: string;
};
/**
 * Confine a resolved artifact path to the artifacts root. Both sides are
 * realpath-resolved, so a symlinked root stays usable while a symlinked file
 * inside it cannot redirect the write outside the root.
 */
export declare function assertArtifactPathWithinRoot({ rootDir, candidatePath, }: {
    rootDir: string;
    candidatePath: string;
}): void;
export declare class ArtifactStore {
    private readonly rootDir;
    private readonly scopedFs;
    private readonly sessionBytes;
    constructor({ rootDir }?: {
        rootDir?: string;
    });
    getRootDir(): string;
    write(options: WriteArtifactOptions): BrowserArtifact;
    /**
     * A caller-picked path is resolved against the artifacts root — never the
     * runtime process cwd — and checked lexically before any directory is
     * created, so a target outside the root can never make the store create
     * directories outside it; the symlink-safe check runs again after the parent
     * exists. An absolute path keeps its meaning and must still land inside.
     */
    private resolveTargetPath;
    private trackSessionBytes;
}
//# sourceMappingURL=artifact-store.d.ts.map