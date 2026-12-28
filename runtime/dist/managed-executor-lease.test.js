import { describe, expect, test } from 'vitest';
import { ManagedPlaywrightFacade } from './managed-executor-facade.js';
import { LeasedCDPSession, ManagedExecutionLease, ManagedTimerScope } from './managed-executor-lease.js';
import { resolveManagedOperationOutcome } from './managed-executor-worker.js';
function createStubPage(state) {
    const browser = {
        close: () => {
            throw new Error('raw browser close reached the stub');
        },
        contexts: () => [],
    };
    const context = {
        browser: () => browser,
        close: () => {
            throw new Error('raw context close reached the stub');
        },
        newCDPSession: () => {
            throw new Error('raw context CDP reached the stub');
        },
        newPage: () => {
            throw new Error('raw context newPage reached the stub');
        },
        pages: () => [],
    };
    const page = {
        close: () => {
            throw new Error('raw page close reached the stub');
        },
        context: () => context,
        frames: () => [],
        locator: () => createStubLocator({ page, state }),
        mainFrame: () => createStubFrame({ page }),
        targetId: () => 'target-1',
        url: () => 'about:blank',
    };
    page.frames = () => [createStubFrame({ page })];
    return page;
}
function createStubFrame({ page }) {
    return {
        frameId: () => 'frame-1',
        page: () => page,
    };
}
function createStubLocator({ page, state }) {
    const locator = {
        click: () => {
            state.clicks += 1;
        },
        elementHandle: async () => createStubElement({ page }),
        fill: () => { },
        page: () => page,
    };
    return locator;
}
function createStubElement({ page }) {
    return {
        contentFrame: async () => createStubFrame({ page }),
        evaluate: async () => null,
        ownerFrame: async () => createStubFrame({ page }),
    };
}
function createFacade({ page, lease, }) {
    const context = page.context();
    const browser = context.browser();
    if (!browser) {
        throw new Error('stub context has no browser');
    }
    return new ManagedPlaywrightFacade({
        browser,
        context,
        allowedTargetIds: new Set(['target-1']),
        lease,
    });
}
function createStubCDPSession() {
    let sendCount = 0;
    let onCount = 0;
    let offCount = 0;
    let runtimeCallback = null;
    const session = {
        send: async (_method, _params, _sessionId) => {
            sendCount += 1;
            return {};
        },
        on: (event, callback) => {
            onCount += 1;
            if (event === 'Runtime.consoleAPICalled') {
                runtimeCallback = callback;
            }
            return undefined;
        },
        off: (_event, _callback) => {
            offCount += 1;
            return undefined;
        },
        detach: async () => { },
    };
    return {
        session,
        getSendCount: () => sendCount,
        getOnCount: () => onCount,
        getOffCount: () => offCount,
        getRuntimeCallback: () => runtimeCallback,
    };
}
describe('managed executor outcome and raw execution lease', () => {
    test('reports unknown after an operation has started a side effect', () => {
        expect(resolveManagedOperationOutcome({ sideEffectsStarted: false, outcome: 'not-started' })).toBe('not-started');
        expect(resolveManagedOperationOutcome({ sideEffectsStarted: true, outcome: 'not-started' })).toBe('unknown');
    });
    test('an old proxy cannot regain access when a later facade wraps the same page', () => {
        const state = { clicks: 0 };
        const page = createStubPage(state);
        const leaseA = new ManagedExecutionLease();
        const facadeA = createFacade({ page, lease: leaseA });
        const oldPage = facadeA.wrapPage(page);
        leaseA.release();
        const leaseB = new ManagedExecutionLease();
        const facadeB = createFacade({ page, lease: leaseB });
        const newPage = facadeB.wrapPage(page);
        expect(() => oldPage.locator('#button')).toThrow('lease has expired');
        expect(() => oldPage.frames()).toThrow('lease has expired');
        newPage.locator('#button').click();
        expect(state.clicks).toBe(1);
    });
    test('known frame and element handle chains stay wrapped and destructive calls stay guarded', async () => {
        const state = { clicks: 0 };
        const page = createStubPage(state);
        const lease = new ManagedExecutionLease();
        const facade = createFacade({ page, lease });
        const wrappedPage = facade.wrapPage(page);
        expect(wrappedPage.keyboard).toBeUndefined();
        expect(wrappedPage.mouse).toBeUndefined();
        const wrappedFrame = wrappedPage.frames()[0];
        expect(wrappedFrame.page()).toBe(wrappedPage);
        expect(() => wrappedFrame.page().close()).toThrow('page.close');
        expect(() => wrappedFrame.page().context().newPage()).toThrow('context.newPage');
        expect(() => wrappedFrame.page().context().getExistingCDPSession(wrappedPage)).toThrow('getCDPSession');
        expect(() => wrappedFrame.page().context().browser()?.close()).toThrow('browser.close');
        const wrappedElement = await wrappedPage.locator('#button').elementHandle();
        expect(wrappedElement).not.toBeNull();
        expect((await wrappedElement?.ownerFrame())?.page()).toBe(wrappedPage);
    });
    test('request timers are cleared and cannot issue a later page action', async () => {
        const state = { clicks: 0 };
        const page = createStubPage(state);
        const lease = new ManagedExecutionLease();
        const facade = createFacade({ page, lease });
        const timers = new ManagedTimerScope(lease);
        const oldPage = facade.wrapPage(page);
        timers.setTimeout(() => {
            oldPage.locator('#button').click();
        }, 10);
        lease.release();
        timers.dispose();
        await new Promise((resolve) => {
            setTimeout(resolve, 40);
        });
        expect(state.clicks).toBe(0);
        expect(() => oldPage.locator('#button')).toThrow('lease has expired');
    });
    test('leased CDP sessions reject old sends and remove listeners after release', async () => {
        const cdp = createStubCDPSession();
        const leaseA = new ManagedExecutionLease();
        const sessionA = new LeasedCDPSession({ session: cdp.session, lease: leaseA });
        let callbackCalls = 0;
        const callback = () => {
            callbackCalls += 1;
        };
        sessionA.on('Runtime.consoleAPICalled', callback);
        leaseA.release();
        cdp.getRuntimeCallback()?.(undefined);
        expect(callbackCalls).toBe(0);
        await expect(sessionA.send('Runtime.enable')).rejects.toThrow('lease has expired');
        sessionA.dispose();
        expect(cdp.getOnCount()).toBe(1);
        expect(cdp.getOffCount()).toBe(1);
        const leaseB = new ManagedExecutionLease();
        const sessionB = new LeasedCDPSession({ session: cdp.session, lease: leaseB });
        await sessionB.send('Runtime.enable');
        expect(cdp.getSendCount()).toBe(1);
        sessionB.dispose();
    });
    test('async timer callback rejection is captured instead of becoming unhandled', async () => {
        const lease = new ManagedExecutionLease();
        const timers = new ManagedTimerScope(lease);
        timers.setTimeout(async () => {
            throw new Error('async timer failure');
        }, 5);
        await new Promise((resolve) => {
            setTimeout(resolve, 30);
        });
        expect(lease.isActive()).toBe(true);
        timers.dispose();
    });
});
//# sourceMappingURL=managed-executor-lease.test.js.map