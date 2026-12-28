import type { BrowserDomCommand, BrowserResultData } from './browser-protocol.js';
export declare class FirefoxCapabilityError extends Error {
    readonly code = "unsupported-capability";
}
export declare class FirefoxSnapshotError extends Error {
    readonly code = "stale-snapshot";
}
export interface FirefoxFacadeOptions {
    tabId: string;
    initialUrl: string;
    deadline: number;
    send: (command: BrowserDomCommand) => Promise<BrowserResultData>;
    assertActive: () => void;
}
export interface FirefoxFacade {
    page: object;
    context: object;
    globals: Record<string, unknown>;
}
/** Playwright-shaped methods backed by the Firefox extension's explicit-tab DOM transport. */
export declare function createFirefoxFacade(options: FirefoxFacadeOptions): FirefoxFacade;
//# sourceMappingURL=firefox-executor-facade.d.ts.map