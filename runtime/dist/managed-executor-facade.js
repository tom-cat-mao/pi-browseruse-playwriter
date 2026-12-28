const PAGE_LOCATOR_METHODS = new Set([
    'getByAltText',
    'getByLabel',
    'getByPlaceholder',
    'getByRole',
    'getByTestId',
    'getByText',
    'getByTitle',
    'locator',
]);
const PAGE_FRAME_METHODS = new Set(['frame', 'frames', 'mainFrame']);
const PAGE_FRAME_LOCATOR_METHODS = new Set(['frameLocator']);
const PAGE_ELEMENT_METHODS = new Set(['$', '$$', 'waitForSelector']);
const LOCATOR_METHODS = new Set([
    'and',
    'describe',
    'filter',
    'first',
    'getByAltText',
    'getByLabel',
    'getByPlaceholder',
    'getByRole',
    'getByTestId',
    'getByText',
    'getByTitle',
    'last',
    'locator',
    'nth',
    'or',
]);
const LOCATOR_ELEMENT_METHODS = new Set(['elementHandle', 'elementHandles']);
const FRAME_LOCATOR_METHODS = new Set([
    'getByAltText',
    'getByLabel',
    'getByPlaceholder',
    'getByRole',
    'getByTestId',
    'getByText',
    'getByTitle',
    'locator',
]);
const ELEMENT_METHODS = new Set(['$', '$$', 'contentFrame', 'ownerFrame']);
const EVENT_METHODS = new Set(['addListener', 'on', 'once', 'prependListener']);
const REMOVE_EVENT_METHODS = new Set(['off', 'removeListener']);
/**
 * Keep the escape hatch Playwright-shaped while preventing it from acquiring
 * or destroying browser resources. The relay remains the authoritative target
 * boundary; this facade only prevents the most direct context/browser/page
 * escape paths. It is intentionally not a language sandbox: page.evaluate
 * still runs JavaScript in the selected page, and Playwright objects expose
 * their normal non-destructive APIs.
 */
