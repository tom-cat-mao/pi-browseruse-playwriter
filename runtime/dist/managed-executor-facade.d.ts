import type { Browser, BrowserContext, ElementHandle, Frame, FrameLocator, Locator, Page } from '@xmorse/playwright-core';
import type { ManagedExecutionLease } from './managed-executor-lease.js';
export interface ManagedPlaywrightFacadeOptions {
    context: BrowserContext;
    browser: Browser;
    allowedTargetIds: Set<string>;
    lease?: ManagedExecutionLease;
}
/**
 * Keep the escape hatch Playwright-shaped while preventing it from acquiring
 * or destroying browser resources. The relay remains the authoritative target
 * boundary; this facade only prevents the most direct context/browser/page
 * escape paths. It is intentionally not a language sandbox: page.evaluate
 * still runs JavaScript in the selected page, and Playwright objects expose
 * their normal non-destructive APIs.
 */
export declare class ManagedPlaywrightFacade {
    private readonly context;
    private readonly browser;
    private readonly allowedTargetIds;
    private readonly lease?;
    private readonly pageProxies;
    private readonly pageRaws;
    private readonly contextProxies;
    private readonly contextRaws;
    private readonly browserProxies;
    private readonly browserRaws;
    private readonly locatorProxies;
    private readonly locatorRaws;
    private readonly frameProxies;
    private readonly frameRaws;
    private readonly frameLocatorProxies;
    private readonly frameLocatorRaws;
    private readonly elementProxies;
    private readonly elementRaws;
    private readonly listenerWrappers;
    private readonly eventSubscriptions;
    constructor(options: ManagedPlaywrightFacadeOptions);
    wrapPage(page: Page): Page;
    wrapContext(context: BrowserContext): BrowserContext;
    wrapBrowser(browser: Browser): Browser;
    wrapLocator(locator: Locator): Locator;
    wrapFrame(frame: Frame): Frame;
    wrapFrameLocator(frameLocator: FrameLocator): FrameLocator;
    wrapElement(element: ElementHandle): ElementHandle;
    unwrapPage(page: Page): Page;
    assertActive(): void;
    dispose(): void;
    unwrapContext(context: BrowserContext): BrowserContext;
    unwrapLocator(locator: Locator): Locator;
    unwrapFrame(frame: Frame): Frame;
    isAllowedPage(page: Page): boolean;
    private wrapGeneralResult;
    private wrapPageResult;
    private wrapLocatorResult;
    private wrapFrameResult;
    private wrapFrameLocatorResult;
    private wrapElementResult;
    private invokeEventMethod;
    private invokeRemoveEventMethod;
    private getListenerMap;
    private wrapEventValue;
    private unwrapArguments;
    private invoke;
    private forbidden;
}
//# sourceMappingURL=managed-executor-facade.d.ts.map