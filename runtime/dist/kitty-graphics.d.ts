/**
 * Check if the current environment supports Kitty Graphics Protocol output.
 * Returns true when AGENT_GRAPHICS=kitty is set (agent is intercepting stdout).
 */
export declare function canEmitKittyGraphics(): boolean;
/**
 * Emit a PNG image to stdout using the Kitty Graphics Protocol.
 * The image is chunked per the spec (4096 bytes per chunk).
 *
 * Only call this when canEmitKittyGraphics() returns true.
 */
export declare function emitKittyImage({ base64 }: {
    base64: string;
}): void;
/**
 * Build the raw Kitty Graphics escape sequence string for a PNG image.
 * Useful for testing without writing to stdout.
 */
export declare function buildKittySequence({ base64 }: {
    base64: string;
}): string;
//# sourceMappingURL=kitty-graphics.d.ts.map