export class ManagedPlaywrightFacade {
    context;
    browser;
    allowedTargetIds;
    lease;
    pageProxies = new WeakMap();
    pageRaws = new WeakMap();
    contextProxies = new WeakMap();
    contextRaws = new WeakMap();
    browserProxies = new WeakMap();
    browserRaws = new WeakMap();
    locatorProxies = new WeakMap();
    locatorRaws = new WeakMap();
    frameProxies = new WeakMap();
    frameRaws = new WeakMap();
    frameLocatorProxies = new WeakMap();
    frameLocatorRaws = new WeakMap();
    elementProxies = new WeakMap();
    elementRaws = new WeakMap();
    listenerWrappers = new WeakMap();
    eventSubscriptions = [];
    constructor(options) {
        this.context = options.context;
        this.browser = options.browser;
        this.allowedTargetIds = options.allowedTargetIds;
        this.lease = options.lease;
    }
    wrapPage(page) {
        const existing = this.pageProxies.get(page);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(page, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (property === 'close') {
                    return this.forbidden('page.close');
                }
                if (property === 'keyboard' || property === 'mouse' || property === 'touchscreen') {
                    return undefined;
                }
                if (property === 'context') {
                    return () => {
                        this.assertActive();
                        return this.wrapContext(target.context());
                    };
                }
                if (property === 'locator' || (typeof property === 'string' && PAGE_LOCATOR_METHODS.has(property))) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapLocatorResult(result);
                    };
                }
                if (typeof property === 'string' && PAGE_FRAME_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapFrameResult(result);
                    };
                }
                if (typeof property === 'string' && PAGE_FRAME_LOCATOR_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapFrameLocator(result);
                    };
                }
                if (typeof property === 'string' && PAGE_ELEMENT_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapElementResult(result);
                    };
                }
                if (typeof property === 'string' && EVENT_METHODS.has(property)) {
                    return (...args) => {
                        return this.invokeEventMethod({ target, property, args });
                    };
                }
                if (typeof property === 'string' && REMOVE_EVENT_METHODS.has(property)) {
                    return (...args) => {
                        return this.invokeRemoveEventMethod({ target, property, args });
                    };
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    if (property === 'waitForEvent' && args[0] === 'popup') {
                        return this.wrapPageResult(result);
                    }
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.pageProxies.set(page, proxy);
        this.pageRaws.set(proxy, page);
        return proxy;
    }
    wrapContext(context) {
        const existing = this.contextProxies.get(context);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(context, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (property === 'close' || property === 'newPage' || property === 'newCDPSession') {
                    return this.forbidden(`context.${String(property)}`);
                }
                if (property === 'browser') {
                    return () => {
                        this.assertActive();
                        return this.wrapBrowser(target.browser() ?? this.browser);
                    };
                }
                if (property === 'pages') {
                    return () => {
                        this.assertActive();
                        return target
                            .pages()
                            .filter((page) => this.isAllowedPage(page))
                            .map((page) => this.wrapPage(page));
                    };
                }
                if (typeof property === 'string' && EVENT_METHODS.has(property)) {
                    return (...args) => {
                        return this.invokeEventMethod({ target, property, args });
                    };
                }
                if (typeof property === 'string' && REMOVE_EVENT_METHODS.has(property)) {
                    return (...args) => {
                        return this.invokeRemoveEventMethod({ target, property, args });
                    };
                }
                if (property === 'getExistingCDPSession') {
                    return this.forbidden('context.getExistingCDPSession; use getCDPSession({ page })');
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    if (property === 'waitForEvent' && args[0] === 'page') {
                        return this.wrapPageResult(result);
                    }
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.contextProxies.set(context, proxy);
        this.contextRaws.set(proxy, context);
        return proxy;
    }
    wrapBrowser(browser) {
        const existing = this.browserProxies.get(browser);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(browser, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (property === 'close' || property === 'newContext' || property === 'newPage') {
                    return this.forbidden(`browser.${String(property)}`);
                }
                if (property === 'contexts') {
                    return () => {
                        this.assertActive();
                        return target.contexts().map((context) => {
                            return this.wrapContext(context);
                        });
                    };
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.browserProxies.set(browser, proxy);
        this.browserRaws.set(proxy, browser);
        return proxy;
    }
    wrapLocator(locator) {
        const existing = this.locatorProxies.get(locator);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(locator, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (property === 'page') {
                    return () => {
                        this.assertActive();
                        return this.wrapPage(target.page());
                    };
                }
                if (property === 'ownerFrame') {
                    return (...args) => {
                        this.assertActive();
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapFrameResult(result);
                    };
                }
                if (property === 'contentFrame') {
                    return (...args) => {
                        this.assertActive();
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapFrameLocatorResult(result);
                    };
                }
                if (typeof property === 'string' && LOCATOR_ELEMENT_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapElementResult(result);
                    };
                }
                if (typeof property === 'string' && LOCATOR_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapLocatorResult(result);
                    };
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.locatorProxies.set(locator, proxy);
        this.locatorRaws.set(proxy, locator);
        return proxy;
    }
    wrapFrame(frame) {
        const existing = this.frameProxies.get(frame);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(frame, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (property === 'page') {
                    return () => {
                        this.assertActive();
                        return this.wrapPage(target.page());
                    };
                }
                if (typeof property === 'string' && FRAME_LOCATOR_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapLocatorResult(result);
                    };
                }
                if (property === 'frameLocator') {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapFrameLocator(result);
                    };
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.frameProxies.set(frame, proxy);
        this.frameRaws.set(proxy, frame);
        return proxy;
    }
    wrapFrameLocator(frameLocator) {
        const existing = this.frameLocatorProxies.get(frameLocator);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(frameLocator, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (typeof property === 'string' && FRAME_LOCATOR_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        return this.wrapLocatorResult(result);
                    };
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.frameLocatorProxies.set(frameLocator, proxy);
        this.frameLocatorRaws.set(proxy, frameLocator);
        return proxy;
    }
    wrapElement(element) {
        const existing = this.elementProxies.get(element);
        if (existing) {
            return existing;
        }
        const proxy = new Proxy(element, {
            get: (target, property) => {
                if (isPrivateProperty(property)) {
                    return undefined;
                }
                if (typeof property === 'string' && ELEMENT_METHODS.has(property)) {
                    return (...args) => {
                        const result = this.invoke({ target, property, args: this.unwrapArguments(args) });
                        if (property === 'contentFrame' || property === 'ownerFrame') {
                            return this.wrapFrameResult(result);
                        }
                        return this.wrapElementResult(result);
                    };
                }
                const value = Reflect.get(target, property, target);
                if (!isCallable(value)) {
                    return this.wrapGeneralResult(value);
                }
                return (...args) => {
                    const result = this.invoke({ target, property, args: this.unwrapArguments(args), method: value });
                    return this.wrapGeneralResult(result);
                };
            },
        });
        this.elementProxies.set(element, proxy);
        this.elementRaws.set(proxy, element);
        return proxy;
    }
    unwrapPage(page) {
        return this.pageRaws.get(page) ?? page;
    }
    assertActive() {
        this.lease?.assertActive();
    }
    dispose() {
        this.eventSubscriptions.forEach((subscription) => {
            const remover = Reflect.get(subscription.target, 'removeListener', subscription.target);
            if (!isCallable(remover)) {
                return;
            }
            try {
                Reflect.apply(remover, subscription.target, [subscription.event, subscription.listener]);
            }
            catch (error) {
                console.error('[managed-executor] failed to remove raw listener:', error);
            }
        });
        this.eventSubscriptions.length = 0;
    }
    unwrapContext(context) {
        return this.contextRaws.get(context) ?? context;
    }
    unwrapLocator(locator) {
        return this.locatorRaws.get(locator) ?? locator;
    }
    unwrapFrame(frame) {
        return this.frameRaws.get(frame) ?? frame;
    }
    isAllowedPage(page) {
        this.assertActive();
        const targetId = page.targetId();
        return targetId !== undefined && this.allowedTargetIds.has(targetId);
    }
    wrapGeneralResult(value) {
        if (value === this.context) {
            return this.wrapContext(this.context);
        }
        if (value === this.browser) {
            return this.wrapBrowser(this.browser);
        }
        if (isPromiseLike(value)) {
            return value.then((resolved) => {
                return this.wrapGeneralResult(resolved);
            });
        }
        if (Array.isArray(value)) {
            return value.map((entry) => {
                return this.wrapGeneralResult(entry);
            });
        }
        return value;
    }
    wrapPageResult(value) {
        if (isPromiseLike(value)) {
            return value.then((resolved) => {
                return this.wrapPageResult(resolved);
            });
        }
        if (isPageLike(value)) {
            return this.wrapPage(value);
        }
        return value;
    }
    wrapLocatorResult(value) {
        if (isPromiseLike(value)) {
            return value.then((resolved) => {
                return this.wrapLocatorResult(resolved);
            });
        }
        if (Array.isArray(value)) {
            return value.map((entry) => {
                return isLocatorLike(entry) ? this.wrapLocator(entry) : this.wrapElementResult(entry);
            });
        }
        if (isLocatorLike(value)) {
            return this.wrapLocator(value);
        }
        return value;
    }
    wrapFrameResult(value) {
        if (isPromiseLike(value)) {
            return value.then((resolved) => {
                return this.wrapFrameResult(resolved);
            });
        }
        if (Array.isArray(value)) {
            return value.map((entry) => {
                return isFrameLike(entry) ? this.wrapFrame(entry) : entry;
            });
        }
        if (isFrameLike(value)) {
            return this.wrapFrame(value);
        }
        return value;
    }
    wrapFrameLocatorResult(value) {
        if (isPromiseLike(value)) {
            return value.then((resolved) => {
                return this.wrapFrameLocatorResult(resolved);
            });
        }
        if (isFrameLocatorLike(value)) {
            return this.wrapFrameLocator(value);
        }
        return value;
    }
    wrapElementResult(value) {
        if (isPromiseLike(value)) {
            return value.then((resolved) => {
                return this.wrapElementResult(resolved);
            });
        }
        if (Array.isArray(value)) {
            return value.map((entry) => {
                return isElementLike(entry) ? this.wrapElement(entry) : entry;
            });
        }
        if (isElementLike(value)) {
            return this.wrapElement(value);
        }
        return value;
    }
    invokeEventMethod({ target, property, args, }) {
        const listener = args.at(-1);
        if (!isCallable(listener)) {
            return this.invoke({ target, property, args: this.unwrapArguments(args) });
        }
        const wrapper = (...eventArgs) => {
            if (this.lease && !this.lease.isActive()) {
                return undefined;
            }
            const wrappedArgs = eventArgs.map((eventArg) => {
                return this.wrapEventValue(eventArg);
            });
            if (wrappedArgs.some((eventArg) => eventArg === null)) {
                return undefined;
            }
            return listener(...wrappedArgs);
        };
        this.getListenerMap(target).set(listener, wrapper);
        const event = args[0];
        if (typeof event === 'string') {
            this.eventSubscriptions.push({ target, event, listener: wrapper });
        }
        const nextArgs = [...args.slice(0, -1), wrapper];
        return this.invoke({ target, property, args: this.unwrapArguments(nextArgs) });
    }
    invokeRemoveEventMethod({ target, property, args, }) {
        const listener = args.at(-1);
        const wrappedListener = isCallable(listener) ? this.getListenerMap(target).get(listener) : undefined;
        const nextArgs = wrappedListener ? [...args.slice(0, -1), wrappedListener] : args;
        const result = this.invoke({ target, property, args: this.unwrapArguments(nextArgs) });
        if (isCallable(listener)) {
            this.getListenerMap(target).delete(listener);
            const event = args[0];
            if (typeof event === 'string' && wrappedListener) {
                const subscriptionIndex = this.eventSubscriptions.findIndex((subscription) => {
                    return subscription.target === target && subscription.event === event && subscription.listener === wrappedListener;
                });
                if (subscriptionIndex >= 0) {
                    this.eventSubscriptions.splice(subscriptionIndex, 1);
                }
            }
        }
        return result;
    }
    getListenerMap(target) {
        const object = target;
        const existing = this.listenerWrappers.get(object);
        if (existing) {
            return existing;
        }
        const listeners = new Map();
        this.listenerWrappers.set(object, listeners);
        return listeners;
    }
    wrapEventValue(value) {
        if (isPageLike(value)) {
            if (!this.isAllowedPage(value)) {
                return null;
            }
            return this.wrapPage(value);
        }
        return this.wrapGeneralResult(value);
    }
    unwrapArguments(args) {
        return args.map((value) => {
            if (!isObject(value)) {
                return value;
            }
            return (this.pageRaws.get(value) ??
                this.contextRaws.get(value) ??
                this.browserRaws.get(value) ??
                this.locatorRaws.get(value) ??
                this.frameRaws.get(value) ??
                this.frameLocatorRaws.get(value) ??
                this.elementRaws.get(value) ??
                value);
        });
    }
    invoke({ target, property, args, method, }) {
        this.assertActive();
        return invoke({ target, property, args, method });
    }
    forbidden(operation) {
        return () => {
            throw new Error(`${operation} is not available in a managed executor; use the managed tabs API`);
        };
    }
}
function invoke({ target, property, args, method, }) {
    const callable = method ?? Reflect.get(target, property, target);
    if (!isCallable(callable)) {
        throw new Error(`Playwright member ${String(property)} is not callable`);
    }
    return Reflect.apply(callable, target, args);
}
function isCallable(value) {
    return typeof value === 'function';
}
function isPrivateProperty(property) {
    return typeof property === 'string' && property.startsWith('_');
}
function isObject(value) {
    return typeof value === 'object' && value !== null;
}
function isPromiseLike(value) {
    return isObject(value) && typeof Reflect.get(value, 'then') === 'function';
}
function isPageLike(value) {
    if (!isObject(value)) {
        return false;
    }
    const candidate = value;
    return (typeof candidate.targetId === 'function' &&
        typeof candidate.url === 'function' &&
        typeof candidate.context === 'function');
}
function isLocatorLike(value) {
    if (!isObject(value)) {
        return false;
    }
    const candidate = value;
    return typeof candidate.click === 'function' && typeof candidate.fill === 'function' && typeof candidate.page === 'function';
}
function isFrameLike(value) {
    if (!isObject(value)) {
        return false;
    }
    const candidate = value;
    return typeof candidate.frameId === 'function' && typeof candidate.page === 'function';
}
function isFrameLocatorLike(value) {
    if (!isObject(value)) {
        return false;
    }
    const candidate = value;
    return typeof candidate.locator === 'function' && typeof candidate.getByRole === 'function';
}
function isElementLike(value) {
    if (!isObject(value)) {
        return false;
    }
    const candidate = value;
    return typeof candidate.evaluate === 'function' && typeof candidate.contentFrame === 'function';
}
//# sourceMappingURL=managed-executor-facade.js.map