/**
 * Conditional playwright-core import. When patchright mode is enabled via
 * PLAYWRITER_PATCHRIGHT=1 env var, imports from @playwriter/patchright-core
 * instead of @xmorse/playwright-core. Both packages expose identical APIs.
 *
 * Type imports continue to use @xmorse/playwright-core directly (types are
 * the same in both packages) so TypeScript resolution works without the
 * optional patchright dep being installed.
 */
export type { Page, Frame, Browser, BrowserContext, Locator, FrameLocator, ElementHandle, CDPSession, MouseActionEvent, } from '@xmorse/playwright-core';
export type { BrowserType } from '@xmorse/playwright-core';
type Chromium = typeof import('@xmorse/playwright-core').chromium;
/**
 * Returns the chromium BrowserType, loading from patchright-core if enabled.
 * Caches after first call.
 */
export declare function getChromium(): Promise<Chromium>;
export declare function isPatchrightEnabled(): boolean;
//# sourceMappingURL=playwright-import.d.ts.map