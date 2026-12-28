import fs from 'node:fs';
/**
 * A sandboxed fs wrapper that restricts all file operations to allowed directories.
 * Any attempt to access files outside the allowed directories will throw an EPERM error.
 *
 * By default, allows access to:
 * - The base directory captured when the sandbox is created
 * - /tmp
 * - os.tmpdir()
 *
 * This is used in the MCP VM context to prevent agents from accessing sensitive system files.
 */
export declare class ScopedFS {
    private allowedDirs;
    private baseDir;
    constructor(allowedDirs?: string[], baseDir?: string);
    /**
     * Check if a resolved path is within any of the allowed directories.
     */
    private isPathAllowed;
    /**
     * Resolve a path and ensure it stays within allowed directories.
     * Throws EPERM if the resolved path escapes the sandbox.
     */
    private resolvePath;
    readFileSync: (filePath: fs.PathOrFileDescriptor, options?: any) => any;
    writeFileSync: (filePath: fs.PathOrFileDescriptor, data: any, options?: any) => void;
    appendFileSync: (filePath: fs.PathOrFileDescriptor, data: any, options?: any) => void;
    readdirSync: (dirPath: fs.PathLike, options?: any) => any;
    mkdirSync: (dirPath: fs.PathLike, options?: any) => any;
    rmdirSync: (dirPath: fs.PathLike, options?: any) => void;
    unlinkSync: (filePath: fs.PathLike) => void;
    statSync: (filePath: fs.PathLike, options?: any) => any;
    lstatSync: (filePath: fs.PathLike, options?: any) => any;
    existsSync: (filePath: fs.PathLike) => boolean;
    accessSync: (filePath: fs.PathLike, mode?: number) => void;
    copyFileSync: (src: fs.PathLike, dest: fs.PathLike, mode?: number) => void;
    renameSync: (oldPath: fs.PathLike, newPath: fs.PathLike) => void;
    chmodSync: (filePath: fs.PathLike, mode: fs.Mode) => void;
    chownSync: (filePath: fs.PathLike, uid: number, gid: number) => void;
    utimesSync: (filePath: fs.PathLike, atime: fs.TimeLike, mtime: fs.TimeLike) => void;
    realpathSync: (filePath: fs.PathLike, options?: any) => any;
    readlinkSync: (filePath: fs.PathLike, options?: any) => any;
    symlinkSync: (target: fs.PathLike, linkPath: fs.PathLike, type?: fs.symlink.Type | null) => void;
    rmSync: (filePath: fs.PathLike, options?: fs.RmOptions) => void;
    readFile: (filePath: any, ...args: any[]) => void;
    writeFile: (filePath: any, data: any, ...args: any[]) => void;
    appendFile: (filePath: any, data: any, ...args: any[]) => void;
    readdir: (dirPath: any, ...args: any[]) => void;
    mkdir: (dirPath: any, ...args: any[]) => void;
    rmdir: (dirPath: any, ...args: any[]) => void;
    unlink: (filePath: any, callback: any) => void;
    stat: (filePath: any, ...args: any[]) => void;
    lstat: (filePath: any, ...args: any[]) => void;
    access: (filePath: any, ...args: any[]) => void;
    copyFile: (src: any, dest: any, ...args: any[]) => void;
    rename: (oldPath: any, newPath: any, callback: any) => void;
    chmod: (filePath: any, mode: any, callback: any) => void;
    chown: (filePath: any, uid: any, gid: any, callback: any) => void;
    rm: (filePath: any, ...args: any[]) => void;
    exists: (filePath: any, callback: any) => void;
    createReadStream: (filePath: fs.PathLike, options?: any) => fs.ReadStream;
    createWriteStream: (filePath: fs.PathLike, options?: any) => fs.WriteStream;
    watch: (filePath: any, ...args: any[]) => fs.FSWatcher;
    watchFile: (filePath: any, ...args: any[]) => fs.StatWatcher;
    unwatchFile: (filePath: any, listener?: any) => void;
    get promises(): {
        readFile: (filePath: fs.PathLike, options?: any) => Promise<NonSharedBuffer>;
        writeFile: (filePath: fs.PathLike, data: any, options?: any) => Promise<void>;
        appendFile: (filePath: fs.PathLike, data: any, options?: any) => Promise<void>;
        readdir: (dirPath: fs.PathLike, options?: any) => Promise<string[]>;
        mkdir: (dirPath: fs.PathLike, options?: any) => Promise<string | undefined>;
        rmdir: (dirPath: fs.PathLike, options?: any) => Promise<void>;
        unlink: (filePath: fs.PathLike) => Promise<void>;
        stat: (filePath: fs.PathLike, options?: any) => Promise<fs.Stats>;
        lstat: (filePath: fs.PathLike, options?: any) => Promise<fs.Stats>;
        access: (filePath: fs.PathLike, mode?: number) => Promise<void>;
        copyFile: (src: fs.PathLike, dest: fs.PathLike, mode?: number) => Promise<void>;
        rename: (oldPath: fs.PathLike, newPath: fs.PathLike) => Promise<void>;
        chmod: (filePath: fs.PathLike, mode: fs.Mode) => Promise<void>;
        chown: (filePath: fs.PathLike, uid: number, gid: number) => Promise<void>;
        rm: (filePath: fs.PathLike, options?: fs.RmOptions) => Promise<void>;
        realpath: (filePath: fs.PathLike, options?: any) => Promise<string>;
        readlink: (filePath: fs.PathLike, options?: any) => Promise<string>;
        symlink: (target: fs.PathLike, linkPath: fs.PathLike, type?: string) => Promise<void>;
        utimes: (filePath: fs.PathLike, atime: fs.TimeLike, mtime: fs.TimeLike) => Promise<void>;
    };
    constants: typeof fs.constants;
}
/**
 * Create a scoped fs instance with allowed directories.
 * Defaults to the captured base directory, /tmp, and os.tmpdir() if no directories specified.
 */
export declare function createScopedFS(allowedDirs?: string[], baseDir?: string): ScopedFS;
//# sourceMappingURL=scoped-fs.d.ts.map