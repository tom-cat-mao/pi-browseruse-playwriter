(() => {
  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/rdt-hook-BZMdLD7S.js
  var e = `0.5.27`;
  var t = `bippy-${e}`;
  var n = Object.defineProperty;
  var r = Object.prototype.hasOwnProperty;
  var i = () => {};
  var a = (e) => {
    try {
      let t = Function.prototype.toString.call(e);
      t.indexOf(`^_^`) > -1 && setTimeout(() => {
        throw Error(`React is running in production mode, but dead code elimination has not been applied. Read how to correctly configure React for production: https://reactjs.org/link/perf-use-production-build`);
      });
    } catch {}
  };
  var o = (e = h()) => (`getFiberRoots` in e);
  var s = false;
  var c;
  var l = (e = h()) => s ? true : (typeof e.inject == `function` && (c = e.inject.toString()), !!c?.includes(`(injected)`));
  var u = new Set;
  var d = new Set;
  var f = (e) => {
    let r = new Map, o = 0, s = { _instrumentationIsActive: false, _instrumentationSource: t, checkDCE: a, hasUnsupportedRendererAttached: false, inject(e) {
      let t = ++o;
      return r.set(t, e), d.add(e), s._instrumentationIsActive || (s._instrumentationIsActive = true, u.forEach((e) => e())), t;
    }, on: i, onCommitFiberRoot: i, onCommitFiberUnmount: i, onPostCommitFiberRoot: i, renderers: r, supportsFiber: true, supportsFlight: true };
    try {
      n(globalThis, `__REACT_DEVTOOLS_GLOBAL_HOOK__`, { configurable: true, enumerable: true, get() {
        return s;
      }, set(t) {
        if (t && typeof t == `object`) {
          let n = s.renderers;
          s = t, n.size > 0 && (n.forEach((e, n) => {
            d.add(e), t.renderers.set(n, e);
          }), p(e));
        }
      } });
      let t = window.hasOwnProperty, r = false;
      n(window, `hasOwnProperty`, { configurable: true, value: function(...e) {
        try {
          if (!r && e[0] === `__REACT_DEVTOOLS_GLOBAL_HOOK__`)
            return globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = undefined, r = true, -0;
        } catch {}
        return t.apply(this, e);
      }, writable: true });
    } catch {
      p(e);
    }
    return s;
  };
  var p = (e) => {
    e && u.add(e);
    try {
      let n = globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
      if (!n)
        return;
      if (!n._instrumentationSource) {
        n.checkDCE = a, n.supportsFiber = true, n.supportsFlight = true, n.hasUnsupportedRendererAttached = false, n._instrumentationSource = t, n._instrumentationIsActive = false;
        let e = o(n);
        if (e || (n.on = i), n.renderers.size) {
          n._instrumentationIsActive = true, u.forEach((e) => e());
          return;
        }
        let r = n.inject, c = l(n);
        if (c && !e) {
          s = true;
          let e = n.inject({ scheduleRefresh() {} });
          e && (n._instrumentationIsActive = true);
        }
        n.inject = (e) => {
          let t = r(e);
          return d.add(e), c && n.renderers.set(t, e), n._instrumentationIsActive = true, u.forEach((e) => e()), t;
        };
      }
      (n.renderers.size || n._instrumentationIsActive || l()) && e?.();
    } catch {}
  };
  var m = () => r.call(globalThis, `__REACT_DEVTOOLS_GLOBAL_HOOK__`);
  var h = (e) => m() ? (p(e), globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__) : f(e);
  var g = () => !!(typeof window < `u` && (window.document?.createElement || window.navigator?.product === `ReactNative`));
  var _ = () => {
    try {
      g() && h();
    } catch {}
  };

  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/install-hook-only-BOBPiBkc.js
  _();

  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/core-coQbWNwP.js
  var a2 = 0;
  var o2 = 1;
  var c2 = 5;
  var f2 = 11;
  var p2 = 13;
  var m2 = 14;
  var h2 = 15;
  var ee = 16;
  var te = 19;
  var y = 26;
  var b = 27;
  var ne = 28;
  var re = 30;
  var ie = 2;
  var ae = 4096;
  var oe = 4;
  var se = 16;
  var ce = 32;
  var le = 1024;
  var ue = 8192;
  var O = ie | oe | se | ce | ae | ue | le;
  var k = (e) => {
    switch (e.tag) {
      case c2:
      case y:
      case b:
        return true;
      default:
        return typeof e.type == `string`;
    }
  };
  var pe = (e) => {
    switch (e.tag) {
      case o2:
      case f2:
      case a2:
      case m2:
      case h2:
        return true;
      default:
        return false;
    }
  };
  function N(e, t, n = false) {
    if (!e)
      return null;
    let r = t(e);
    if (r instanceof Promise)
      return (async () => {
        if (await r === true)
          return e;
        let i = n ? e.return : e.child;
        for (;i; ) {
          let e = await F(i, t, n);
          if (e)
            return e;
          i = n ? null : i.sibling;
        }
        return null;
      })();
    if (r === true)
      return e;
    let i = n ? e.return : e.child;
    for (;i; ) {
      let e = P(i, t, n);
      if (e)
        return e;
      i = n ? null : i.sibling;
    }
    return null;
  }
  var P = (e, t, n = false) => {
    if (!e)
      return null;
    if (t(e) === true)
      return e;
    let r = n ? e.return : e.child;
    for (;r; ) {
      let e = P(r, t, n);
      if (e)
        return e;
      r = n ? null : r.sibling;
    }
    return null;
  };
  var F = async (e, t, n = false) => {
    if (!e)
      return null;
    if (await t(e) === true)
      return e;
    let r = n ? e.return : e.child;
    for (;r; ) {
      let e = await F(r, t, n);
      if (e)
        return e;
      r = n ? null : r.sibling;
    }
    return null;
  };
  var I = (e) => {
    let t = e;
    return typeof t == `function` ? t : typeof t == `object` && t ? I(t.type || t.render) : null;
  };
  var Te = (e) => {
    let t = e;
    if (typeof t == `string`)
      return t;
    if (typeof t != `function` && !(typeof t == `object` && t))
      return null;
    let n = t.displayName || t.name || null;
    if (n)
      return n;
    let r = I(t);
    return r && (r.displayName || r.name) || null;
  };
  var z = new WeakMap;
  var K = new WeakMap;
  var Pe = (e) => {
    let n = h();
    for (let t of n.renderers.values())
      try {
        let n = t.findFiberByHostInstance?.(e);
        if (n)
          return n;
      } catch {}
    if (typeof e == `object` && e) {
      if (`_reactRootContainer` in e)
        return e._reactRootContainer?._internalRoot?.current?.child;
      for (let t in e)
        if (t.startsWith(`__reactContainer$`) || t.startsWith(`__reactInternalInstance$`) || t.startsWith(`__reactFiber`))
          return e[t] || null;
    }
    return null;
  };
  var Fe = Error();
  var $ = new Set;

  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/source.js
  var g3 = Object.create;
  var _3 = Object.defineProperty;
  var v2 = Object.getOwnPropertyDescriptor;
  var y2 = Object.getOwnPropertyNames;
  var b2 = Object.getPrototypeOf;
  var x2 = Object.prototype.hasOwnProperty;
  var S2 = (e, t) => () => (t || e((t = { exports: {} }).exports, t), t.exports);
  var ee2 = (e, t, n, r) => {
    if (t && typeof t == `object` || typeof t == `function`)
      for (var i = y2(t), a = 0, o = i.length, s;a < o; a++)
        s = i[a], !x2.call(e, s) && s !== n && _3(e, s, { get: ((e) => t[e]).bind(null, s), enumerable: !(r = v2(t, s)) || r.enumerable });
    return e;
  };
  var C2 = (e, t, n) => (n = e == null ? {} : g3(b2(e)), ee2(t || !e || !e.__esModule ? _3(n, `default`, { value: e, enumerable: true }) : n, e));
  var w2 = /^[a-zA-Z][a-zA-Z\d+\-.]*:/;
  var te2 = [`rsc://`, `file:///`, `webpack://`, `webpack-internal://`, `node:`, `turbopack://`, `metro://`, `/app-pages-browser/`];
  var T2 = `about://React/`;
  var ne2 = [`<anonymous>`, `eval`, ``];
  var re2 = /\.(jsx|tsx|ts|js)$/;
  var ie2 = /(\.min|bundle|chunk|vendor|vendors|runtime|polyfill|polyfills)\.(js|mjs|cjs)$|(chunk|bundle|vendor|vendors|runtime|polyfill|polyfills|framework|app|main|index)[-_.][A-Za-z0-9_-]{4,}\.(js|mjs|cjs)$|[\da-f]{8,}\.(js|mjs|cjs)$|[-_.][\da-f]{20,}\.(js|mjs|cjs)$|\/dist\/|\/build\/|\/.next\/|\/out\/|\/node_modules\/|\.webpack\.|\.vite\.|\.turbopack\./i;
  var ae2 = /^\?[\w~.\-]+(?:=[^&#]*)?(?:&[\w~.\-]+(?:=[^&#]*)?)*$/;
  var E = `(at Server)`;
  var oe2 = /(^|@)\S+:\d+/;
  var se2 = /^\s*at .*(\S+:\d+|\(native\))/m;
  var ce2 = /^(eval@)?(\[native code\])?$/;
  var D = (e, t) => {
    if (t?.includeInElement !== false) {
      let n = e.split(`
`), r = [];
      for (let e of n)
        if (/^\s*at\s+/.test(e)) {
          let t = A2(e, undefined)[0];
          t && r.push(t);
        } else if (/^\s*in\s+/.test(e)) {
          let t = e.replace(/^\s*in\s+/, ``).replace(/\s*\(at .*\)$/, ``);
          r.push({ functionName: t, source: e });
        } else if (e.match(oe2)) {
          let t = j2(e, undefined)[0];
          t && r.push(t);
        }
      return k2(r, t);
    }
    return e.match(se2) ? A2(e, t) : j2(e, t);
  };
  var O2 = (e) => {
    if (!e.includes(`:`))
      return [e, undefined, undefined];
    let t = /(.+?)(?::(\d+))?(?::(\d+))?$/, n = e.startsWith(`(`) && e.endsWith(`)`) ? e.slice(1, -1) : e, r = t.exec(n);
    return [r[1], r[2] || undefined, r[3] || undefined];
  };
  var k2 = (e, t) => t && t.slice != null ? Array.isArray(t.slice) ? e.slice(t.slice[0], t.slice[1]) : e.slice(0, t.slice) : e;
  var A2 = (e, t) => {
    let n = k2(e.split(`
`).filter((e) => !!e.match(se2)), t);
    return n.map((e) => {
      let t = e;
      t.includes(`(eval `) && (t = t.replace(/eval code/g, `eval`).replace(/(\(eval at [^()]*)|(,.*$)/g, ``));
      let n = t.replace(/^\s+/, ``).replace(/\(eval code/g, `(`).replace(/^.*?\s+/, ``), r = n.match(/ (\(.+\)$)/);
      n = r ? n.replace(r[0], ``) : n;
      let i = O2(r ? r[1] : n), a = r && n || undefined, o = [`eval`, `<anonymous>`].includes(i[0]) ? undefined : i[0];
      return { functionName: a, fileName: o, lineNumber: i[1] ? +i[1] : undefined, columnNumber: i[2] ? +i[2] : undefined, source: t };
    });
  };
  var j2 = (e, t) => {
    let n = k2(e.split(`
`).filter((e) => !e.match(ce2)), t);
    return n.map((e) => {
      let t = e;
      if (t.includes(` > eval`) && (t = t.replace(/ line (\d+)(?: > eval line \d+)* > eval:\d+:\d+/g, `:$1`)), !t.includes(`@`) && !t.includes(`:`))
        return { functionName: t };
      {
        let e = /(([^\n\r"\u2028\u2029]*".[^\n\r"\u2028\u2029]*"[^\n\r@\u2028\u2029]*(?:@[^\n\r"\u2028\u2029]*"[^\n\r@\u2028\u2029]*)*(?:[\n\r\u2028\u2029][^@]*)?)?[^@]*)@/, n = t.match(e), r = n && n[1] ? n[1] : undefined, i = O2(t.replace(e, ``));
        return { functionName: r, fileName: i[0], lineNumber: i[1] ? +i[1] : undefined, columnNumber: i[2] ? +i[2] : undefined, source: t };
      }
    });
  };
  var pe2 = S2((exports, t) => {
    (function(n, r) {
      typeof exports == `object` && t !== undefined ? r(exports) : typeof define == `function` && define.amd ? define([`exports`], r) : (n = typeof globalThis < `u` ? globalThis : n || self, r(n.sourcemapCodec = {}));
    })(undefined, function(e) {
      let t = 44, n = 59, r = `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/`, i = new Uint8Array(64), a = new Uint8Array(128);
      for (let e = 0;e < r.length; e++) {
        let t = r.charCodeAt(e);
        i[e] = t, a[t] = e;
      }
      function o(e, t) {
        let n = 0, r = 0, i = 0;
        do {
          let t = e.next();
          i = a[t], n |= (i & 31) << r, r += 5;
        } while (i & 32);
        let o = n & 1;
        return n >>>= 1, o && (n = -2147483648 | -n), t + n;
      }
      function s(e, t, n) {
        let r = t - n;
        r = r < 0 ? -r << 1 | 1 : r << 1;
        do {
          let t = r & 31;
          r >>>= 5, r > 0 && (t |= 32), e.write(i[t]);
        } while (r > 0);
        return t;
      }
      function c(e, n) {
        return e.pos >= n ? false : e.peek() !== t;
      }
      let l = 1024 * 16, u = typeof TextDecoder < `u` ? new TextDecoder : typeof Buffer < `u` ? { decode(e) {
        let t = Buffer.from(e.buffer, e.byteOffset, e.byteLength);
        return t.toString();
      } } : { decode(e) {
        let t = ``;
        for (let n = 0;n < e.length; n++)
          t += String.fromCharCode(e[n]);
        return t;
      } };

      class d {
        constructor() {
          this.pos = 0, this.out = ``, this.buffer = new Uint8Array(l);
        }
        write(e) {
          let { buffer: t } = this;
          t[this.pos++] = e, this.pos === l && (this.out += u.decode(t), this.pos = 0);
        }
        flush() {
          let { buffer: e, out: t, pos: n } = this;
          return n > 0 ? t + u.decode(e.subarray(0, n)) : t;
        }
      }

      class f {
        constructor(e) {
          this.pos = 0, this.buffer = e;
        }
        next() {
          return this.buffer.charCodeAt(this.pos++);
        }
        peek() {
          return this.buffer.charCodeAt(this.pos);
        }
        indexOf(e) {
          let { buffer: t, pos: n } = this, r = t.indexOf(e, n);
          return r === -1 ? t.length : r;
        }
      }
      let p = [];
      function m(e) {
        let { length: t } = e, n = new f(e), r = [], i = [], a = 0;
        for (;n.pos < t; n.pos++) {
          a = o(n, a);
          let e = o(n, 0);
          if (!c(n, t)) {
            let t = i.pop();
            t[2] = a, t[3] = e;
            continue;
          }
          let s = o(n, 0), l = o(n, 0), u = l & 1, d = u ? [a, e, 0, 0, s, o(n, 0)] : [a, e, 0, 0, s], f = p;
          if (c(n, t)) {
            f = [];
            do {
              let e = o(n, 0);
              f.push(e);
            } while (c(n, t));
          }
          d.vars = f, r.push(d), i.push(d);
        }
        return r;
      }
      function h(e) {
        let t = new d;
        for (let n = 0;n < e.length; )
          n = g(e, n, t, [0]);
        return t.flush();
      }
      function g(e, n, r, i) {
        let a = e[n], { 0: o, 1: c, 2: l, 3: u, 4: d, vars: f } = a;
        n > 0 && r.write(t), i[0] = s(r, o, i[0]), s(r, c, 0), s(r, d, 0);
        let p = a.length === 6 ? 1 : 0;
        s(r, p, 0), a.length === 6 && s(r, a[5], 0);
        for (let e of f)
          s(r, e, 0);
        for (n++;n < e.length; ) {
          let t = e[n], { 0: a, 1: o } = t;
          if (a > l || a === l && o >= u)
            break;
          n = g(e, n, r, i);
        }
        return r.write(t), i[0] = s(r, l, i[0]), s(r, u, 0), n;
      }
      function _(e) {
        let { length: t } = e, n = new f(e), r = [], i = [], a = 0, s = 0, l = 0, u = 0, d = 0, m = 0, h = 0, g = 0;
        do {
          let e = n.indexOf(`;`), t = 0;
          for (;n.pos < e; n.pos++) {
            if (t = o(n, t), !c(n, e)) {
              let e = i.pop();
              e[2] = a, e[3] = t;
              continue;
            }
            let f = o(n, 0), _ = f & 1, v = f & 2, y = f & 4, b = null, x = p, S;
            if (_) {
              let e = o(n, s);
              l = o(n, s === e ? l : 0), s = e, S = [a, t, 0, 0, e, l];
            } else
              S = [a, t, 0, 0];
            if (S.isScope = !!y, v) {
              let e = u, t = d;
              u = o(n, u);
              let r = e === u;
              d = o(n, r ? d : 0), m = o(n, r && t === d ? m : 0), b = [u, d, m];
            }
            if (S.callsite = b, c(n, e)) {
              x = [];
              do {
                h = a, g = t;
                let e = o(n, 0), r;
                if (e < -1) {
                  r = [[o(n, 0)]];
                  for (let t = -1;t > e; t--) {
                    let e = h;
                    h = o(n, h), g = o(n, h === e ? g : 0);
                    let t = o(n, 0);
                    r.push([t, h, g]);
                  }
                } else
                  r = [[e]];
                x.push(r);
              } while (c(n, e));
            }
            S.bindings = x, r.push(S), i.push(S);
          }
          a++, n.pos = e + 1;
        } while (n.pos < t);
        return r;
      }
      function v(e) {
        if (e.length === 0)
          return ``;
        let t = new d;
        for (let n = 0;n < e.length; )
          n = y(e, n, t, [0, 0, 0, 0, 0, 0, 0]);
        return t.flush();
      }
      function y(e, n, r, i) {
        let a = e[n], { 0: o, 1: c, 2: l, 3: u, isScope: d, callsite: f, bindings: p } = a;
        i[0] < o ? (b(r, i[0], o), i[0] = o, i[1] = 0) : n > 0 && r.write(t), i[1] = s(r, a[1], i[1]);
        let m = (a.length === 6 ? 1 : 0) | (f ? 2 : 0) | (d ? 4 : 0);
        if (s(r, m, 0), a.length === 6) {
          let { 4: e, 5: t } = a;
          e !== i[2] && (i[3] = 0), i[2] = s(r, e, i[2]), i[3] = s(r, t, i[3]);
        }
        if (f) {
          let { 0: e, 1: t, 2: n } = a.callsite;
          e === i[4] ? t !== i[5] && (i[6] = 0) : (i[5] = 0, i[6] = 0), i[4] = s(r, e, i[4]), i[5] = s(r, t, i[5]), i[6] = s(r, n, i[6]);
        }
        if (p)
          for (let e of p) {
            e.length > 1 && s(r, -e.length, 0);
            let t = e[0][0];
            s(r, t, 0);
            let n = o, i = c;
            for (let t = 1;t < e.length; t++) {
              let a = e[t];
              n = s(r, a[1], n), i = s(r, a[2], i), s(r, a[0], 0);
            }
          }
        for (n++;n < e.length; ) {
          let t = e[n], { 0: a, 1: o } = t;
          if (a > l || a === l && o >= u)
            break;
          n = y(e, n, r, i);
        }
        return i[0] < l ? (b(r, i[0], l), i[0] = l, i[1] = 0) : r.write(t), i[1] = s(r, u, i[1]), n;
      }
      function b(e, t, r) {
        do
          e.write(n);
        while (++t < r);
      }
      function x(e) {
        let { length: t } = e, n = new f(e), r = [], i = 0, a = 0, s = 0, l = 0, u = 0;
        do {
          let e = n.indexOf(`;`), t = [], d = true, f = 0;
          for (i = 0;n.pos < e; ) {
            let r;
            i = o(n, i), i < f && (d = false), f = i, c(n, e) ? (a = o(n, a), s = o(n, s), l = o(n, l), c(n, e) ? (u = o(n, u), r = [i, a, s, l, u]) : r = [i, a, s, l]) : r = [i], t.push(r), n.pos++;
          }
          d || S(t), r.push(t), n.pos = e + 1;
        } while (n.pos <= t);
        return r;
      }
      function S(e) {
        e.sort(ee);
      }
      function ee(e, t) {
        return e[0] - t[0];
      }
      function C(e) {
        let r = new d, i = 0, a = 0, o = 0, c = 0;
        for (let l = 0;l < e.length; l++) {
          let u = e[l];
          if (l > 0 && r.write(n), u.length === 0)
            continue;
          let d = 0;
          for (let e = 0;e < u.length; e++) {
            let n = u[e];
            e > 0 && r.write(t), d = s(r, n[0], d), n.length !== 1 && (i = s(r, n[1], i), a = s(r, n[2], a), o = s(r, n[3], o), n.length !== 4 && (c = s(r, n[4], c)));
          }
        }
        return r.flush();
      }
      e.decode = x, e.decodeGeneratedRanges = _, e.decodeOriginalScopes = m, e.encode = C, e.encodeGeneratedRanges = v, e.encodeOriginalScopes = h, Object.defineProperty(e, `__esModule`, { value: true });
    });
  });
  var F2 = C2(pe2(), 1);
  var I2 = /^[a-zA-Z][a-zA-Z\d+\-.]*:/;
  var me2 = /^data:application\/json[^,]+base64,/;
  var he2 = /(?:\/\/[@#][ \t]+sourceMappingURL=([^\s'"]+?)[ \t]*$)|(?:\/\*[@#][ \t]+sourceMappingURL=([^*]+?)[ \t]*(?:\*\/)[ \t]*$)/;
  var L2 = typeof WeakRef < `u`;
  var R = new Map;
  var z2 = new Map;
  var ge2 = (e) => L2 && e instanceof WeakRef;
  var B2 = (e, t, n, r) => {
    if (n < 0 || n >= e.length)
      return null;
    let i = e[n];
    if (!i || i.length === 0)
      return null;
    let a = null;
    for (let e of i)
      if (e[0] <= r)
        a = e;
      else
        break;
    if (!a || a.length < 4)
      return null;
    let [, o, s, c] = a;
    if (o === undefined || s === undefined || c === undefined)
      return null;
    let l = t[o];
    return l ? { columnNumber: c, fileName: l, lineNumber: s + 1 } : null;
  };
  var V2 = (e, t, n) => {
    if (e.sections) {
      let r = null;
      for (let i of e.sections)
        if (t > i.offset.line || t === i.offset.line && n >= i.offset.column)
          r = i;
        else
          break;
      if (!r)
        return null;
      let i = t - r.offset.line, a = t === r.offset.line ? n - r.offset.column : n;
      return B2(r.map.mappings, r.map.sources, i, a);
    }
    return B2(e.mappings, e.sources, t - 1, n);
  };
  var _e2 = (e, t) => {
    let n = t.split(`
`), r;
    for (let e = n.length - 1;e >= 0 && !r; e--) {
      let t = n[e].match(he2);
      t && (r = t[1] || t[2]);
    }
    if (!r)
      return null;
    let i = I2.test(r);
    if (!(me2.test(r) || i || r.startsWith(`/`))) {
      let t = e.split(`/`);
      t[t.length - 1] = r, r = t.join(`/`);
    }
    return r;
  };
  var ve2 = (e) => ({ file: e.file, mappings: (0, F2.decode)(e.mappings), names: e.names, sourceRoot: e.sourceRoot, sources: e.sources, sourcesContent: e.sourcesContent, version: 3 });
  var ye2 = (e) => {
    let t = e.sections.map(({ map: e, offset: t }) => ({ map: { ...e, mappings: (0, F2.decode)(e.mappings) }, offset: t })), n = new Set;
    for (let e of t)
      for (let t of e.map.sources)
        n.add(t);
    return { file: e.file, mappings: [], names: [], sections: t, sourceRoot: undefined, sources: Array.from(n), sourcesContent: undefined, version: 3 };
  };
  var H2 = (e) => {
    if (!e)
      return false;
    let t = e.trim();
    if (!t)
      return false;
    let n = t.match(I2);
    if (!n)
      return true;
    let r = n[0].toLowerCase();
    return r === `http:` || r === `https:`;
  };
  var U2 = async (e, t = fetch) => {
    if (!H2(e))
      return null;
    let n;
    try {
      let r = await t(e);
      n = await r.text();
    } catch {
      return null;
    }
    if (!n)
      return null;
    let r = _e2(e, n);
    if (!r || !H2(r))
      return null;
    try {
      let e = await t(r), n = await e.json();
      return `sections` in n ? ye2(n) : ve2(n);
    } catch {
      return null;
    }
  };
  var W2 = async (e, t = true, n) => {
    if (t && R.has(e)) {
      let t = R.get(e);
      if (t == null)
        return null;
      if (ge2(t)) {
        let n = t.deref();
        if (n)
          return n;
        R.delete(e);
      } else
        return t;
    }
    if (t && z2.has(e))
      return z2.get(e);
    let r = U2(e, n);
    t && z2.set(e, r);
    let i = await r;
    return t && z2.delete(e), t && (i === null ? R.set(e, null) : R.set(e, L2 ? new WeakRef(i) : i)), i;
  };
  var G2 = async (e, t = true, n) => await Promise.all(e.map(async (e) => {
    if (!e.fileName)
      return e;
    let r = await W2(e.fileName, t, n);
    if (!r || typeof e.lineNumber != `number` || typeof e.columnNumber != `number`)
      return e;
    let i = V2(r, e.lineNumber, e.columnNumber);
    return i ? { ...e, source: i.fileName && e.source ? e.source.replace(e.fileName, i.fileName) : e.source, fileName: i.fileName, lineNumber: i.lineNumber, columnNumber: i.columnNumber, isSymbolicated: true } : e;
  }));
  var K2 = (e) => e._debugStack instanceof Error && typeof e._debugStack?.stack == `string`;
  var be2 = () => {
    let n = h();
    for (let t of [...Array.from(d), ...Array.from(n.renderers.values())]) {
      let e = t.currentDispatcherRef;
      if (e && typeof e == `object`)
        return `H` in e ? e.H : e.current;
    }
    return null;
  };
  var q = (t) => {
    for (let n of d) {
      let e = n.currentDispatcherRef;
      e && typeof e == `object` && (`H` in e ? e.H = t : e.current = t);
    }
  };
  var J = (e) => `
    in ${e}`;
  var Y = (e, t) => {
    let n = J(e);
    return t && (n += ` (at ${t})`), n;
  };
  var X2 = false;
  var Z = (e, t) => {
    if (!e || X2)
      return ``;
    let n = Error.prepareStackTrace;
    Error.prepareStackTrace = undefined, X2 = true;
    let r = be2();
    q(null);
    let { error: i, warn: a } = console;
    console.error = () => {}, console.warn = () => {};
    try {
      let n = { DetermineComponentFrameRoot() {
        let n;
        try {
          if (t) {
            let t = function() {
              throw Error();
            };
            if (Object.defineProperty(t.prototype, `props`, { set: function() {
              throw Error();
            } }), typeof Reflect == `object` && Reflect.construct) {
              try {
                Reflect.construct(t, []);
              } catch (e) {
                n = e;
              }
              Reflect.construct(e, [], t);
            } else {
              try {
                t.call();
              } catch (e) {
                n = e;
              }
              e.call(t.prototype);
            }
          } else {
            try {
              throw Error();
            } catch (e) {
              n = e;
            }
            let t = e();
            t && typeof t.catch == `function` && t.catch(() => {});
          }
        } catch (e) {
          if (e instanceof Error && n instanceof Error && typeof e.stack == `string`)
            return [e.stack, n.stack];
        }
        return [null, null];
      } };
      n.DetermineComponentFrameRoot.displayName = `DetermineComponentFrameRoot`;
      let r = Object.getOwnPropertyDescriptor(n.DetermineComponentFrameRoot, `name`);
      r?.configurable && Object.defineProperty(n.DetermineComponentFrameRoot, `name`, { value: `DetermineComponentFrameRoot` });
      let [i, a] = n.DetermineComponentFrameRoot();
      if (i && a) {
        let t = i.split(`
`), n = a.split(`
`), r = 0, o = 0;
        for (;r < t.length && !t[r].includes(`DetermineComponentFrameRoot`); )
          r++;
        for (;o < n.length && !n[o].includes(`DetermineComponentFrameRoot`); )
          o++;
        if (r === t.length || o === n.length)
          for (r = t.length - 1, o = n.length - 1;r >= 1 && o >= 0 && t[r] !== n[o]; )
            o--;
        for (;r >= 1 && o >= 0; r--, o--)
          if (t[r] !== n[o]) {
            if (r !== 1 || o !== 1)
              do
                if (r--, o--, o < 0 || t[r] !== n[o]) {
                  let n = `
${t[r].replace(` at new `, ` at `)}`, i = Te(e);
                  return i && n.includes(`<anonymous>`) && (n = n.replace(`<anonymous>`, i)), n;
                }
              while (r >= 1 && o >= 0);
            break;
          }
      }
    } finally {
      X2 = false, Error.prepareStackTrace = n, q(r), console.error = i, console.warn = a;
    }
    let o = e ? Te(e) : ``, s = o ? J(o) : ``;
    return s;
  };
  var xe2 = (e, t) => {
    let m = e.tag, h = ``;
    switch (m) {
      case ne:
        h = J(`Activity`);
        break;
      case o2:
        h = Z(e.type, true);
        break;
      case f2:
        h = Z(e.type.render, false);
        break;
      case a2:
      case h2:
        h = Z(e.type, false);
        break;
      case c2:
      case y:
      case b:
        h = J(e.type);
        break;
      case ee:
        h = J(`Lazy`);
        break;
      case p2:
        h = e.child !== t && t !== null ? J(`Suspense Fallback`) : J(`Suspense`);
        break;
      case te:
        h = J(`SuspenseList`);
        break;
      case re:
        h = J(`ViewTransition`);
        break;
      default:
        return ``;
    }
    return h;
  };
  var Se2 = (e) => {
    try {
      let t = ``, n = e, r = null;
      do {
        t += xe2(n, r);
        let e = n._debugInfo;
        if (e && Array.isArray(e))
          for (let n = e.length - 1;n >= 0; n--) {
            let r = e[n];
            typeof r.name == `string` && (t += Y(r.name, r.env));
          }
        r = n, n = n.return;
      } while (n);
      return t;
    } catch (e) {
      return e instanceof Error ? `
Error generating stack: ${e.message}
${e.stack}` : ``;
    }
  };
  var Ce2 = (e) => {
    let t = Error.prepareStackTrace;
    Error.prepareStackTrace = undefined;
    let n = e;
    if (!n)
      return ``;
    Error.prepareStackTrace = t, n.startsWith(`Error: react-stack-top-frame
`) && (n = n.slice(29));
    let r = n.indexOf(`
`);
    if (r !== -1 && (n = n.slice(r + 1)), r = Math.max(n.indexOf(`react_stack_bottom_frame`), n.indexOf(`react-stack-bottom-frame`)), r !== -1 && (r = n.lastIndexOf(`
`, r)), r !== -1)
      n = n.slice(0, r);
    else
      return ``;
    return n;
  };
  var we2 = (e) => !!(e.fileName?.startsWith(`rsc://`) && e.functionName);
  var Te2 = (e, t) => e.fileName === t.fileName && e.lineNumber === t.lineNumber && e.columnNumber === t.columnNumber;
  var Ee2 = (e) => {
    let t = new Map;
    for (let n of e)
      for (let e of n.stackFrames) {
        if (!we2(e))
          continue;
        let n = e.functionName, r = t.get(n) ?? [], i = r.some((t) => Te2(t, e));
        i || (r.push(e), t.set(n, r));
      }
    return t;
  };
  var De2 = (e, t, n) => {
    if (!e.functionName)
      return { ...e, isServer: true };
    let r = t.get(e.functionName);
    if (!r || r.length === 0)
      return { ...e, isServer: true };
    let i = n.get(e.functionName) ?? 0, a = r[i % r.length];
    return n.set(e.functionName, i + 1), { ...e, isServer: true, fileName: a.fileName, lineNumber: a.lineNumber, columnNumber: a.columnNumber, source: e.source?.replace(E, `(${a.fileName}:${a.lineNumber}:${a.columnNumber})`) };
  };
  var Oe = (e) => {
    let t = [];
    return N(e, (e) => {
      if (!K2(e))
        return;
      let n = typeof e.type == `string` ? e.type : Te(e.type) || `<anonymous>`;
      t.push({ componentName: n, stackFrames: D(Ce2(e._debugStack?.stack)) });
    }, true), t;
  };
  var Q = async (e, t = true, n) => {
    let r = Oe(e), i = D(Se2(e)), a = Ee2(r), o = new Map, s = i.map((e) => {
      let t = e.source?.includes(E) ?? false;
      return t ? De2(e, a, o) : e;
    }), c = s.filter((e, t, n) => {
      if (t === 0)
        return true;
      let r = n[t - 1];
      return e.functionName !== r.functionName;
    });
    return G2(c, t, n);
  };
  var ke2 = (e) => {
    let t = e._debugSource;
    return t ? typeof t == `object` && !!t && `fileName` in t && typeof t.fileName == `string` && `lineNumber` in t && typeof t.lineNumber == `number` : false;
  };
  var Ae2 = async (e, t = true, n) => {
    if (ke2(e)) {
      let t = e._debugSource;
      return t || null;
    }
    let r = await Q(e, t, n);
    for (let e of r)
      if (e.fileName)
        return { fileName: e.fileName, lineNumber: e.lineNumber, columnNumber: e.columnNumber, functionName: e.functionName };
    return null;
  };
  var $2 = (e) => {
    if (!e || ne2.some((t) => t === e))
      return ``;
    let t = e;
    if (t.startsWith(`http://`) || t.startsWith(`https://`))
      try {
        let e = new URL(t);
        t = e.pathname;
      } catch {}
    if (t.startsWith(T2)) {
      let e = t.slice(T2.length), n = e.indexOf(`/`), r = e.indexOf(`:`);
      t = n !== -1 && (r === -1 || n < r) ? e.slice(n + 1) : e;
    }
    let n = true;
    for (;n; ) {
      n = false;
      for (let e of te2)
        if (t.startsWith(e)) {
          t = t.slice(e.length), e === `file:///` && (t = `/${t.replace(/^\/+/, ``)}`), n = true;
          break;
        }
    }
    if (w2.test(t)) {
      let e = t.match(w2);
      e && (t = t.slice(e[0].length));
    }
    if (t.startsWith(`//`)) {
      let e = t.indexOf(`/`, 2);
      t = e === -1 ? `` : t.slice(e);
    }
    let r = t.indexOf(`?`);
    if (r !== -1) {
      let e = t.slice(r);
      ae2.test(e) && (t = t.slice(0, r));
    }
    return t;
  };
  var je2 = (e) => {
    let t = $2(e);
    return !(!t || !re2.test(t) || ie2.test(t));
  };

  // dist/_bippy-entry-2812-1798445400042.js
  globalThis.__bippy = {
    getFiberFromHostInstance: Pe,
    getDisplayName: Te,
    traverseFiber: N,
    isCompositeFiber: pe,
    isHostFiber: k,
    getSource: Ae2,
    getOwnerStack: Q,
    normalizeFileName: $2,
    isSourceFile: je2
  };
})();
