/**
 * Conditional playwright-core import. When patchright mode is enabled via
 * PLAYWRITER_PATCHRIGHT=1 env var, imports from @playwriter/patchright-core
 * instead of @xmorse/playwright-core. Both packages expose identical APIs.
 *
 * Type imports continue to use @xmorse/playwright-core directly (types are
 * the same in both packages) so TypeScript resolution works without the
 * optional patchright dep being installed.
 */
let _chromium;
/**
 * Returns the chromium BrowserType, loading from patchright-core if enabled.
 * Caches after first call.
 */
export async function getChromium() {
    if (_chromium) {
        return _chromium;
    }
    if (isPatchrightEnabled()) {
        try {
            // Dynamic import — @playwriter/patchright-core is an optional dependency.
            // Types come from @xmorse/playwright-core (identical API surface).
            const mod = await import('@playwriter/patchright-core');
            _chromium = mod.chromium;
        }
        catch (e) {
            throw new Error('@playwriter/patchright-core is not installed. Install it with: pnpm add @playwriter/patchright-core', { cause: e });
        }
    }
    else {
        const mod = await import('@xmorse/playwright-core');
        _chromium = mod.chromium;
    }
    return _chromium;
}
export function isPatchrightEnabled() {
    return process.env.PLAYWRITER_PATCHRIGHT === '1' || process.env.PLAYWRITER_PATCHRIGHT === 'true';
}
//# sourceMappingURL=playwright-import.js.map