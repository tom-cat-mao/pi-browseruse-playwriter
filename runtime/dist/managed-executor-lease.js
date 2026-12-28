export class ManagedExecutionLease {
    active = true;
    isActive() {
        return this.active;
    }
    assertActive() {
        if (!this.active) {
            throw new Error('Managed raw execution lease has expired; future browser control calls are rejected');
        }
    }
    release() {
        this.active = false;
    }
}
export class ManagedTimerScope {
    lease;
    timeouts = new Set();
    intervals = new Set();
    constructor(lease) {
        this.lease = lease;
    }
    setTimeout(handler, delay) {
        this.lease.assertActive();
        const callback = timerCallback(handler);
        const timer = setTimeout(() => {
            if (!this.lease.isActive()) {
                return;
            }
            callback();
            this.timeouts.delete(timer);
        }, delay);
        this.timeouts.add(timer);
        return timer;
    }
    clearTimeout(timer) {
        clearTimeout(timer);
        this.timeouts.delete(timer);
    }
    setInterval(handler, delay) {
        this.lease.assertActive();
        const callback = timerCallback(handler);
        const timer = setInterval(() => {
            if (!this.lease.isActive()) {
                return;
            }
            callback();
        }, delay);
        this.intervals.add(timer);
        return timer;
    }
    clearInterval(timer) {
        clearInterval(timer);
        this.intervals.delete(timer);
    }
    dispose() {
        this.timeouts.forEach((timer) => {
            clearTimeout(timer);
        });
        this.intervals.forEach((timer) => {
            clearInterval(timer);
        });
        this.timeouts.clear();
        this.intervals.clear();
    }
}
export class LeasedCDPSession {
    session;
    lease;
    subscriptions = [];
    constructor({ session, lease }) {
        this.session = session;
        this.lease = lease;
    }
    async send(method, params, sessionId) {
        this.lease.assertActive();
        return await this.session.send(method, params, sessionId);
    }
    on(event, callback) {
        this.lease.assertActive();
        const leasedCallback = (params) => {
            if (!this.lease.isActive()) {
                return;
            }
            callback(params);
        };
        this.session.on(event, leasedCallback);
        this.subscriptions.push({
            event: String(event),
            original: callback,
            remove: () => {
                this.session.off(event, leasedCallback);
            },
        });
        return this;
    }
    off(event, callback) {
        const index = this.subscriptions.findIndex((subscription) => {
            return subscription.event === String(event) && subscription.original === callback;
        });
        if (index >= 0) {
            const [subscription] = this.subscriptions.splice(index, 1);
            subscription.remove();
        }
        return this;
    }
    async detach() {
        this.lease.assertActive();
        await this.session.detach();
    }
    dispose() {
        const subscriptions = this.subscriptions.splice(0, this.subscriptions.length);
        subscriptions.forEach((subscription) => {
            try {
                subscription.remove();
            }
            catch (error) {
                console.error('[managed-executor] failed to remove CDP listener:', error);
            }
        });
    }
}
function timerCallback(handler) {
    if (typeof handler !== 'function') {
        throw new TypeError('Managed raw execution timers require a function callback');
    }
    return () => {
        try {
            const result = handler();
            void Promise.resolve(result).catch((error) => {
                console.error('[managed-executor] request-scoped timer callback failed:', error);
            });
        }
        catch (error) {
            console.error('[managed-executor] request-scoped timer callback failed:', error);
        }
    };
}
//# sourceMappingURL=managed-executor-lease.js.map