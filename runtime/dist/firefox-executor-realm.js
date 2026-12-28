import { Buffer } from 'buffer/index.js';
import { serializeBrowserJson } from './managed-executor-protocol.js';
import { createFirefoxFacade } from './firefox-executor-facade.js';
/** All script-visible objects are constructed by this bundle inside the execution context. */
globalThis.__createFirefoxExecutorRealm = (bridge) => {
    const globals = globalThis;
    const state = Object.create(null);
    let lease;
    const parseReply = (serialized) => {
        const reply = JSON.parse(serialized);
        if (!reply.ok) {
            const error = new Error(reply.error.message);
            error.code = reply.error.code;
            error.outcome = reply.error.outcome;
            throw error;
        }
        return reply.value;
    };
    const call = (request) => {
        return parseReply(bridge({ request: JSON.stringify(request) }));
    };
    const assertActive = (current) => {
        if (!current.active)
            throw Object.assign(new Error('This Firefox execute lease ended; create fresh page and locators'), { code: 'unsupported-capability' });
    };
    const release = () => {
        if (!lease)
            return;
        lease.active = false;
        for (const id of lease.timers)
            call({ kind: 'timer.clear', id });
        lease.timers.clear();
    };
    const serialize = (value) => {
        const serialized = JSON.stringify(serializeBrowserJson(value));
        if (serialized === undefined)
            return 'null';
        if (serialized.length > 2_000_000)
            throw new Error('Firefox execute result exceeds 2 MB; return fewer fields');
        return serialized;
    };
    const createTimer = (options) => {
        assertActive(options.current);
        if (typeof options.handler !== 'function')
            throw new TypeError('Execute timer callbacks must be functions');
        const handler = options.handler;
        const delay = options.delay ?? 0;
        if (typeof delay !== 'number' || !Number.isFinite(delay) || delay < 0 || delay > 5_000)
            throw new TypeError('Execute timers require a delay between 0 and 5000 ms');
        let id = 0;
        id = parseReply(bridge({
            request: JSON.stringify({ kind: 'timer.create', delay, interval: options.interval }),
            respond: () => {
                if (!options.interval)
                    options.current.timers.delete(id);
                if (options.current.active)
                    handler();
            },
        }));
        options.current.timers.add(id);
        return id;
    };
    const consoleMethods = {};
    for (const method of ['log', 'info', 'warn', 'error', 'debug', 'dir', 'table']) {
        consoleMethods[method] = (...args) => {
            const line = args.map((value) => {
                if (typeof value === 'string')
                    return value;
                try {
                    return serialize(value);
                }
                catch {
                    return '[unserializable]';
                }
            }).join(' ');
            call({ kind: 'log', line: `[${method}] ${line.slice(0, 4_000)}` });
        };
    }
    class RealmTextEncoder {
        encoding = 'utf-8';
        encode(value = '') { return Uint8Array.from(Buffer.from(String(value), 'utf8')); }
        encodeInto(source, destination) {
            let read = 0;
            let written = 0;
            for (const character of String(source)) {
                const bytes = this.encode(character);
                if (written + bytes.length > destination.length)
                    break;
                destination.set(bytes, written);
                written += bytes.length;
                read += character.length;
            }
            return { read, written };
        }
    }
    class RealmTextDecoder {
        encoding;
        fatal;
        ignoreBOM;
        constructor(...args) {
            const result = call({ kind: 'decoder.info', label: args[0] ?? 'utf-8', options: args[1] ?? {} });
            this.encoding = result.encoding;
            this.fatal = result.fatal;
            this.ignoreBOM = result.ignoreBOM;
        }
        decode(...args) {
            if (args[1]?.stream)
                throw new Error('Streaming TextDecoder is not supported by Firefox execute');
            const input = args[0];
            const bytes = input === undefined ? new Uint8Array() : ArrayBuffer.isView(input)
                ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
            return call({ kind: 'decoder.decode', label: this.encoding, options: { fatal: this.fatal, ignoreBOM: this.ignoreBOM }, bytes: Array.from(bytes) });
        }
    }
    class RealmURLSearchParams {
        value;
        changed;
        current;
        constructor(input = '') {
            const normalized = input instanceof RealmURLSearchParams ? input.toString() : input;
            this.value = call({ kind: 'params', value: normalized, method: 'toString', args: [] });
        }
        bind(options) { this.changed = options.changed; this.current = options.current; }
        invoke(options) {
            const response = call({ kind: 'params', value: this.current?.() ?? this.value, ...options });
            this.value = response.value;
            if (['append', 'delete', 'set', 'sort'].includes(options.method))
                this.changed?.(this.value);
            return response.result;
        }
        append(...args) { this.invoke({ method: 'append', args }); }
        delete(...args) { this.invoke({ method: 'delete', args }); }
        set(...args) { this.invoke({ method: 'set', args }); }
        get(name) { return this.invoke({ method: 'get', args: [name] }); }
        getAll(name) { return this.invoke({ method: 'getAll', args: [name] }); }
        has(...args) { return this.invoke({ method: 'has', args }); }
        sort() { this.invoke({ method: 'sort', args: [] }); }
        toString() { return call({ kind: 'params', value: this.current?.() ?? this.value, method: 'toString', args: [] }); }
        *entries() {
            let index = 0;
            while (true) {
                const entries = this.invoke({ method: 'entries', args: [] });
                if (index >= entries.length)
                    return;
                yield entries[index++];
            }
        }
        *keys() { for (const [key] of this.entries())
            yield key; }
        *values() { for (const [, value] of this.entries())
            yield value; }
        [Symbol.iterator]() { return this.entries(); }
        get size() { return Array.from(this.entries()).length; }
        forEach(callback) {
            for (const [key, value] of this.entries())
                callback(value, key, this);
        }
    }
    class RealmURL {
        fields;
        params;
        constructor(...args) {
            this.fields = call({ kind: 'url', input: String(args[0]), base: args[1] === undefined ? undefined : String(args[1]) });
        }
        setField(options) {
            this.fields = call({ kind: 'url', input: this.fields.href, ...options });
        }
        get href() { return this.fields.href; }
        set href(value) { this.setField({ key: 'href', value: String(value) }); }
        get origin() { return this.fields.origin; }
        get protocol() { return this.fields.protocol; }
        set protocol(value) { this.setField({ key: 'protocol', value: String(value) }); }
        get host() { return this.fields.host; }
        set host(value) { this.setField({ key: 'host', value: String(value) }); }
        get hostname() { return this.fields.hostname; }
        set hostname(value) { this.setField({ key: 'hostname', value: String(value) }); }
        get port() { return this.fields.port; }
        set port(value) { this.setField({ key: 'port', value: String(value) }); }
        get pathname() { return this.fields.pathname; }
        set pathname(value) { this.setField({ key: 'pathname', value: String(value) }); }
        get search() { return this.fields.search; }
        set search(value) { this.setField({ key: 'search', value: String(value) }); }
        get hash() { return this.fields.hash; }
        set hash(value) { this.setField({ key: 'hash', value: String(value) }); }
        get username() { return this.fields.username; }
        set username(value) { this.setField({ key: 'username', value: String(value) }); }
        get password() { return this.fields.password; }
        set password(value) { this.setField({ key: 'password', value: String(value) }); }
        get searchParams() {
            this.params ??= new RealmURLSearchParams(this.fields.search);
            this.params.bind({ changed: (value) => { this.search = value; }, current: () => { return this.fields.search; } });
            return this.params;
        }
        toString() { return this.href; }
        toJSON() { return this.href; }
    }
    return {
        begin: (serialized) => {
            release();
            const metadata = JSON.parse(serialized);
            const current = { active: true, timers: new Set() };
            lease = current;
            const send = (command) => {
                assertActive(current);
                return new Promise((resolve, reject) => {
                    bridge({ request: JSON.stringify({ kind: 'dom', command }), respond: (serializedReply) => {
                            try {
                                resolve(parseReply(serializedReply));
                            }
                            catch (error) {
                                reject(error);
                            }
                        } });
                });
            };
            const facade = createFirefoxFacade({ ...metadata, send, assertActive: () => { assertActive(current); } });
            state.page = facade.page;
            state.context = facade.context;
            Object.assign(globals, facade.globals, {
                page: facade.page, context: facade.context, state, console: consoleMethods,
                Buffer, TextEncoder: RealmTextEncoder, TextDecoder: RealmTextDecoder, URL: RealmURL, URLSearchParams: RealmURLSearchParams,
                atob: (value) => { return Buffer.from(String(value), 'base64').toString('latin1'); },
                btoa: (value) => { return Buffer.from(String(value), 'latin1').toString('base64'); },
                crypto: Object.freeze({ randomUUID: () => { return call({ kind: 'uuid' }); } }),
                setTimeout: (...args) => { return createTimer({ current, handler: args[0], delay: args[1], interval: false }); },
                setInterval: (...args) => { return createTimer({ current, handler: args[0], delay: args[1], interval: true }); },
                clearTimeout: (id) => { current.timers.delete(id); call({ kind: 'timer.clear', id }); },
                clearInterval: (id) => { current.timers.delete(id); call({ kind: 'timer.clear', id }); },
                process: Object.freeze({ cwd: () => { return metadata.cwd; }, platform: metadata.platform, versions: Object.freeze({ node: metadata.nodeVersion }) }),
            });
        },
        release,
        serialize,
    };
};
//# sourceMappingURL=firefox-executor-realm.js.map