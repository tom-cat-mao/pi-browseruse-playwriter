//#region ../node_modules/.pnpm/string-dedent@3.0.2/node_modules/string-dedent/dist/dedent.mjs
var cache = /* @__PURE__ */ new WeakMap();
var newline = /(\n|\r\n?|\u2028|\u2029)/g;
var leadingWhitespace = /^\s*/;
var nonWhitespace = /\S/;
var slice = Array.prototype.slice;
var zero = "0".charCodeAt(0);
var nine = "9".charCodeAt(0);
var lowerA = "a".charCodeAt(0);
var lowerF = "f".charCodeAt(0);
var upperA = "A".charCodeAt(0);
var upperF = "F".charCodeAt(0);
function dedent(arg) {
	if (typeof arg === "string") return process([arg])[0];
	if (typeof arg === "function") return function() {
		const args = slice.call(arguments);
		args[0] = processTemplateStringsArray(args[0]);
		return arg.apply(this, args);
	};
	const strings = processTemplateStringsArray(arg);
	let s = getCooked(strings, 0);
	for (let i = 1; i < strings.length; i++) s += arguments[i] + getCooked(strings, i);
	return s;
}
function getCooked(strings, index) {
	const str = strings[index];
	if (str === void 0) throw new TypeError(`invalid cooked string at index ${index}`);
	return str;
}
function processTemplateStringsArray(strings) {
	const cached = cache.get(strings);
	if (cached) return cached;
	const raw = process(strings.raw);
	const cooked = raw.map(cook);
	Object.defineProperty(cooked, "raw", { value: Object.freeze(raw) });
	Object.freeze(cooked);
	cache.set(strings, cooked);
	return cooked;
}
function process(strings) {
	const splitQuasis = strings.map((quasi) => quasi.split(newline));
	let common;
	for (let i = 0; i < splitQuasis.length; i++) {
		const lines = splitQuasis[i];
		const firstSplit = i === 0;
		const lastSplit = i + 1 === splitQuasis.length;
		if (firstSplit) {
			if (lines.length === 1 || lines[0].length > 0) throw new Error("invalid content on opening line");
			lines[1] = "";
		}
		if (lastSplit) {
			if (lines.length === 1 || nonWhitespace.test(lines[lines.length - 1])) throw new Error("invalid content on closing line");
			lines[lines.length - 2] = "";
			lines[lines.length - 1] = "";
		}
		for (let j = 2; j < lines.length; j += 2) {
			const text = lines[j];
			const lineContainsTemplateExpression = j + 1 === lines.length && !lastSplit;
			const leading = leadingWhitespace.exec(text)[0];
			if (!lineContainsTemplateExpression && leading.length === text.length) {
				lines[j] = "";
				continue;
			}
			common = commonStart(leading, common);
		}
	}
	const min = common ? common.length : 0;
	return splitQuasis.map((lines) => {
		let quasi = lines[0];
		for (let i = 1; i < lines.length; i += 2) {
			const newline = lines[i];
			const text = lines[i + 1];
			quasi += newline + text.slice(min);
		}
		return quasi;
	});
}
function commonStart(a, b) {
	if (b === void 0 || a === b) return a;
	let i = 0;
	for (const len = Math.min(a.length, b.length); i < len; i++) if (a[i] !== b[i]) break;
	return a.slice(0, i);
}
function cook(raw) {
	let out = "";
	let start = 0;
	let i = 0;
	while ((i = raw.indexOf("\\", i)) > -1) {
		out += raw.slice(start, i);
		if (++i === raw.length) return void 0;
		const next = raw[i++];
		switch (next) {
			case "b":
				out += "\b";
				break;
			case "t":
				out += "	";
				break;
			case "n":
				out += "\n";
				break;
			case "v":
				out += "\v";
				break;
			case "f":
				out += "\f";
				break;
			case "r":
				out += "\r";
				break;
			case "\r": if (i < raw.length && raw[i] === "\n") ++i;
			case "\n":
			case "\u2028":
			case "\u2029": break;
			case "0":
				if (isDigit(raw, i)) return void 0;
				out += "\0";
				break;
			case "x": {
				const n = parseHex(raw, i, i + 2);
				if (n === -1) return void 0;
				i += 2;
				out += String.fromCharCode(n);
				break;
			}
			case "u": {
				let n;
				if (i < raw.length && raw[i] === "{") {
					const end = raw.indexOf("}", ++i);
					if (end === -1) return void 0;
					n = parseHex(raw, i, end);
					i = end + 1;
				} else {
					n = parseHex(raw, i, i + 4);
					i += 4;
				}
				if (n === -1 || n > 1114111) return void 0;
				out += String.fromCodePoint(n);
				break;
			}
			default:
				if (isDigit(next, 0)) return void 0;
				out += next;
		}
		start = i;
	}
	return out + raw.slice(start);
}
function isDigit(str, index) {
	const c = str.charCodeAt(index);
	return c >= zero && c <= nine;
}
function parseHex(str, index, end) {
	if (end >= str.length) return -1;
	let n = 0;
	for (; index < end; index++) {
		const c = hexToInt(str.charCodeAt(index));
		if (c === -1) return -1;
		n = n * 16 + c;
	}
	return n;
}
function hexToInt(c) {
	if (c >= zero && c <= nine) return c - zero;
	if (c >= lowerA && c <= lowerF) return c - lowerA + 10;
	if (c >= upperA && c <= upperF) return c - upperA + 10;
	return -1;
}
//#endregion
//#region ../node_modules/.pnpm/zustand@5.0.14_@types+react@19.2.7_react@19.2.7/node_modules/zustand/esm/vanilla.mjs
var createStoreImpl = (createState) => {
	let state;
	const listeners = /* @__PURE__ */ new Set();
	const setState = (partial, replace) => {
		const nextState = typeof partial === "function" ? partial(state) : partial;
		if (!Object.is(nextState, state)) {
			const previousState = state;
			state = (replace != null ? replace : typeof nextState !== "object" || nextState === null) ? nextState : Object.assign({}, state, nextState);
			listeners.forEach((listener) => listener(state, previousState));
		}
	};
	const getState = () => state;
	const getInitialState = () => initialState;
	const subscribe = (listener) => {
		listeners.add(listener);
		return () => listeners.delete(listener);
	};
	const api = {
		setState,
		getState,
		getInitialState,
		subscribe
	};
	const initialState = state = createState(setState, getState, api);
	return api;
};
var createStore = ((createState) => createState ? createStoreImpl(createState) : createStoreImpl);
//#endregion
//#region src/toolbar/toolbar.ts
function initPlaywriterToolbar() {
	if (window.__playwriterToolbarInstalled) return;
	window.__playwriterToolbarInstalled = true;
	try {
		if (window !== window.top) return;
	} catch {
		return;
	}
	let pinModeActive = false;
	let pinCount = 0;
	let toastTimer = null;
	let overlayEl = null;
	let pinMoveRaf = 0;
	let pinMoveEvent = null;
	let isRecording = false;
	let startInFlight = false;
	let isDragging = false;
	let pinBtn;
	let accumulatedPins = [];
	const POS_KEY = "__playwriter_toolbar_pos";
	function loadPosition() {
		try {
			const raw = localStorage.getItem(POS_KEY);
			if (!raw) return null;
			const parsed = JSON.parse(raw);
			if (typeof parsed.leftPct === "number" && typeof parsed.topPct === "number") return parsed;
		} catch {}
		return null;
	}
	function savePosition(leftPct, topPct) {
		try {
			localStorage.setItem(POS_KEY, JSON.stringify({
				leftPct,
				topPct
			}));
		} catch {}
	}
	const host = document.createElement("div");
	host.setAttribute("data-playwriter-toolbar", "1");
	const savedPos = loadPosition();
	const initLeft = savedPos ? `${savedPos.leftPct}%` : "50%";
	const initTop = savedPos ? `${savedPos.topPct}%` : "12px";
	host.style.cssText = `position:fixed;top:${initTop};left:${initLeft};transform:translateX(-50%);z-index:2147483647;pointer-events:none;font-size:0;line-height:0;contain:layout style paint;`;
	const shadow = host.attachShadow({ mode: "closed" });
	const styleEl = document.createElement("style");
	styleEl.textContent = `
    *,*::before,*::after { box-sizing: border-box; margin: 0; padding: 0; }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 3px 8px;
      background: #1c1c1c;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 9999px;
      pointer-events: all;
      user-select: none;
      box-shadow: 0 12px 60px rgba(0,0,0,0.6), 0 4px 20px rgba(0,0,0,0.4), 0 0 0 1px rgba(0,0,0,0.15);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      contain: layout style paint;
      opacity: 1;
      transition: opacity 200ms cubic-bezier(0.23, 1, 0.32, 1);
      @starting-style {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .toolbar {
        transition: none;
      }
    }
    .separator {
      width: 1px;
      height: 16px;
      background: rgba(255,255,255,0.15);
      margin: 0 2px;
      flex-shrink: 0;
    }
    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: rgba(161,161,170,1);
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
      padding: 0;
      flex-shrink: 0;
      outline: none;
    }
    .btn:hover {
      background: rgba(255,255,255,0.08);
      color: rgba(228,228,231,1);
    }
    .btn.active {
      background: rgba(255,255,255,0.12);
      color: #fff;
    }
    .btn.active:hover {
      background: rgba(255,255,255,0.18);
    }
    .drag-handle {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 28px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: rgba(161,161,170,0.5);
      cursor: grab;
      transition: background 0.15s, color 0.15s;
      padding: 0;
      flex-shrink: 0;
      outline: none;
    }
    .drag-handle:hover {
      background: rgba(255,255,255,0.08);
      color: rgba(161,161,170,0.8);
    }
    .drag-handle:active, .drag-handle.dragging {
      cursor: grabbing;
      color: rgba(228,228,231,0.9);
    }
    .record-btn {
      display: flex;
      align-items: center;
      gap: 5px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: rgba(161,161,170,1);
      cursor: pointer;
      transition: background 0.15s, color 0.15s;
      padding: 4px 10px;
      font-size: 13px;
      font-weight: 500;
      outline: none;
      white-space: nowrap;
      font-family: inherit;
    }
    .record-btn:hover {
      background: rgba(255,255,255,0.08);
      color: rgba(228,228,231,1);
    }
    .record-btn.active {
      color: rgba(161,161,170,1);
    }
    .record-btn.active:hover {
      background: rgba(255,255,255,0.08);
      color: rgba(228,228,231,1);
    }
    .record-btn.loading {
      cursor: default;
      pointer-events: none;
    }
    .record-btn .spinner {
      display: block;
      width: 12px;
      height: 12px;
      animation: record-spin 0.7s linear infinite;
    }
    @keyframes record-spin {
      to { transform: rotate(360deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .record-btn .spinner {
        animation: none;
      }
    }
    [data-tooltip] {
      position: relative;
    }
    [data-tooltip]::after {
      content: attr(data-tooltip);
      position: absolute;
      top: calc(100% + 8px);
      left: 50%;
      transform: translateX(-50%);
      padding: 5px 10px;
      background: #1c1c1c;
      border: 1px solid rgba(255,255,255,0.1);
      color: rgba(228,228,231,1);
      font-size: 11px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      white-space: nowrap;
      border-radius: 6px;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.15s ease;
      box-shadow: 0 12px 60px rgba(0,0,0,0.6), 0 4px 20px rgba(0,0,0,0.4);
    }
    [data-tooltip]:hover::after {
      opacity: 1;
      transition: opacity 0.15s ease 0.3s;
    }
  `;
	const toolbarEl = document.createElement("div");
	toolbarEl.className = "toolbar";
	toolbarEl.setAttribute("role", "toolbar");
	toolbarEl.setAttribute("aria-label", "Playwriter tools");
	shadow.appendChild(styleEl);
	shadow.appendChild(toolbarEl);
	const toastHost = document.createElement("div");
	toastHost.setAttribute("data-playwriter-toolbar", "1");
	toastHost.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
	const toastShadow = toastHost.attachShadow({ mode: "closed" });
	const toastStyle = document.createElement("style");
	toastStyle.textContent = `
    .toast {
      position: absolute;
      background: #1c1c1c;
      border: 1px solid rgba(255,255,255,0.1);
      border-radius: 9999px;
      padding: 6px 14px;
      color: rgba(228,228,231,1);
      font-size: 12px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      box-shadow: 0 12px 60px rgba(0,0,0,0.6), 0 4px 20px rgba(0,0,0,0.4), 0 0 0 1px rgba(0,0,0,0.15);
      white-space: nowrap;
      animation: toast-in 0.15s ease;
    }
    @keyframes toast-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
  `;
	toastShadow.appendChild(toastStyle);
	function showToast(msg, anchor) {
		toastShadow.querySelectorAll(".toast").forEach((el) => {
			el.remove();
		});
		if (toastTimer !== null) clearTimeout(toastTimer);
		const toastEl = document.createElement("div");
		toastEl.className = "toast";
		toastEl.textContent = msg;
		const GAP = 10;
		const bar = host.getBoundingClientRect();
		const x = anchor ? Math.max(8, Math.min(anchor.clientX, window.innerWidth - 8)) : bar.left + bar.width / 2;
		const belowY = anchor ? anchor.rect.bottom + GAP : bar.bottom + GAP;
		const aboveY = anchor ? anchor.rect.top - GAP : bar.top - GAP;
		const fitsBelow = belowY + 36 < window.innerHeight;
		toastEl.style.left = x + "px";
		toastEl.style.top = (fitsBelow ? belowY : aboveY) + "px";
		toastEl.style.transform = fitsBelow ? "translateX(-50%)" : "translateX(-50%) translateY(-100%)";
		toastShadow.appendChild(toastEl);
		toastTimer = window.setTimeout(() => {
			toastEl.remove();
		}, 1900);
	}
	function getOverlay() {
		if (!overlayEl) {
			const EDGE = "color-mix(in oklch, oklch(0.62 0.18 255) 80%, transparent)";
			const FILL = "color-mix(in oklch, oklch(0.62 0.18 255) 8%, transparent)";
			const container = document.createElement("div");
			container.setAttribute("data-playwriter-overlay", "1");
			container.style.cssText = [
				"position:fixed",
				"pointer-events:none",
				"z-index:2147483646",
				`background:${FILL}`,
				"visibility:hidden",
				"contain:layout style paint"
			].join(";");
			const edgeTop = document.createElement("div");
			edgeTop.style.cssText = `position:absolute;top:0;left:0;width:100%;height:1px;background:${EDGE};`;
			const edgeRight = document.createElement("div");
			edgeRight.style.cssText = `position:absolute;top:0;right:0;width:1px;height:100%;background:${EDGE};`;
			const edgeBottom = document.createElement("div");
			edgeBottom.style.cssText = `position:absolute;bottom:0;left:0;width:100%;height:1px;background:${EDGE};`;
			const edgeLeft = document.createElement("div");
			edgeLeft.style.cssText = `position:absolute;top:0;left:0;width:1px;height:100%;background:${EDGE};`;
			container.appendChild(edgeTop);
			container.appendChild(edgeRight);
			container.appendChild(edgeBottom);
			container.appendChild(edgeLeft);
			document.documentElement.appendChild(container);
			overlayEl = container;
		}
		return overlayEl;
	}
	function positionOverlay(target) {
		const rect = target.getBoundingClientRect();
		if (!rect.width && !rect.height) return;
		const overlay = getOverlay();
		overlay.style.visibility = "visible";
		overlay.style.top = rect.top + "px";
		overlay.style.left = rect.left + "px";
		overlay.style.width = rect.width + "px";
		overlay.style.height = rect.height + "px";
	}
	function hideOverlay() {
		if (overlayEl) overlayEl.style.visibility = "hidden";
	}
	function cancelPinMove() {
		if (pinMoveRaf) {
			cancelAnimationFrame(pinMoveRaf);
			pinMoveRaf = 0;
		}
		pinMoveEvent = null;
	}
	function removeOverlay() {
		cancelPinMove();
		if (overlayEl) {
			overlayEl.remove();
			overlayEl = null;
		}
	}
	function getTargetAt(x, y) {
		const el = document.elementFromPoint(x, y);
		if (!el || el === host || el === document.documentElement || el === document.body) return null;
		if (el.hasAttribute("data-playwriter-overlay") || el.hasAttribute("data-playwriter-toolbar")) return null;
		return el;
	}
	function isOverToolbar(e) {
		return e.composedPath().some((node) => node === host);
	}
	function flashElement(el, persistent = false) {
		const s = el.style;
		const prevOutline = s?.outline || "";
		const prevOffset = s?.outlineOffset || "";
		if (!s) return {
			prevOutline,
			prevOffset
		};
		s.outline = "1px solid #22c55e";
		s.outlineOffset = "2px";
		if (!persistent) window.setTimeout(() => {
			s.outline = prevOutline;
			s.outlineOffset = prevOffset;
		}, 350);
		return {
			prevOutline,
			prevOffset
		};
	}
	function clearAccumulatedOutlines() {
		for (const pin of accumulatedPins) {
			const s = pin.element.style;
			if (!s) continue;
			s.outline = pin.prevOutline;
			s.outlineOffset = pin.prevOffset;
		}
		accumulatedPins = [];
	}
	function copyText(text) {
		navigator.clipboard.writeText(text).catch(() => {
			try {
				const ta = document.createElement("textarea");
				ta.value = text;
				ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
				document.body.appendChild(ta);
				ta.focus();
				ta.select();
				document.execCommand("copy");
				ta.remove();
			} catch {}
		});
	}
	function allocatePinName() {
		const shared = window.__playwriterPinCount;
		if (typeof shared === "number" && shared > pinCount) pinCount = shared;
		pinCount++;
		window.__playwriterPinCount = pinCount;
		return `playwriterPinnedElem${pinCount}`;
	}
	function onMouseMove(e) {
		pinMoveEvent = e;
		if (pinMoveRaf) return;
		pinMoveRaf = requestAnimationFrame(() => {
			pinMoveRaf = 0;
			const ev = pinMoveEvent;
			if (!ev) return;
			if (isOverToolbar(ev)) {
				hideOverlay();
				return;
			}
			const target = getTargetAt(ev.clientX, ev.clientY);
			if (target) positionOverlay(target);
			else hideOverlay();
		});
	}
	function buildInspectionCode(n, url) {
		return `inspectPinnedElement(${JSON.stringify(url).replace(/'/g, "\\u0027")},"globalThis.playwriterPinnedElem${n}")`;
	}
	function onClick(e) {
		if (isOverToolbar(e)) return;
		e.preventDefault();
		e.stopImmediatePropagation();
		const target = getTargetAt(e.clientX, e.clientY);
		if (!target) return;
		playSound("success");
		const name = allocatePinName();
		const n = pinCount;
		window[name] = target;
		const url = location.href;
		if (e.shiftKey) {
			if (!accumulatedPins.some((p) => p.element === target)) {
				const saved = flashElement(target, true);
				accumulatedPins.push({
					n,
					element: target,
					...saved
				});
			}
			copyText(accumulatedPins.map((p) => {
				return "playwriter -e '" + buildInspectionCode(p.n, url) + "'";
			}).join(",\n"));
			showToast(`Copied ${accumulatedPins.length} element references (shift+click to add more)`, {
				rect: target.getBoundingClientRect(),
				clientX: e.clientX
			});
		} else {
			const rect = target.getBoundingClientRect();
			const allPins = accumulatedPins.some((p) => p.element === target) ? accumulatedPins : [...accumulatedPins, {
				n,
				element: target,
				prevOutline: "",
				prevOffset: ""
			}];
			clearAccumulatedOutlines();
			flashElement(target);
			if (allPins.length > 1) {
				copyText(allPins.map((p) => {
					return "playwriter -e '" + buildInspectionCode(p.n, url) + "'";
				}).join(",\n"));
				showToast(`Copied ${allPins.length} element references, use them in your agent prompt`, {
					rect,
					clientX: e.clientX
				});
			} else {
				copyText("playwriter -e '" + buildInspectionCode(n, url) + "'");
				showToast("Copied playwriter element reference, use it in your agent prompt", {
					rect,
					clientX: e.clientX
				});
			}
			setPinMode(false);
		}
	}
	function onMouseDown(e) {
		if (isOverToolbar(e)) return;
		e.preventDefault();
	}
	function onKeyDown(e) {
		if (e.key === "Escape") setPinMode(false);
	}
	function setPinMode(on) {
		pinModeActive = on;
		pinBtn.classList.toggle("active", on);
		if (on) {
			accumulatedPins = [];
			document.documentElement.style.cursor = "crosshair";
			getOverlay();
			document.addEventListener("mousedown", onMouseDown, true);
			document.addEventListener("mousemove", onMouseMove, {
				capture: true,
				passive: true
			});
			document.addEventListener("click", onClick, true);
			document.addEventListener("keydown", onKeyDown, true);
		} else {
			cancelPinMove();
			clearAccumulatedOutlines();
			document.documentElement.style.cursor = "";
			hideOverlay();
			document.removeEventListener("mousedown", onMouseDown, true);
			document.removeEventListener("mousemove", onMouseMove, true);
			document.removeEventListener("click", onClick, true);
			document.removeEventListener("keydown", onKeyDown, true);
		}
	}
	const PIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 424 424" aria-hidden="true"><path fill-rule="evenodd" d="M 0 212 C 0 112.063 0 62.095 31.037 31.037 C 62.116 0 112.063 0 212 0 C 311.937 0 361.905 0 392.942 31.037 C 424 62.116 424 112.063 424 212 C 424 311.937 424 361.905 392.942 392.942 C 361.926 424 311.937 424 212 424 C 112.063 424 62.095 424 31.037 392.942 C 0 361.926 0 311.937 0 212 Z M 225.732 260.521 L 277.905 312.673 C 283.311 318.1 286.003 320.793 289.014 322.043 C 293.042 323.718 297.557 323.718 301.585 322.043 C 304.596 320.793 307.309 318.1 312.694 312.694 C 318.1 307.288 320.793 304.596 322.043 301.585 C 323.722 297.563 323.722 293.036 322.043 289.014 C 320.793 286.003 318.1 283.29 312.694 277.905 L 260.521 225.732 L 276.442 209.789 C 292.766 193.465 300.907 185.325 298.999 176.548 C 297.07 167.792 286.237 163.785 264.591 155.814 L 192.384 129.208 C 149.2 113.308 127.618 105.358 116.488 116.488 C 105.358 127.618 113.308 149.2 129.208 192.384 L 155.814 264.591 C 163.785 286.237 167.792 297.07 176.548 298.999 C 185.303 300.928 193.465 292.766 209.789 276.442 Z" fill="currentColor"/></svg>`;
	const CLOSE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
	const DRAG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="14" viewBox="0 0 8 14" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.3"/><circle cx="6" cy="2" r="1.3"/><circle cx="2" cy="7" r="1.3"/><circle cx="6" cy="7" r="1.3"/><circle cx="2" cy="12" r="1.3"/><circle cx="6" cy="12" r="1.3"/></svg>`;
	const RECORD_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="#ef4444"/></svg>`;
	const STOP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2" fill="#ef4444"/></svg>`;
	const SPINNER_SVG = `<svg class="spinner" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2.5" stroke-opacity="0.25"/><path d="M20 12a8 8 0 0 0-8-8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`;
	let audioCtx = null;
	const SOUND_RECIPES = {
		success: {
			masterGain: .5,
			layers: [
				{
					kind: "tone",
					waveform: "sine",
					frequency: 880,
					attack: .004,
					decay: .09,
					peak: .06
				},
				{
					kind: "tone",
					waveform: "sine",
					frequency: 1108.73,
					offset: .06,
					attack: .004,
					decay: .1,
					peak: .06
				},
				{
					kind: "tone",
					waveform: "sine",
					frequency: 1318.51,
					offset: .12,
					attack: .004,
					decay: .18,
					peak: .07
				}
			],
			shimmer: {
				delay: .1,
				feedback: .22,
				wet: .16,
				lowpass: 4500
			}
		},
		click: {
			masterGain: .38,
			layers: [{
				kind: "tone",
				waveform: "sine",
				frequency: 1400,
				attack: .002,
				decay: .04,
				peak: .05
			}, {
				kind: "noise",
				filterType: "highpass",
				filterFreq: 3e3,
				filterQ: .5,
				attack: .001,
				decay: .025,
				peak: .018
			}]
		},
		loading: {
			masterGain: .42,
			layers: [{
				kind: "noise",
				filterType: "lowpass",
				filterFreq: 1400,
				filterQ: .6,
				attack: .035,
				decay: .14,
				peak: .035
			}, {
				kind: "tone",
				waveform: "sine",
				frequency: 420,
				glideTo: 630,
				glideTime: .18,
				attack: .025,
				decay: .18,
				peak: .05
			}],
			shimmer: {
				delay: .11,
				feedback: .18,
				wet: .12,
				lowpass: 2800
			}
		}
	};
	function renderSoundRecipe(ctx, recipe) {
		const now = ctx.currentTime;
		const output = ctx.createGain();
		output.gain.value = 4;
		output.connect(ctx.destination);
		const master = ctx.createGain();
		master.gain.value = recipe.masterGain;
		master.connect(output);
		if (recipe.shimmer) {
			const s = recipe.shimmer;
			const dl = ctx.createDelay(1);
			dl.delayTime.value = s.delay;
			const lp = ctx.createBiquadFilter();
			lp.type = "lowpass";
			lp.frequency.value = s.lowpass;
			const fb = ctx.createGain();
			fb.gain.value = s.feedback;
			const wet = ctx.createGain();
			wet.gain.value = s.wet;
			master.connect(dl);
			dl.connect(lp).connect(fb).connect(dl);
			lp.connect(wet).connect(output);
		}
		for (const l of recipe.layers) {
			const t = now + (l.offset || 0);
			const env = ctx.createGain();
			env.gain.setValueAtTime(1e-4, t);
			env.gain.exponentialRampToValueAtTime(l.peak, t + l.attack);
			env.gain.exponentialRampToValueAtTime(1e-4, t + l.attack + l.decay);
			env.connect(master);
			if (l.kind === "tone") {
				const osc = ctx.createOscillator();
				osc.type = l.waveform;
				osc.frequency.setValueAtTime(l.frequency, t);
				if (l.glideTo) osc.frequency.exponentialRampToValueAtTime(l.glideTo, t + (l.glideTime || l.attack + l.decay));
				osc.connect(env);
				osc.start(t);
				osc.stop(t + l.attack + l.decay + .05);
			} else {
				const dur = l.attack + l.decay + .05;
				const buf = ctx.createBuffer(1, Math.max(1, Math.floor(dur * ctx.sampleRate)), ctx.sampleRate);
				const d = buf.getChannelData(0);
				for (let i = 0; i < d.length; i++) d[i] = 2 * Math.random() - 1;
				const src = ctx.createBufferSource();
				src.buffer = buf;
				const flt = ctx.createBiquadFilter();
				flt.type = l.filterType;
				flt.frequency.value = l.filterFreq;
				if (l.filterQ) flt.Q.value = l.filterQ;
				src.connect(flt).connect(env);
				src.start(t);
				src.stop(t + dur);
			}
		}
	}
	function playSound(name) {
		try {
			const recipe = SOUND_RECIPES[name];
			if (!recipe) return;
			if (!audioCtx) {
				const Ctor = window.AudioContext || window.webkitAudioContext;
				if (!Ctor) return;
				audioCtx = new Ctor();
			}
			const ctx = audioCtx;
			if (ctx.state === "running") renderSoundRecipe(ctx, recipe);
			else ctx.resume().then(() => {
				if (ctx.state === "running") renderSoundRecipe(ctx, recipe);
			}).catch(() => {});
		} catch {}
	}
	pinBtn = document.createElement("button");
	pinBtn.className = "btn";
	pinBtn.setAttribute("data-tooltip", "Select and copy element as prompt");
	pinBtn.setAttribute("aria-label", "Select and copy element as prompt");
	pinBtn.innerHTML = PIN_SVG;
	pinBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		playSound("click");
		setPinMode(!pinModeActive);
	});
	const sep1 = document.createElement("div");
	sep1.className = "separator";
	const recordBtn = document.createElement("button");
	recordBtn.className = "record-btn";
	function updateRecordBtn() {
		recordBtn.classList.remove("active", "loading");
		recordBtn.disabled = false;
		if (isRecording) {
			recordBtn.innerHTML = STOP_SVG + " <span>Stop recording…</span>";
			recordBtn.setAttribute("data-tooltip", "Stop and copy analysis prompt");
			recordBtn.classList.add("active");
			return;
		}
		if (startInFlight) {
			recordBtn.innerHTML = SPINNER_SVG + " <span>Starting…</span>";
			recordBtn.setAttribute("data-tooltip", "Starting recorder");
			recordBtn.classList.add("loading");
			recordBtn.disabled = true;
			return;
		}
		recordBtn.innerHTML = RECORD_SVG + " <span>Record Skill</span>";
		recordBtn.setAttribute("data-tooltip", "Capture actions as a reusable skill");
	}
	updateRecordBtn();
	function setRecording(recording) {
		startInFlight = false;
		if (isRecording !== recording) {
			isRecording = recording;
			if (recording) setPinMode(false);
		}
		updateRecordBtn();
	}
	recordBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		playSound("click");
		if (isRecording) {
			window.__playwriterToolbarStopRecording?.();
			return;
		}
		if (startInFlight) return;
		if (!window.__playwriterToolbarStartRecording) {
			showToast("Relay not connected");
			return;
		}
		playSound("loading");
		startInFlight = true;
		updateRecordBtn();
		window.__playwriterToolbarStartRecording();
	});
	const sep2 = document.createElement("div");
	sep2.className = "separator";
	const closeBtn = document.createElement("button");
	closeBtn.className = "btn";
	closeBtn.setAttribute("data-tooltip", "Hide toolbar");
	closeBtn.setAttribute("aria-label", "Hide toolbar");
	closeBtn.innerHTML = CLOSE_SVG;
	closeBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		playSound("click");
		setPinMode(false);
		host.style.display = "none";
	});
	const dragHandle = document.createElement("div");
	dragHandle.className = "drag-handle";
	dragHandle.setAttribute("data-tooltip", "Drag to move");
	dragHandle.setAttribute("aria-label", "Drag to move");
	dragHandle.innerHTML = DRAG_SVG;
	let dragOffset = {
		x: 0,
		y: 0
	};
	function onDragMouseDown(e) {
		e.preventDefault();
		e.stopPropagation();
		isDragging = true;
		dragHandle.classList.add("dragging");
		const hostRect = host.getBoundingClientRect();
		dragOffset.x = e.clientX - (hostRect.left + hostRect.width / 2);
		dragOffset.y = e.clientY - hostRect.top;
		document.addEventListener("mousemove", onDragMouseMove, true);
		document.addEventListener("mouseup", onDragMouseUp, true);
	}
	function onDragMouseMove(e) {
		if (!isDragging) return;
		const leftPx = Math.round(e.clientX - dragOffset.x);
		const topPx = Math.round(e.clientY - dragOffset.y);
		const clampedLeft = Math.max(0, Math.min(window.innerWidth, leftPx));
		const clampedTop = Math.max(0, Math.min(window.innerHeight - 40, topPx));
		host.style.left = clampedLeft + "px";
		host.style.top = clampedTop + "px";
	}
	function onDragMouseUp() {
		if (!isDragging) return;
		isDragging = false;
		dragHandle.classList.remove("dragging");
		document.removeEventListener("mousemove", onDragMouseMove, true);
		document.removeEventListener("mouseup", onDragMouseUp, true);
		const leftPct = parseFloat(host.style.left) / window.innerWidth * 100;
		const topPct = parseFloat(host.style.top) / window.innerHeight * 100;
		if (!isNaN(leftPct) && !isNaN(topPct)) savePosition(leftPct, topPct);
	}
	dragHandle.addEventListener("mousedown", onDragMouseDown);
	function renderToolbar() {
		toolbarEl.innerHTML = "";
		toolbarEl.appendChild(pinBtn);
		toolbarEl.appendChild(sep1);
		toolbarEl.appendChild(recordBtn);
		toolbarEl.appendChild(sep2);
		toolbarEl.appendChild(closeBtn);
		toolbarEl.appendChild(dragHandle);
	}
	renderToolbar();
	document.documentElement.appendChild(host);
	document.documentElement.appendChild(toastHost);
	window.__playwriterToolbarShowToast = function(msg) {
		showToast(msg);
	};
	window.__playwriterToolbarPlaySound = function(name) {
		playSound(name);
	};
	window.__playwriterToolbarSetRecording = setRecording;
	window.__playwriterToolbarDestroy = function() {
		setPinMode(false);
		removeOverlay();
		host.remove();
		toastHost.remove();
		delete window.__playwriterToolbarInstalled;
		delete window.__playwriterToolbarDestroy;
		delete window.__playwriterToolbarSetRecording;
		delete window.__playwriterToolbarStopRecording;
		delete window.__playwriterToolbarStartRecording;
		delete window.__playwriterToolbarShowToast;
		delete window.__playwriterToolbarPlaySound;
		delete window.__playwriterPinCount;
	};
}
//#endregion
//#region ../playwriter/src/browser-protocol.ts
var TAB_CANDIDATE_PREFIX = "pcdt";
/**
* Single source of truth for discovery identity. Every layer (extension, relay,
* Pi) uses these instead of re-deriving the format.
*/
function buildTabCandidateId(options) {
	return `${TAB_CANDIDATE_PREFIX}:${options.profileId}:${options.browserEpoch}:${options.chromeTabId}`;
}
function parseTabCandidateId(candidateId) {
	if (typeof candidateId !== "string") return null;
	const parts = candidateId.split(":");
	if (parts.length !== 4 || parts[0] !== TAB_CANDIDATE_PREFIX) return null;
	const chromeTabId = Number(parts[3]);
	if (!Number.isInteger(chromeTabId) || chromeTabId < 0) return null;
	return {
		profileId: parts[1],
		browserEpoch: parts[2],
		chromeTabId
	};
}
function createEmptyRegistry(options) {
	return {
		version: 1,
		profileId: options.profileId,
		browserEpoch: options.browserEpoch,
		revision: 0,
		groups: [],
		tabs: [],
		requestLedger: []
	};
}
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readString(value) {
	return typeof value === "string" ? value : void 0;
}
function readNumber(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function readState(value) {
	if (value === "ready" || value === "disconnected" || value === "released" || value === "needs-rebind") return value;
}
function readGroup(value) {
	if (!isRecord(value)) return null;
	const groupId = readString(value.groupId);
	const sessionId = readString(value.sessionId);
	const profileId = readString(value.profileId);
	const name = readString(value.name);
	const state = readState(value.state);
	const browserEpoch = readString(value.browserEpoch);
	const revision = readNumber(value.revision);
	if (!groupId || !sessionId || !profileId || !name || !state || !browserEpoch || revision === void 0) return null;
	const chromeGroupId = readNumber(value.chromeGroupId);
	const windowId = readNumber(value.windowId);
	const origin = readOrigin(value.origin);
	return {
		groupId,
		sessionId,
		profileId,
		name,
		state,
		browserEpoch,
		revision,
		...chromeGroupId !== void 0 ? { chromeGroupId } : {},
		...windowId !== void 0 ? { windowId } : {},
		...origin !== void 0 ? { origin } : {}
	};
}
function readOrigin(value) {
	return value === "task" || value === "existing" ? value : void 0;
}
function readTab(value) {
	if (!isRecord(value)) return null;
	const tabId = readString(value.tabId);
	const groupId = readString(value.groupId);
	const sessionId = readString(value.sessionId);
	const profileId = readString(value.profileId);
	const url = readString(value.url);
	const title = readString(value.title);
	const state = readState(value.state);
	const browserEpoch = readString(value.browserEpoch);
	const revision = readNumber(value.revision);
	const chromeTabId = readNumber(value.chromeTabId);
	if (!tabId || !groupId || !sessionId || !profileId || url === void 0 || title === void 0 || !state || !browserEpoch || revision === void 0 || chromeTabId === void 0) return null;
	const targetId = readString(value.targetId);
	const cdpSessionId = readString(value.cdpSessionId);
	const origin = readOrigin(value.origin);
	const sourceTabId = readString(value.sourceTabId);
	return {
		tabId,
		groupId,
		sessionId,
		profileId,
		url,
		title,
		state,
		browserEpoch,
		revision,
		chromeTabId,
		...targetId !== void 0 ? { targetId } : {},
		...cdpSessionId !== void 0 ? { cdpSessionId } : {},
		...origin !== void 0 ? { origin } : {},
		...sourceTabId !== void 0 ? { sourceTabId } : {}
	};
}
function readLedgerEntry(value) {
	if (!isRecord(value)) return null;
	const sessionId = readString(value.sessionId);
	const requestId = readString(value.requestId);
	const operation = value.operation === "groups.create" || value.operation === "tabs.create" ? value.operation : void 0;
	const fingerprint = readString(value.fingerprint);
	const createdAt = readNumber(value.createdAt);
	if (!sessionId || !requestId || !operation || !fingerprint || createdAt === void 0) return null;
	const phase = value.phase === "pending" ? "pending" : "completed";
	const groupId = readString(value.groupId);
	const tabId = readString(value.tabId);
	const chromeTabId = readNumber(value.chromeTabId);
	return {
		sessionId,
		requestId,
		operation,
		fingerprint,
		phase,
		createdAt,
		...groupId !== void 0 ? { groupId } : {},
		...tabId !== void 0 ? { tabId } : {},
		...chromeTabId !== void 0 ? { chromeTabId } : {}
	};
}
/** Defensive parse of persisted JSON - storage can hold anything. */
function parseRegistry(raw) {
	if (!isRecord(raw)) return null;
	if (raw.version !== 1) return null;
	const profileId = readString(raw.profileId);
	const browserEpoch = readString(raw.browserEpoch);
	const revision = readNumber(raw.revision);
	if (!profileId || !browserEpoch || revision === void 0) return null;
	if (!Array.isArray(raw.groups) || !Array.isArray(raw.tabs)) return null;
	const groups = raw.groups.map(readGroup).filter((group) => group !== null);
	const tabs = raw.tabs.map(readTab).filter((tab) => tab !== null);
	if (groups.length !== raw.groups.length || tabs.length !== raw.tabs.length) return null;
	const ledgerRaw = raw.requestLedger;
	return {
		version: 1,
		profileId,
		browserEpoch,
		revision,
		groups,
		tabs,
		requestLedger: Array.isArray(ledgerRaw) ? ledgerRaw.map(readLedgerEntry).filter((entry) => entry !== null) : []
	};
}
function findGroup(registry, groupId) {
	return registry.groups.find((group) => group.groupId === groupId);
}
function findTab(registry, tabId) {
	return registry.tabs.find((tab) => tab.tabId === tabId);
}
function findTabByChromeTabId(registry, chromeTabId) {
	return registry.tabs.find((tab) => tab.chromeTabId === chromeTabId);
}
/**
* Chrome numeric ids are only meaningful inside one browser run: after a restart
* (or cleared session storage) the same number can belong to an unrelated tab.
* Runtime lookups must therefore always pin the current epoch and skip records
* that are released or waiting for a rebind.
*/
function findActiveTabByChromeTabId(registry, options) {
	return registry.tabs.find((tab) => {
		return tab.chromeTabId === options.chromeTabId && tab.browserEpoch === options.browserEpoch && tab.state !== "released" && tab.state !== "needs-rebind";
	});
}
/** Tombstone lookup used to block stale async flows from re-adopting a released tab. */
function isChromeTabTombstoned(registry, chromeTabId, options = {}) {
	return registry.tabs.some((tab) => {
		if (tab.chromeTabId !== chromeTabId || tab.state !== "released") return false;
		if (options.browserEpoch !== void 0 && tab.browserEpoch !== options.browserEpoch) return false;
		return true;
	});
}
function activeTabsForGroup(registry, groupId) {
	return registry.tabs.filter((tab) => tab.groupId === groupId && tab.state !== "released");
}
/** Released groups are tombstones: never listed as usable session resources. */
function listSessionGroups(registry, sessionId, profileId) {
	return registry.groups.filter((group) => {
		if (group.sessionId !== sessionId) return false;
		if (group.state === "released") return false;
		if (profileId !== void 0 && group.profileId !== profileId) return false;
		return true;
	});
}
/** Released tabs are tombstones: never listed as usable session resources. */
function listSessionTabs(registry, sessionId, groupId) {
	return registry.tabs.filter((tab) => {
		if (tab.sessionId !== sessionId) return false;
		if (tab.state === "released") return false;
		if (groupId !== void 0 && tab.groupId !== groupId) return false;
		return true;
	});
}
function cloneWithRevision(registry, changes) {
	return {
		...registry,
		revision: registry.revision + 1,
		groups: changes.groups ?? registry.groups,
		tabs: changes.tabs ?? registry.tabs,
		requestLedger: changes.requestLedger ?? registry.requestLedger
	};
}
function addGroup(registry, options) {
	const group = {
		groupId: options.groupId,
		sessionId: options.sessionId,
		profileId: registry.profileId,
		name: options.name,
		state: "ready",
		browserEpoch: options.browserEpoch,
		revision: registry.revision + 1,
		...options.origin !== void 0 ? { origin: options.origin } : {}
	};
	return cloneWithRevision(registry, { groups: [...registry.groups, group] });
}
function renameGroup(registry, options) {
	return cloneWithRevision(registry, { groups: registry.groups.map((group) => {
		if (group.groupId !== options.groupId) return group;
		return {
			...group,
			name: options.name,
			revision: registry.revision + 1
		};
	}) });
}
function setGroupChromeBinding(registry, options) {
	return cloneWithRevision(registry, { groups: registry.groups.map((group) => {
		if (group.groupId !== options.groupId) return group;
		return {
			...group,
			chromeGroupId: options.chromeGroupId,
			windowId: options.windowId,
			revision: registry.revision + 1
		};
	}) });
}
/** Drops the physical Chrome group binding while keeping the logical group alive. */
function clearGroupChromeBinding(registry, options) {
	return cloneWithRevision(registry, { groups: registry.groups.map((group) => {
		if (group.groupId !== options.groupId || group.chromeGroupId === void 0) return group;
		const { chromeGroupId: _chromeGroupId, ...rest } = group;
		return {
			...rest,
			revision: registry.revision + 1
		};
	}) });
}
/** Tracks where the Chrome group lives after the user moves it between windows. */
function setGroupWindowId(registry, options) {
	const group = findGroup(registry, options.groupId);
	if (!group || group.windowId === options.windowId) return registry;
	return cloneWithRevision(registry, { groups: registry.groups.map((candidate) => {
		if (candidate.groupId !== options.groupId) return candidate;
		return {
			...candidate,
			windowId: options.windowId,
			revision: registry.revision + 1
		};
	}) });
}
function setGroupState(registry, options) {
	return cloneWithRevision(registry, { groups: registry.groups.map((group) => {
		if (group.groupId !== options.groupId) return group;
		return {
			...group,
			state: options.state,
			revision: registry.revision + 1
		};
	}) });
}
function addTab(registry, options) {
	const tab = {
		tabId: options.tabId,
		groupId: options.groupId,
		sessionId: options.sessionId,
		profileId: registry.profileId,
		url: options.url,
		title: options.title,
		state: "disconnected",
		browserEpoch: options.browserEpoch,
		revision: registry.revision + 1,
		chromeTabId: options.chromeTabId,
		...options.origin !== void 0 ? { origin: options.origin } : {},
		...options.sourceTabId !== void 0 ? { sourceTabId: options.sourceTabId } : {}
	};
	return cloneWithRevision(registry, { tabs: [...registry.tabs, tab] });
}
function updateTab(registry, tabId, update) {
	return cloneWithRevision(registry, { tabs: registry.tabs.map((tab) => {
		if (tab.tabId !== tabId) return tab;
		return update(tab);
	}) });
}
/** Marks a tab released (tombstone). Never resurrected by reconnect/reconcile. */
function releaseTab(registry, tabId) {
	const tab = findTab(registry, tabId);
	if (!tab || tab.state === "released") return registry;
	return updateTab(registry, tabId, (current) => {
		const { targetId: _targetId, cdpSessionId: _cdpSessionId, ...rest } = current;
		return {
			...rest,
			state: "released",
			revision: registry.revision + 1
		};
	});
}
function setTabAttachment(registry, options) {
	const tab = findTab(registry, options.tabId);
	if (!tab || tab.state === "released") return registry;
	return updateTab(registry, options.tabId, (current) => {
		return {
			...current,
			state: "ready",
			targetId: options.targetId,
			cdpSessionId: options.cdpSessionId,
			revision: registry.revision + 1
		};
	});
}
function clearTabAttachment(registry, tabId) {
	const tab = findTab(registry, tabId);
	if (!tab || tab.state === "released") return registry;
	return updateTab(registry, tabId, (current) => {
		const { targetId: _targetId, cdpSessionId: _cdpSessionId, ...rest } = current;
		return {
			...rest,
			state: "disconnected",
			revision: registry.revision + 1
		};
	});
}
function setTabPageInfo(registry, options) {
	const tab = findTab(registry, options.tabId);
	if (!tab || tab.state === "released") return registry;
	if (tab.url === options.url && tab.title === options.title) return registry;
	return updateTab(registry, options.tabId, (current) => {
		return {
			...current,
			url: options.url,
			title: options.title,
			revision: registry.revision + 1
		};
	});
}
/**
* Pure decision for a create request that may have completed before (ledger
* entry) or be retried with the same requestId. Reusing a requestId with a
* different operation or payload is always rejected. A `pending` entry means a
* previous attempt was interrupted before completion, so the caller must verify
* and resume instead of replaying side effects.
*/
function classifyCreateRequestDedupe(options) {
	const entry = options.ledgerEntry;
	if (!entry) return "proceed";
	if (entry.operation !== options.operation || entry.fingerprint !== options.fingerprint) return "reject-payload-mismatch";
	return entry.phase === "pending" ? "recover-pending" : "replay";
}
/**
* Decides what a retry may do for an interrupted (pending) create. The only
* non-destructive outcome is resuming the debugger attachment for a tab that is
* verifiably still ours; navigation is never replayed because we cannot know
* whether it was already sent.
*/
function classifyPendingCreateRecovery(options) {
	if (!options.hasRecord) return "resource-not-recorded";
	if (options.recordState === "released") return "released";
	if (options.recordBrowserEpoch !== options.browserEpoch) return "unknown";
	if (!options.chromeTabExists) return "unknown";
	if (options.expectedChromeGroupId !== void 0 && options.observedChromeGroupId !== options.expectedChromeGroupId) return "unknown";
	return "resume-attach";
}
/** Flips a pending ledger entry to completed (same transaction as the record). */
function updateRequestLedgerPhase(registry, options) {
	const requestLedger = registry.requestLedger.map((entry) => {
		if (entry.sessionId !== options.sessionId || entry.requestId !== options.requestId) return entry;
		return {
			...entry,
			phase: options.phase,
			...options.chromeTabId !== void 0 ? { chromeTabId: options.chromeTabId } : {}
		};
	});
	if (requestLedger.every((entry, index) => entry === registry.requestLedger[index])) return registry;
	return cloneWithRevision(registry, { requestLedger });
}
/** Stable payload fingerprint for create dedup: retries must match it exactly. */
function buildCreateRequestFingerprint(operation) {
	if (operation.kind === "groups.create") return `groups.create|name=${operation.name}`;
	return `tabs.create|groupId=${operation.groupId}|url=${operation.url}`;
}
function findRequestLedgerEntry(registry, options) {
	return registry.requestLedger.find((entry) => {
		return entry.sessionId === options.sessionId && entry.requestId === options.requestId;
	});
}
function removeRequestLedgerEntry(registry, options) {
	const requestLedger = registry.requestLedger.filter((entry) => {
		return !(entry.sessionId === options.sessionId && entry.requestId === options.requestId);
	});
	if (requestLedger.length === registry.requestLedger.length) return registry;
	return cloneWithRevision(registry, { requestLedger });
}
function appendRequestLedgerEntry(registry, options) {
	const kept = registry.requestLedger.filter((entry) => {
		return !(entry.sessionId === options.entry.sessionId && entry.requestId === options.entry.requestId);
	});
	const maxEntries = Math.max(0, Math.floor(options.maxEntries));
	return cloneWithRevision(registry, { requestLedger: [...kept, options.entry].filter((entry) => {
		return options.now - entry.createdAt <= options.maxAgeMs;
	}).slice(-maxEntries) });
}
/**
* Decides whether a failed `tabs.create` may still remove the Chrome tab it
* created. If the user released it, moved it out of the created group, or the
* record belongs to another browser epoch, the tab is no longer ours and must
* be left open untouched.
*/
function classifyFailedCreateCleanup(options) {
	if (options.recordState === "released") return "leave-user-tab";
	if (options.recordState === "missing") {
		if (options.observedChromeGroupId === null) return "remove-chrome-tab";
		return options.observedChromeGroupId === options.approvedChromeGroupId ? "remove-chrome-tab" : "leave-user-tab";
	}
	if (options.recordBrowserEpoch !== options.browserEpoch) return "leave-user-tab";
	if (options.observedChromeGroupId === null) return "remove-chrome-tab";
	if (options.observedChromeGroupId !== options.approvedChromeGroupId) return "leave-user-tab";
	return "remove-chrome-tab";
}
/**
* Full authoritative snapshot for the relay. Released tombstones are included,
* otherwise the relay would wholesale-replace its cache and forget released
* resources: tabs.list would lose them and later actions would return
* resource-not-found instead of resource-released. A released group and its
* tabs must both be present (the relay refuses tabs that reference unknown
* groups). Publishing a tombstone only records state - authorization still
* comes from the active-only lookups, and releaseTab keeps targetId/cdpSessionId
* stripped.
*/
function buildInventory(registry) {
	return {
		protocolVersion: 1,
		profileId: registry.profileId,
		browserEpoch: registry.browserEpoch,
		revision: registry.revision,
		groups: registry.groups,
		tabs: registry.tabs
	};
}
/**
* Restores persisted ownership against the live Chrome state.
*
* Same browserEpoch: records are verifiable - a tab is kept only when Chrome
* still has the same chromeTabId inside the recorded Chrome group. Anything the
* user moved out / closed while we were offline becomes a tombstone.
*
* New browserEpoch (Chrome restarted, or storage.session was cleared): old
* chromeTabId/windowId/group ids may now belong to unrelated tabs, so nothing is
* auto-adopted. Active records switch to needs-rebind and keep their logical
* identity; stale tombstones are dropped.
*/
function reconcileRegistry(registry, options) {
	if (registry.browserEpoch !== options.browserEpoch) return reconcileAfterBrowserRestart(registry, options.browserEpoch);
	const observedByChromeTabId = new Map(options.observedTabs.map((tab) => [tab.chromeTabId, tab]));
	const observedGroupIds = new Set(options.observedChromeGroupIds);
	let changed = false;
	const tabs = registry.tabs.map((tab) => {
		if (tab.state === "released") return tab;
		if (tab.state === "needs-rebind") return tab;
		if (options.ignoreRecordsNewerThan !== void 0 && tab.revision > options.ignoreRecordsNewerThan) return tab;
		const group = findGroup(registry, tab.groupId);
		if (!group || group.state === "released") {
			changed = true;
			return {
				...tab,
				state: "released",
				revision: registry.revision + 1
			};
		}
		const observed = observedByChromeTabId.get(tab.chromeTabId);
		if (!observed) {
			changed = true;
			return {
				...tab,
				state: "released",
				revision: registry.revision + 1
			};
		}
		if (group.chromeGroupId !== void 0 && observed.chromeGroupId !== group.chromeGroupId) {
			changed = true;
			return {
				...tab,
				state: "released",
				revision: registry.revision + 1
			};
		}
		const { targetId: _targetId, cdpSessionId: _cdpSessionId, ...rest } = tab;
		changed = true;
		return {
			...rest,
			state: "disconnected",
			url: observed.url,
			title: observed.title,
			revision: registry.revision + 1
		};
	});
	const groups = registry.groups.map((group) => {
		if (group.state === "released" || group.state === "needs-rebind") return group;
		if (group.chromeGroupId === void 0) return group;
		if (observedGroupIds.has(group.chromeGroupId)) return group;
		if (options.ignoreRecordsNewerThan !== void 0 && group.revision > options.ignoreRecordsNewerThan) return group;
		changed = true;
		const { chromeGroupId: _chromeGroupId, ...rest } = group;
		return {
			...rest,
			revision: registry.revision + 1
		};
	});
	return {
		registry: {
			...registry,
			groups,
			tabs,
			revision: changed ? registry.revision + 1 : registry.revision
		},
		reattachTabIds: tabs.filter((tab) => {
			if (tab.state !== "disconnected") return false;
			if (options.ignoreRecordsNewerThan === void 0) return true;
			return tab.revision <= options.ignoreRecordsNewerThan;
		}).map((tab) => tab.chromeTabId),
		changed
	};
}
function reconcileAfterBrowserRestart(registry, browserEpoch) {
	const groups = registry.groups.filter((group) => group.state !== "released").map((group) => {
		const { chromeGroupId: _chromeGroupId, windowId: _windowId, ...rest } = group;
		return {
			...rest,
			state: "needs-rebind",
			revision: registry.revision + 1
		};
	});
	const tabs = registry.tabs.filter((tab) => tab.state !== "released").map((tab) => {
		const { targetId: _targetId, cdpSessionId: _cdpSessionId, ...rest } = tab;
		return {
			...rest,
			state: "needs-rebind",
			revision: registry.revision + 1
		};
	});
	return {
		registry: {
			...registry,
			browserEpoch,
			groups,
			tabs,
			revision: registry.revision + 1
		},
		reattachTabIds: [],
		changed: true
	};
}
//#endregion
//#region src/resource-storage.ts
/**
* Persistence for the ownership registry.
*
* - chrome.storage.local holds the authoritative per-profile ownership records.
*   It survives service-worker restarts and browser restarts.
* - chrome.storage.session holds the browserEpoch: it survives service-worker
*   restarts but is cleared when Chrome shuts down, which is exactly how we tell
*   "same Chrome run, worker restarted" apart from "Chrome restarted".
*
* Both areas are pinned to trusted contexts so ownership/epoch data can never be
* read from content scripts. Read/write failures are surfaced, never swallowed:
* the managed layer must not advertise state it could not persist.
*/
var REGISTRY_STORAGE_KEY = "piBrowserRegistry";
var BROWSER_EPOCH_STORAGE_KEY = "piBrowserEpoch";
var RegistryStorageError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "RegistryStorageError";
	}
};
function createOpaqueId(prefix) {
	const values = new Uint32Array(2);
	crypto.getRandomValues(values);
	const random = Array.from(values).map((value) => {
		return value.toString(36);
	}).join("");
	return `${prefix}-${Date.now().toString(36)}-${random}`;
}
async function restrictStorageToTrustedContexts() {
	try {
		await chrome.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
	} catch {}
	try {
		await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
	} catch {}
}
/**
* Returns the browser-run epoch. A missing session value means the browser was
* restarted OR session storage was cleared; either way the previous run's
* chromeTabId/chromeGroupId values may now belong to unrelated tabs (Chrome
* hands out low numeric ids again after a restart), so callers must reconcile
* those records into needs-rebind instead of reusing the numeric Chrome ids.
*/
async function ensureBrowserEpoch() {
	const existingEpoch = (await chrome.storage.session.get(BROWSER_EPOCH_STORAGE_KEY))[BROWSER_EPOCH_STORAGE_KEY];
	if (typeof existingEpoch === "string" && existingEpoch.length > 0) return {
		browserEpoch: existingEpoch,
		restarted: false
	};
	const browserEpoch = createOpaqueId("epoch");
	await chrome.storage.session.set({ [BROWSER_EPOCH_STORAGE_KEY]: browserEpoch });
	return {
		browserEpoch,
		restarted: true
	};
}
/**
* Reads the persisted registry.
*
* - returns null only when nothing was ever stored;
* - throws when storage is unreadable or the stored value is malformed, so the
*   caller can keep the managed layer unavailable instead of overwriting records
*   it could not read.
*/
async function loadRegistry() {
	const raw = (await chrome.storage.local.get(REGISTRY_STORAGE_KEY))[REGISTRY_STORAGE_KEY];
	if (raw === void 0 || raw === null) return null;
	const registry = parseRegistry(raw);
	if (!registry) throw new RegistryStorageError("persisted managed registry is malformed");
	return registry;
}
async function saveRegistry(registry) {
	await chrome.storage.local.set({ [REGISTRY_STORAGE_KEY]: registry });
}
//#endregion
//#region src/keyed-queue.ts
/**
* Serializes async work per key. Tasks sharing a key run strictly in order while
* different keys stay parallel, so per-group mutations (first-tab grouping,
* rename, close) cannot interleave without blocking unrelated work such as
* user-release event handling.
*/
var KeyedSerialQueue = class {
	tails = /* @__PURE__ */ new Map();
	run(key, task) {
		const result = (this.tails.get(key) ?? Promise.resolve()).then(() => {
			return task();
		});
		const tail = result.then(() => {}, () => {});
		this.tails.set(key, tail);
		tail.then(() => {
			if (this.tails.get(key) === tail) this.tails.delete(key);
		});
		return result;
	}
	isBusy(key) {
		return this.tails.has(key);
	}
};
//#endregion
//#region src/internal-moves.ts
var InternalMoves = class {
	entries = /* @__PURE__ */ new Map();
	ttlMs;
	constructor(ttlMs) {
		this.ttlMs = ttlMs;
	}
	register(chromeTabId, options) {
		const now = options.now ?? Date.now();
		this.entries.set(chromeTabId, {
			expectedChromeGroupId: options.expectedChromeGroupId,
			...options.windowId !== void 0 ? { windowId: options.windowId } : {},
			expiresAt: now + this.ttlMs
		});
	}
	/**
	* Returns true only when the observed move matches the operation we started.
	* The marker is consumed in both cases (match or mismatch) so it can never
	* swallow a later user interaction.
	*/
	matches(chromeTabId, options) {
		const entry = this.entries.get(chromeTabId);
		if (!entry) return false;
		const now = options.now ?? Date.now();
		this.entries.delete(chromeTabId);
		if (entry.expiresAt <= now) return false;
		if (options.chromeGroupId === void 0 || options.chromeGroupId !== entry.expectedChromeGroupId) return false;
		if (entry.windowId !== void 0 && options.windowId !== void 0 && options.windowId !== entry.windowId) return false;
		return true;
	}
	clear(chromeTabId) {
		this.entries.delete(chromeTabId);
	}
};
//#endregion
//#region src/persist-queue.ts
/**
* Serial write queue that survives failures: a rejected write never poisons the
* chain, so the next write still runs.
*
* `invalidate()` marks queued-but-not-started writers as stale and resolves only
* after the currently running write settles. Callers await it before re-reading
* authoritative state, so a slower in-flight write can never land after the
* reload/new state (an already-issued chrome.storage write cannot be cancelled).
*/
var PersistQueue = class {
	tail = Promise.resolve();
	generation = 0;
	run(task) {
		const generation = this.generation;
		const guarded = async () => {
			if (generation !== this.generation) return;
			await task();
		};
		const next = this.tail.then(guarded, guarded);
		this.tail = next.then(() => {}, () => {});
		return next;
	}
	/**
	* Skips queued stale writers and waits for the in-flight one to finish. New
	* writers submitted during the drain stay ordered behind it.
	*/
	async invalidate() {
		this.generation += 1;
		const pending = this.tail;
		await pending.catch(() => {});
		if (this.tail === pending) this.tail = Promise.resolve();
	}
};
//#endregion
//#region src/request-tracker.ts
var RequestTracker = class {
	active = /* @__PURE__ */ new Map();
	key(options) {
		return `${options.sessionId}\u0000${options.requestId}`;
	}
	start(options) {
		this.active.set(this.key(options), {
			sessionId: options.sessionId,
			cancelled: false,
			sideEffectsStarted: false
		});
	}
	finish(options) {
		this.active.delete(this.key(options));
	}
	markSideEffects(options) {
		const entry = this.active.get(this.key(options));
		if (entry) entry.sideEffectsStarted = true;
	}
	isCancelled(options) {
		return this.active.get(this.key(options))?.cancelled ?? false;
	}
	/** Cancels only requests started by the same session. */
	cancel(options) {
		const entry = this.active.get(this.key({
			sessionId: options.sessionId,
			requestId: options.targetRequestId
		}));
		if (!entry) return "not-active";
		entry.cancelled = true;
		return "cancelled";
	}
	/** Every in-flight request belongs to the dropped connection. */
	cancelAll() {
		for (const entry of this.active.values()) entry.cancelled = true;
	}
	outcomeForCancelled(options) {
		return this.active.get(this.key(options))?.sideEffectsStarted ? "unknown" : "not-started";
	}
};
//#endregion
//#region src/managed-groups.ts
/**
* Managed (Pi) ownership runtime.
*
* Wraps the pure registry with the Chrome side effects: named groups, atomic
* tab creation, popup inheritance, user-move release tombstones and inventory
* broadcasts. Everything here assumes background.ts wires the dependencies;
* the module itself never guesses ownership from URLs or group titles.
*
* Failure policy: when the persisted registry cannot be read or written the
* managed layer becomes unavailable (all managed requests fail with
* internal-error, no inventory is advertised) instead of pretending success or
* overwriting records it could not read. Legacy behaviour stays untouched.
*/
var MANAGED_GROUP_COLORS = [
	"blue",
	"red",
	"yellow",
	"pink",
	"purple",
	"cyan",
	"orange"
];
var GROUP_NAME_MAX_LENGTH = 200;
var INTERNAL_MOVE_TTL_MS = 3e3;
var MAX_LEDGER_ENTRIES = 200;
var LEDGER_MAX_AGE_MS = 1440 * 60 * 1e3;
var TAB_ID_NONE = -1;
/** Fixed coalescing interval (not a sliding debounce) for tab page-info publishes. */
var PAGE_INFO_PUBLISH_COALESCE_MS = 250;
var ManagedGroupsError = class extends Error {
	code;
	outcome;
	constructor(options) {
		super(options.message);
		this.name = "ManagedGroupsError";
		this.code = options.code;
		this.outcome = options.outcome ?? "not-started";
	}
};
function ok(requestId, data) {
	return {
		requestId,
		ok: true,
		data
	};
}
function fail(requestId, options) {
	return {
		requestId,
		ok: false,
		error: {
			code: options.code,
			message: options.message,
			outcome: options.outcome ?? "not-started"
		}
	};
}
function isBrowserOperation(value) {
	if (typeof value !== "object" || value === null) return false;
	return typeof value.kind === "string";
}
function validateGroupName(raw) {
	const name = typeof raw === "string" ? raw.trim() : "";
	if (name.length === 0) throw new ManagedGroupsError({
		code: "invalid-request",
		message: "group name must not be empty"
	});
	if (name.length > GROUP_NAME_MAX_LENGTH) throw new ManagedGroupsError({
		code: "invalid-request",
		message: `group name must be at most ${GROUP_NAME_MAX_LENGTH} characters`
	});
	return name;
}
/** Only allow navigating to regular web pages; never javascript:/data:/file:/chrome:. */
function validateNavigationUrl(raw) {
	if (typeof raw !== "string" || raw.length === 0) throw new ManagedGroupsError({
		code: "invalid-request",
		message: "url must not be empty"
	});
	if (raw === "about:blank") return raw;
	const parsed = (() => {
		try {
			return new URL(raw);
		} catch {
			throw new ManagedGroupsError({
				code: "invalid-request",
				message: `invalid url: ${raw}`
			});
		}
	})();
	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new ManagedGroupsError({
		code: "invalid-request",
		message: `unsupported url scheme for managed navigation: ${parsed.protocol}`
	});
	return parsed.toString();
}
function chromeGroupColor(index) {
	return MANAGED_GROUP_COLORS[index % MANAGED_GROUP_COLORS.length];
}
function sleep$1(ms) {
	return new Promise((resolve) => {
		setTimeout(resolve, ms);
	});
}
/** Logical name for the internal group that holds one tab attached in place. */
function buildExistingGroupName(title) {
	const trimmed = (title ?? "").trim().slice(0, GROUP_NAME_MAX_LENGTH);
	return trimmed.length > 0 ? trimmed : "Existing tab";
}
/**
* Active tab of every window first; focus only breaks ties; windowId/index keep
* the order stable for pagination. No globally unique current tab is assumed.
*/
function compareDiscoveredTabs(options) {
	const { a, b, focusedWindowIds } = options;
	if (a.active !== b.active) return a.active ? -1 : 1;
	const aFocused = focusedWindowIds.has(a.windowId);
	if (aFocused !== focusedWindowIds.has(b.windowId)) return aFocused ? -1 : 1;
	if (a.windowId !== b.windowId) return a.windowId - b.windowId;
	return a.index - b.index;
}
/**
* Fixed-window trailing coalescer: the first schedule opens a window, later
* calls join it, so bursts collapse without moving the deadline.
*/
var CoalescedPublisher = class {
	timer = null;
	delayMs;
	flush;
	constructor(options) {
		this.delayMs = options.delayMs;
		this.flush = options.flush;
	}
	schedule() {
		if (this.timer !== null) return;
		this.timer = setTimeout(() => {
			this.timer = null;
			this.flush();
		}, this.delayMs);
	}
};
var ManagedGroups = class {
	deps;
	registry = null;
	browserEpoch = "";
	generation = 0;
	readyPromise = null;
	unavailableReason = null;
	writeQueue = new PersistQueue();
	publishQueue = Promise.resolve();
	connectQueue = Promise.resolve();
	groupQueue = new KeyedSerialQueue();
	internalMoves = new InternalMoves(INTERNAL_MOVE_TTL_MS);
	requests = new RequestTracker();
	adoptingChromeTabIds = /* @__PURE__ */ new Set();
	pendingAdoptions = /* @__PURE__ */ new Set();
	inFlightRequests = /* @__PURE__ */ new Map();
	/** Connection generation captured when the pending page-info publish was scheduled. */
	pageInfoPublishGeneration = 0;
	pageInfoPublisher = new CoalescedPublisher({
		delayMs: PAGE_INFO_PUBLISH_COALESCE_MS,
		flush: () => {
			this.flushPageInfoPublish();
		}
	});
	constructor(deps) {
		this.deps = deps;
	}
	/** Initialization barrier: every entry point awaits this before touching state. */
	initialize() {
		if (!this.readyPromise) this.readyPromise = this.loadState().catch((error) => {
			this.unavailableReason = error instanceof Error ? error.message : String(error);
			this.registry = null;
			this.deps.logger.error("Managed registry unavailable, managed features disabled:", error);
		});
		return this.readyPromise;
	}
	/** Retries a failed load once (used by WS connect and requests) so transient errors recover. */
	async retryInitialize() {
		if (this.unavailableReason !== null) {
			this.readyPromise = null;
			this.unavailableReason = null;
			await this.writeQueue.invalidate();
		}
		await this.initialize();
	}
	isAvailable() {
		return this.registry !== null && this.unavailableReason === null;
	}
	ensureAvailable() {
		if (!this.isAvailable()) throw new ManagedGroupsError({
			code: "internal-error",
			message: `managed registry unavailable: ${this.unavailableReason ?? "not initialized"}`
		});
	}
	async loadState() {
		await restrictStorageToTrustedContexts();
		const epoch = await ensureBrowserEpoch();
		const profileId = await this.deps.getProfileId();
		this.browserEpoch = epoch.browserEpoch;
		const stored = await loadRegistry();
		if (!stored) {
			this.registry = createEmptyRegistry({
				profileId,
				browserEpoch: this.browserEpoch
			});
			await this.persist();
			return;
		}
		if (stored.profileId !== profileId) throw new Error(`persisted managed registry belongs to profile ${stored.profileId}, not ${profileId}`);
		this.registry = stored;
		if (epoch.restarted) this.deps.logger.warn(`Managed registry: Chrome restarted (new browserEpoch), ${stored.groups.length} group(s) / ${stored.tabs.length} tab(s) will be reconciled against a fresh browser`);
	}
	getRegistry() {
		if (!this.registry) throw new ManagedGroupsError({
			code: "internal-error",
			message: "managed registry is not initialized"
		});
		return this.registry;
	}
	mutate(updater) {
		const next = updater(this.getRegistry());
		this.registry = next;
		return next;
	}
	async persist() {
		const snapshot = this.getRegistry();
		try {
			await this.writeQueue.run(() => {
				return saveRegistry(snapshot);
			});
		} catch (error) {
			this.unavailableReason = error instanceof Error ? error.message : String(error);
			this.deps.logger.error("Failed to persist managed registry:", error);
			throw error;
		}
	}
	async publishInventory() {
		if (!this.isAvailable()) return;
		const snapshot = this.getRegistry();
		this.publishQueue = this.publishQueue.then(() => {
			this.deps.sendMessage({
				method: "browserInventory",
				params: buildInventory(snapshot)
			});
		}).catch((error) => {
			this.deps.logger.error("Failed to publish managed inventory:", error);
		});
		await this.publishQueue;
	}
	getManagedChromeGroupIds() {
		if (!this.registry) return [];
		return this.registry.groups.filter((group) => {
			return group.chromeGroupId !== void 0 && group.browserEpoch === this.browserEpoch && group.state !== "released" && group.state !== "needs-rebind";
		}).map((group) => group.chromeGroupId);
	}
	getManagedChromeTabIds() {
		const pending = Array.from(this.pendingAdoptions);
		if (!this.registry) return pending;
		return [...this.registry.tabs.filter((tab) => {
			return tab.browserEpoch === this.browserEpoch && tab.state !== "released" && tab.state !== "needs-rebind";
		}).map((tab) => tab.chromeTabId), ...pending];
	}
	isManagedChromeTabId(chromeTabId) {
		if (this.pendingAdoptions.has(chromeTabId)) return true;
		if (!this.registry) return false;
		return findActiveTabByChromeTabId(this.registry, {
			chromeTabId,
			browserEpoch: this.browserEpoch
		}) !== void 0;
	}
	findManagedTabByChromeTabId(chromeTabId) {
		if (!this.registry) return void 0;
		return findActiveTabByChromeTabId(this.registry, {
			chromeTabId,
			browserEpoch: this.browserEpoch
		});
	}
	/**
	* True when this tab was attached in place, so its window layout and Chrome
	* groups must be left alone — including the child tabs it opens.
	*/
	isInPlaceManagedChromeTab(chromeTabId) {
		const tab = this.findManagedTabByChromeTabId(chromeTabId);
		if (!tab) return false;
		return findGroup(this.getRegistry(), tab.groupId)?.origin === "existing";
	}
	/** Called after every WS (re)connect: restore bindings before any CDP routing. */
	handleWsConnected() {
		this.connectQueue = this.connectQueue.then(() => {
			return this.restoreOnConnect();
		}).catch((error) => {
			this.deps.logger.error("Managed restore failed:", error);
		});
		return this.connectQueue;
	}
	async restoreOnConnect() {
		await this.retryInitialize();
		if (!this.isAvailable()) {
			this.deps.logger.warn("Skipping managed restore: registry unavailable");
			return;
		}
		this.generation += 1;
		const generation = this.generation;
		const revisionBeforeObserve = this.getRegistry().revision;
		const observed = await this.observeChromeState();
		if (generation !== this.generation) return;
		const result = reconcileRegistry(this.getRegistry(), {
			browserEpoch: this.browserEpoch,
			observedTabs: observed.observedTabs,
			observedChromeGroupIds: observed.observedChromeGroupIds,
			ignoreRecordsNewerThan: revisionBeforeObserve
		});
		this.registry = result.registry;
		await this.persist();
		await this.reattachTabs(result.reattachTabIds, generation);
		await this.publishInventory();
	}
	async observeChromeState() {
		return {
			observedTabs: (await chrome.tabs.query({})).filter((tab) => tab.id !== void 0).map((tab) => {
				return {
					chromeTabId: tab.id,
					chromeGroupId: tab.groupId ?? TAB_ID_NONE,
					windowId: tab.windowId,
					url: tab.url ?? "",
					title: tab.title ?? ""
				};
			}),
			observedChromeGroupIds: (await chrome.tabGroups.query({})).map((group) => group.id)
		};
	}
	async reattachTabs(chromeTabIds, generation) {
		for (const chromeTabId of chromeTabIds) {
			if (generation !== this.generation) return;
			const tab = findTabByChromeTabId(this.getRegistry(), chromeTabId);
			if (!tab || tab.browserEpoch !== this.browserEpoch || tab.state !== "disconnected") continue;
			if (isChromeTabTombstoned(this.getRegistry(), chromeTabId, { browserEpoch: this.browserEpoch })) continue;
			if (!await this.chromeTabExists(chromeTabId)) {
				await this.releaseManagedTab({
					tabId: tab.tabId,
					reason: "tab-disappeared-before-reattach",
					ungroup: false
				});
				continue;
			}
			try {
				const attached = await this.deps.attachTab(chromeTabId);
				if (generation !== this.generation) return;
				const current = findTab(this.getRegistry(), tab.tabId);
				if (!current || current.state === "released") continue;
				this.mutate((registry) => {
					return setTabAttachment(registry, {
						tabId: tab.tabId,
						targetId: attached.targetInfo.targetId,
						cdpSessionId: attached.sessionId
					});
				});
				this.mutate((registry) => {
					return setTabPageInfo(registry, {
						tabId: tab.tabId,
						url: attached.targetInfo.url ?? current.url,
						title: attached.targetInfo.title ?? current.title
					});
				});
				this.deps.logger.debug(`Managed tab re-attached after reconnect: chromeTabId=${chromeTabId}`);
			} catch (error) {
				this.deps.logger.warn(`Failed to re-attach managed tab ${chromeTabId}, keeping ownership:`, error);
				await sleep$1(50);
			}
		}
		await this.persist();
	}
	async handleBrowserRequest(request) {
		const requestId = typeof request?.requestId === "string" ? request.requestId : "";
		try {
			if (!requestId) throw new ManagedGroupsError({
				code: "invalid-request",
				message: "requestId must not be empty"
			});
			if (typeof request.sessionId !== "string" || request.sessionId.length === 0) throw new ManagedGroupsError({
				code: "invalid-request",
				message: "sessionId must not be empty"
			});
			if (!isBrowserOperation(request.operation)) throw new ManagedGroupsError({
				code: "invalid-request",
				message: "operation.kind is required"
			});
			if (request.operation.kind === "request.cancel") return this.handleRequestCancel(request);
			await this.retryInitialize();
			await this.connectQueue;
			this.ensureAvailable();
			const dedupe = this.buildCreateDedupeContext(request);
			let recoveryEntry;
			if (dedupe) {
				const decision = classifyCreateRequestDedupe({
					ledgerEntry: dedupe.ledgerEntry,
					operation: dedupe.operation,
					fingerprint: dedupe.fingerprint
				});
				if (decision === "reject-payload-mismatch") throw new ManagedGroupsError({
					code: "invalid-request",
					message: `requestId ${requestId} was already used with a different payload`
				});
				if (decision === "replay" && dedupe.ledgerEntry) return this.replayCompletedCreate(requestId, dedupe.ledgerEntry);
				if (decision === "recover-pending") recoveryEntry = dedupe.ledgerEntry;
			}
			const inFlightKey = dedupe?.key ?? `${request.sessionId}\u0000${requestId}`;
			const existing = this.inFlightRequests.get(inFlightKey);
			if (existing) {
				if (dedupe && existing.fingerprint !== void 0 && existing.fingerprint !== dedupe.fingerprint) throw new ManagedGroupsError({
					code: "invalid-request",
					message: `requestId ${requestId} is in flight with a different payload`
				});
				return existing.promise;
			}
			this.requests.start({
				sessionId: request.sessionId,
				requestId
			});
			const context = {
				sessionId: request.sessionId,
				requestId,
				generation: this.generation
			};
			const promise = recoveryEntry ? this.dispatchPendingRecovery(request, recoveryEntry, context) : this.dispatchRequest(request, context);
			this.inFlightRequests.set(inFlightKey, {
				fingerprint: dedupe?.fingerprint,
				promise
			});
			try {
				return await promise;
			} finally {
				this.inFlightRequests.delete(inFlightKey);
				this.requests.finish({
					sessionId: request.sessionId,
					requestId
				});
			}
		} catch (error) {
			return this.errorResponse(requestId, error);
		}
	}
	/**
	* Recovery of an interrupted create runs through the per-group queue and the
	* request tracker like a normal create, with the same cancellation and owner
	* fences, so a cancel can stop it before it touches Chrome.
	*/
	dispatchPendingRecovery(request, entry, context) {
		const queueKey = entry.groupId ?? `pending:${entry.requestId}`;
		return this.groupQueue.run(queueKey, () => {
			return this.recoverPendingCreate(request, entry, context);
		});
	}
	/**
	* Completed-create dedup is persisted in the registry, so a retry with the
	* same sessionId + requestId + payload returns the original resource instead
	* of creating a duplicate after a reconnect or service-worker restart. Reusing
	* the same requestId with a different payload is rejected.
	*/
	buildCreateDedupeContext(request) {
		const operation = request.operation;
		if (operation.kind !== "groups.create" && operation.kind !== "tabs.create") return null;
		const fingerprint = operation.kind === "groups.create" ? buildCreateRequestFingerprint({
			kind: "groups.create",
			name: validateGroupName(operation.name)
		}) : buildCreateRequestFingerprint({
			kind: "tabs.create",
			groupId: operation.groupId,
			url: validateNavigationUrl(operation.url)
		});
		const ledgerEntry = findRequestLedgerEntry(this.getRegistry(), {
			sessionId: request.sessionId,
			requestId: request.requestId
		});
		return {
			key: `${request.sessionId}\u0000${request.requestId}`,
			operation: operation.kind,
			fingerprint,
			ledgerEntry
		};
	}
	replayCompletedCreate(requestId, entry) {
		const registry = this.getRegistry();
		if (entry.operation === "groups.create") {
			const group = entry.groupId ? findGroup(registry, entry.groupId) : void 0;
			if (!group || group.state === "released") throw new ManagedGroupsError({
				code: "resource-released",
				message: "the group created by this request is no longer active"
			});
			return ok(requestId, { group });
		}
		const tab = entry.tabId ? findTab(registry, entry.tabId) : void 0;
		if (!tab || tab.state === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: "the tab created by this request is no longer active"
		});
		return ok(requestId, { tab });
	}
	rememberCreate(request, options) {
		const operation = request.operation.kind === "groups.create" ? "groups.create" : "tabs.create";
		const entry = {
			sessionId: request.sessionId,
			requestId: request.requestId,
			operation,
			fingerprint: options.fingerprint,
			phase: options.phase,
			createdAt: options.now,
			...options.groupId !== void 0 ? { groupId: options.groupId } : {},
			...options.tabId !== void 0 ? { tabId: options.tabId } : {},
			...options.chromeTabId !== void 0 ? { chromeTabId: options.chromeTabId } : {}
		};
		this.mutate((registry) => {
			return appendRequestLedgerEntry(registry, {
				entry,
				now: options.now,
				maxEntries: MAX_LEDGER_ENTRIES,
				maxAgeMs: LEDGER_MAX_AGE_MS
			});
		});
	}
	forgetCreate(request) {
		this.mutate((registry) => {
			return removeRequestLedgerEntry(registry, {
				sessionId: request.sessionId,
				requestId: request.requestId
			});
		});
	}
	async dispatchRequest(request, context) {
		const operation = request.operation;
		switch (operation.kind) {
			case "groups.list": return this.handleGroupsList(request);
			case "groups.create": return this.handleGroupsCreate(request, operation, context);
			case "groups.rename": return this.handleGroupsRename(request, operation);
			case "groups.close": return this.handleGroupsClose(request, operation);
			case "tabs.list": return this.handleTabsList(request, operation);
			case "tabs.discover": return this.handleTabsDiscover(request, operation);
			case "tabs.attach": return this.handleTabsAttach(request, operation, context);
			case "tabs.activate": return this.handleTabsActivate(request, operation);
			case "tabs.create": return this.groupQueue.run(operation.groupId, () => {
				return this.handleTabsCreate(request, operation, context);
			});
			case "tabs.close": return this.handleTabsClose(request, operation);
			case "tabs.release": return this.handleTabsRelease(request, operation);
			case "tab.resolve": return this.handleTabResolve(request, operation);
			case "request.cancel": return this.handleRequestCancel(request);
			default: return fail(request.requestId, {
				code: "unsupported-capability",
				message: `operation ${operation.kind} is not handled by the extension`
			});
		}
	}
	errorResponse(requestId, error) {
		if (error instanceof ManagedGroupsError) return fail(requestId, {
			code: error.code,
			message: error.message,
			outcome: error.outcome
		});
		const message = error instanceof Error ? error.message : String(error);
		this.deps.logger.error("Managed request failed:", error);
		return fail(requestId, {
			code: "internal-error",
			message,
			outcome: "unknown"
		});
	}
	/**
	* Fence checked before every Chrome write in a request flow: the connection
	* generation must not have changed (a dropped socket invalidates its requests),
	* the request must not have been cancelled, and - when a tab id is given - the
	* tab must still be owned by this session and epoch, not released.
	*/
	assertCanContinue(context, options = {}) {
		if (context.generation !== this.generation) throw new ManagedGroupsError({
			code: "internal-error",
			message: "connection generation changed while the request was running; remaining steps aborted",
			outcome: "unknown"
		});
		if (this.requests.isCancelled({
			sessionId: context.sessionId,
			requestId: context.requestId
		})) throw new ManagedGroupsError({
			code: "cancelled",
			message: "request was cancelled; remaining steps aborted",
			outcome: this.requests.outcomeForCancelled({
				sessionId: context.sessionId,
				requestId: context.requestId
			})
		});
		if (options.tabId !== void 0) {
			const tab = findTab(this.getRegistry(), options.tabId);
			if (!tab || tab.state === "released") throw new ManagedGroupsError({
				code: "resource-released",
				message: "tab was released while the request was running; not touching Chrome further",
				outcome: "unknown"
			});
			if (tab.browserEpoch !== this.browserEpoch) throw new ManagedGroupsError({
				code: "needs-rebind",
				message: "tab belongs to a previous browser run; its Chrome mapping is not reused",
				outcome: "unknown"
			});
		}
	}
	/** request.cancel: stops future steps of a same-session request, never queued. */
	handleRequestCancel(request) {
		const operation = request.operation;
		if (operation.kind !== "request.cancel") throw new ManagedGroupsError({
			code: "invalid-request",
			message: "expected request.cancel"
		});
		const targetRequestId = operation.targetRequestId;
		if (typeof targetRequestId !== "string" || targetRequestId.length === 0) throw new ManagedGroupsError({
			code: "invalid-request",
			message: "targetRequestId must not be empty"
		});
		const text = this.requests.cancel({
			sessionId: request.sessionId,
			targetRequestId
		}) === "cancelled" ? `cancel requested for ${targetRequestId}` : `no active request ${targetRequestId} in this session`;
		return ok(request.requestId, { text });
	}
	/**
	* The websocket connection dropped: invalidate its generation and cancel every
	* control request that belongs to it. Ownership records are untouched, so a
	* later reconnect restores bindings without replaying operations.
	*/
	handleWsDisconnected() {
		this.generation += 1;
		this.requests.cancelAll();
		this.deps.logger.debug("Managed transport disconnected: in-flight control requests invalidated");
	}
	requireGroup(options) {
		const group = findGroup(this.getRegistry(), options.groupId);
		if (!group) throw new ManagedGroupsError({
			code: "resource-not-found",
			message: `group not found: ${options.groupId}`
		});
		if (group.sessionId !== options.sessionId) throw new ManagedGroupsError({
			code: "ownership-mismatch",
			message: `group ${options.groupId} belongs to another session`
		});
		return group;
	}
	requireTab(options) {
		const tab = findTab(this.getRegistry(), options.tabId);
		if (!tab || tab.state === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: `tab not found or released: ${options.tabId}`
		});
		if (tab.sessionId !== options.sessionId) throw new ManagedGroupsError({
			code: "ownership-mismatch",
			message: `tab ${options.tabId} belongs to another session`
		});
		return tab;
	}
	async handleGroupsList(request) {
		const groups = listSessionGroups(this.getRegistry(), request.sessionId);
		return ok(request.requestId, { groups });
	}
	async handleGroupsCreate(request, operation, context) {
		const name = validateGroupName(operation.name);
		this.assertCanContinue(context);
		const groupId = createOpaqueId("pgrp");
		this.mutate((registry) => {
			return addGroup(registry, {
				groupId,
				sessionId: request.sessionId,
				name,
				browserEpoch: this.browserEpoch
			});
		});
		this.requests.markSideEffects({
			sessionId: context.sessionId,
			requestId: context.requestId
		});
		this.rememberCreate(request, {
			fingerprint: buildCreateRequestFingerprint({
				kind: "groups.create",
				name
			}),
			phase: "completed",
			groupId,
			now: Date.now()
		});
		await this.persist();
		await this.publishInventory();
		const group = findGroup(this.getRegistry(), groupId);
		if (!group) throw new ManagedGroupsError({
			code: "internal-error",
			message: "group disappeared right after creation"
		});
		return ok(request.requestId, { group });
	}
	async handleGroupsRename(request, operation) {
		return this.groupQueue.run(operation.groupId, async () => {
			const name = validateGroupName(operation.name);
			const group = this.requireGroup({
				groupId: operation.groupId,
				sessionId: request.sessionId
			});
			if (group.state === "released") throw new ManagedGroupsError({
				code: "resource-released",
				message: `group ${group.groupId} is released`
			});
			if (group.state === "needs-rebind" || group.browserEpoch !== this.browserEpoch) throw new ManagedGroupsError({
				code: "needs-rebind",
				message: `group ${group.groupId} belongs to a previous browser run: the record is kept, its old Chrome mapping is not reused, and it is not recovered automatically`
			});
			if (group.chromeGroupId !== void 0) {
				const bound = group.chromeGroupId;
				if (await this.chromeGroupExists(bound)) await chrome.tabGroups.update(bound, { title: name });
				else this.mutate((registry) => {
					return clearGroupChromeBinding(registry, { groupId: group.groupId });
				});
			}
			this.mutate((registry) => {
				return renameGroup(registry, {
					groupId: group.groupId,
					name
				});
			});
			await this.persist();
			await this.publishInventory();
			const updated = findGroup(this.getRegistry(), group.groupId);
			if (!updated) throw new ManagedGroupsError({
				code: "internal-error",
				message: "group disappeared during rename"
			});
			return ok(request.requestId, { group: updated });
		});
	}
	async handleGroupsClose(request, operation) {
		return this.groupQueue.run(operation.groupId, async () => {
			const group = this.requireGroup({
				groupId: operation.groupId,
				sessionId: request.sessionId
			});
			if (group.state === "released") return ok(request.requestId, { group });
			for (const tab of activeTabsForGroup(this.getRegistry(), group.groupId)) await this.closeManagedTab(tab.tabId);
			this.mutate((registry) => {
				return setGroupState(registry, {
					groupId: group.groupId,
					state: "released"
				});
			});
			await this.persist();
			await this.publishInventory();
			const closed = findGroup(this.getRegistry(), group.groupId);
			if (!closed) throw new ManagedGroupsError({
				code: "internal-error",
				message: "group disappeared during close"
			});
			return ok(request.requestId, { group: closed });
		});
	}
	async handleTabsList(request, operation) {
		if (operation.groupId !== void 0) {
			const group = this.requireGroup({
				groupId: operation.groupId,
				sessionId: request.sessionId
			});
			const tabs = listSessionTabs(this.getRegistry(), request.sessionId, group.groupId).filter((tab) => {
				return operation.sourceTabId === void 0 || tab.sourceTabId === operation.sourceTabId;
			});
			return ok(request.requestId, { tabs });
		}
		const tabs = listSessionTabs(this.getRegistry(), request.sessionId).filter((tab) => {
			return operation.sourceTabId === void 0 || tab.sourceTabId === operation.sourceTabId;
		});
		return ok(request.requestId, { tabs });
	}
	/**
	* tabs.discover: metadata-only listing of the real tabs of this profile.
	*
	* Returns one entry per tab of every window so Pi can match the user's
	* description ("the one with the invoice, second window"). There is no single
	* "current tab": each window has its own active tab and the browser may have
	* no OS focus at all while the user is typing in the terminal. Listing never
	* reads page content.
	*/
	async handleTabsDiscover(request, operation) {
		const [chromeTabs, windows] = await Promise.all([chrome.tabs.query({}), chrome.windows.getAll({ populate: false })]);
		const windowTypes = /* @__PURE__ */ new Map();
		const focusedWindowIds = /* @__PURE__ */ new Set();
		for (const window of windows) {
			if (window.id === void 0) continue;
			if (window.type !== void 0) windowTypes.set(window.id, window.type);
			if (window.focused) focusedWindowIds.add(window.id);
		}
		const query = operation.query?.trim().toLowerCase();
		const candidates = chromeTabs.filter((tab) => {
			if (tab.id === void 0) return false;
			if (operation.windowId !== void 0 && tab.windowId !== operation.windowId) return false;
			if (query !== void 0 && query.length > 0) {
				if (!`${tab.title ?? ""}\n${tab.url ?? ""}`.toLowerCase().includes(query)) return false;
			}
			return true;
		}).sort((a, b) => {
			return compareDiscoveredTabs({
				a,
				b,
				focusedWindowIds
			});
		}).map((tab) => {
			return this.buildCandidate({
				chromeTab: tab,
				focusedWindowIds,
				windowType: windowTypes.get(tab.windowId),
				sessionId: request.sessionId
			});
		}).filter((candidate) => {
			return operation.includeManaged === false ? !candidate.managed : true;
		});
		const skipped = candidates.filter((candidate) => !candidate.attachable).length;
		const text = `Discovered ${candidates.length} tab(s) in this profile across ${windows.length} window(s)` + (skipped > 0 ? `; ${skipped} cannot be attached (see reason on each entry)` : "") + `. Listing is metadata only: no page content was read. Other profiles are listed separately by the runtime.`;
		return ok(request.requestId, {
			candidates,
			text
		});
	}
	buildCandidate(options) {
		const chromeTab = options.chromeTab;
		const chromeTabId = chromeTab.id;
		const url = chromeTab.url ?? "";
		const title = chromeTab.title ?? "";
		const managed = findActiveTabByChromeTabId(this.getRegistry(), {
			chromeTabId,
			browserEpoch: this.browserEpoch
		});
		const unsupported = options.windowType !== void 0 && options.windowType !== "normal";
		const restricted = this.deps.isRestrictedUrl(url);
		const ownedByOtherSession = managed !== void 0 && managed.sessionId !== options.sessionId;
		const attachable = !unsupported && !restricted && !ownedByOtherSession;
		const base = {
			candidateId: buildTabCandidateId({
				profileId: this.getRegistry().profileId,
				browserEpoch: this.browserEpoch,
				chromeTabId
			}),
			profileId: this.getRegistry().profileId,
			profileLabel: "",
			browser: "",
			browserEpoch: this.browserEpoch,
			windowId: chromeTab.windowId,
			active: chromeTab.active === true,
			windowFocused: options.focusedWindowIds.has(chromeTab.windowId),
			chromeTabId,
			url,
			title,
			managed: managed !== void 0,
			ownedByThisSession: managed !== void 0 && !ownedByOtherSession
		};
		if (unsupported) return {
			...base,
			attachable: false,
			reason: "unsupported-page"
		};
		if (restricted) return {
			...base,
			attachable: false,
			reason: "restricted-url"
		};
		if (managed !== void 0) return {
			...base,
			attachable,
			tabId: managed.tabId,
			...ownedByOtherSession ? { reason: "owned-by-other-session" } : {}
		};
		return {
			...base,
			attachable: true
		};
	}
	/**
	* tabs.attach: take control of an existing tab without disturbing it.
	*
	* No reload, no window move, no Chrome tab group: the tab keeps its scroll
	* position, form state and group membership. Only the tab named by the
	* candidate is attached - never the rest of its Chrome group. The internal
	* logical group this creates is marked `existing`, which is what stops
	* reconcile/tab.resolve from releasing it for "not being in a task group".
	*/
	async handleTabsAttach(request, operation, context) {
		const parsed = parseTabCandidateId(operation.candidateId);
		if (!parsed) throw new ManagedGroupsError({
			code: "invalid-request",
			message: "candidateId is not a discovery id; run tabs.discover again"
		});
		const registry = this.getRegistry();
		if (parsed.profileId !== registry.profileId) throw new ManagedGroupsError({
			code: "ownership-mismatch",
			message: `discovery ${operation.candidateId} belongs to profile ${parsed.profileId}, not this one`
		});
		if (parsed.browserEpoch !== this.browserEpoch) throw new ManagedGroupsError({
			code: "stale-snapshot",
			message: "this tab was discovered in an earlier browser run; discover it again before attaching"
		});
		this.assertCanContinue(context);
		const chromeTab = await chrome.tabs.get(parsed.chromeTabId).catch(() => {
			return null;
		});
		if (!chromeTab) throw new ManagedGroupsError({
			code: "resource-not-found",
			message: `the discovered tab no longer exists in Chrome (chromeTabId=${parsed.chromeTabId})`
		});
		if (this.deps.isRestrictedUrl(chromeTab.url)) throw new ManagedGroupsError({
			code: "unsupported-capability",
			message: "this page cannot be controlled (browser-internal or restricted page)"
		});
		const chromeTabId = parsed.chromeTabId;
		const url = chromeTab.url ?? "";
		const title = chromeTab.title ?? "";
		const existing = findActiveTabByChromeTabId(this.getRegistry(), {
			chromeTabId,
			browserEpoch: this.browserEpoch
		});
		if (existing) {
			if (existing.sessionId !== request.sessionId) throw new ManagedGroupsError({
				code: "ownership-mismatch",
				message: `tab ${existing.tabId} is already controlled by another session`
			});
			if (existing.state !== "ready") {
				const attached = await this.deps.attachTab(chromeTabId);
				this.assertCanContinue(context, { tabId: existing.tabId });
				this.mutate((current) => {
					return setTabAttachment(current, {
						tabId: existing.tabId,
						targetId: attached.targetInfo.targetId,
						cdpSessionId: attached.sessionId
					});
				});
			}
			this.mutate((current) => {
				return setTabPageInfo(current, {
					tabId: existing.tabId,
					url,
					title
				});
			});
			await this.persist();
			await this.publishInventory();
			const current = findTab(this.getRegistry(), existing.tabId);
			if (!current) throw new ManagedGroupsError({
				code: "internal-error",
				message: "tab vanished while re-attaching"
			});
			return ok(request.requestId, { tab: current });
		}
		const groupId = createOpaqueId("pgrp");
		const tabId = createOpaqueId("ptab");
		this.mutate((current) => {
			return addGroup(current, {
				groupId,
				sessionId: request.sessionId,
				name: buildExistingGroupName(title),
				browserEpoch: this.browserEpoch,
				origin: "existing"
			});
		});
		this.mutate((current) => {
			return addTab(current, {
				tabId,
				groupId,
				sessionId: request.sessionId,
				chromeTabId,
				url,
				title,
				browserEpoch: this.browserEpoch,
				origin: "existing"
			});
		});
		await this.persist();
		try {
			this.assertCanContinue(context, { tabId });
			const attached = await this.deps.attachTab(chromeTabId);
			this.assertCanContinue(context, { tabId });
			this.mutate((current) => {
				return setTabAttachment(current, {
					tabId,
					targetId: attached.targetInfo.targetId,
					cdpSessionId: attached.sessionId
				});
			});
			this.mutate((current) => {
				return setTabPageInfo(current, {
					tabId,
					url,
					title
				});
			});
			await this.persist();
			await this.publishInventory();
		} catch (error) {
			this.mutate((current) => {
				return releaseTab(current, tabId);
			});
			this.mutate((current) => {
				return setGroupState(current, {
					groupId,
					state: "released"
				});
			});
			await this.persist();
			await this.publishInventory();
			throw error;
		}
		const tab = findTab(this.getRegistry(), tabId);
		if (!tab) throw new ManagedGroupsError({
			code: "internal-error",
			message: "attached tab vanished from the registry"
		});
		return ok(request.requestId, { tab });
	}
	/**
	* tabs.activate: make the original tab the active tab of its window again
	* after reading a link elsewhere. It never navigates, recreates or closes the
	* tab, and it does not steal OS focus from the terminal.
	*/
	async handleTabsActivate(request, operation) {
		const tab = this.requireTab({
			tabId: operation.tabId,
			sessionId: request.sessionId
		});
		if (tab.state === "needs-rebind" || tab.browserEpoch !== this.browserEpoch) throw new ManagedGroupsError({
			code: "needs-rebind",
			message: `tab ${tab.tabId} belongs to a previous browser run; its Chrome mapping is not reused`
		});
		const chromeTab = await chrome.tabs.update(tab.chromeTabId, { active: true }).catch(() => {
			return null;
		});
		if (!chromeTab) {
			await this.releaseManagedTab({
				tabId: tab.tabId,
				reason: "activate-tab-missing",
				ungroup: false
			});
			throw new ManagedGroupsError({
				code: "resource-released",
				message: `tab ${tab.tabId} no longer exists in Chrome`
			});
		}
		this.mutate((registry) => {
			return setTabPageInfo(registry, {
				tabId: tab.tabId,
				url: chromeTab.url ?? tab.url,
				title: chromeTab.title ?? tab.title
			});
		});
		await this.persist();
		const activated = findTab(this.getRegistry(), tab.tabId);
		if (!activated) throw new ManagedGroupsError({
			code: "internal-error",
			message: "tab vanished during activate"
		});
		return ok(request.requestId, { tab: activated });
	}
	async handleTabsCreate(request, operation, context) {
		const group = this.requireGroup({
			groupId: operation.groupId,
			sessionId: request.sessionId
		});
		if (group.state === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: `group ${group.groupId} is released`
		});
		if (group.state === "needs-rebind" || group.browserEpoch !== this.browserEpoch) throw new ManagedGroupsError({
			code: "needs-rebind",
			message: `group ${group.groupId} was created in a previous browser run: its Chrome mapping is not reused and it is kept as a needs-rebind record. It is not recovered automatically; close it explicitly or create a new group.`
		});
		const url = validateNavigationUrl(operation.url);
		this.assertCanContinue(context);
		const tabId = createOpaqueId("ptab");
		const fingerprint = buildCreateRequestFingerprint({
			kind: "tabs.create",
			groupId: operation.groupId,
			url
		});
		this.rememberCreate(request, {
			fingerprint,
			phase: "pending",
			tabId,
			groupId: operation.groupId,
			now: Date.now()
		});
		await this.persist();
		let chromeTabId;
		let approvedChromeGroupId;
		let recordPersisted = false;
		try {
			this.assertCanContinue(context);
			const windowId = await this.resolveGroupWindow(group);
			this.assertCanContinue(context);
			const created = await chrome.tabs.create({
				url: "about:blank",
				active: false,
				...windowId !== void 0 ? { windowId } : {}
			});
			const createdChromeTabId = created.id;
			if (createdChromeTabId === void 0) throw new ManagedGroupsError({
				code: "internal-error",
				message: "Chrome did not return a tab id"
			});
			chromeTabId = createdChromeTabId;
			this.requests.markSideEffects({
				sessionId: context.sessionId,
				requestId: context.requestId
			});
			this.assertCanContinue(context);
			const chromeGroupId = await this.ensureTabInManagedGroup({
				chromeTabId: createdChromeTabId,
				group,
				windowId: created.windowId
			});
			approvedChromeGroupId = chromeGroupId;
			this.mutate((registry) => {
				return addTab(registry, {
					tabId,
					groupId: group.groupId,
					sessionId: request.sessionId,
					chromeTabId: createdChromeTabId,
					url: "about:blank",
					title: "",
					browserEpoch: this.browserEpoch
				});
			});
			this.mutate((registry) => {
				return setGroupChromeBinding(registry, {
					groupId: group.groupId,
					chromeGroupId,
					windowId: created.windowId
				});
			});
			this.mutate((registry) => {
				return updateRequestLedgerPhase(registry, {
					sessionId: request.sessionId,
					requestId: request.requestId,
					phase: "pending",
					chromeTabId: createdChromeTabId
				});
			});
			await this.persist();
			recordPersisted = true;
			this.assertCanContinue(context, { tabId });
			const attached = await this.deps.attachTab(chromeTabId);
			this.assertCanContinue(context, { tabId });
			if (!await this.isTabInChromeGroup({
				chromeTabId,
				chromeGroupId
			})) throw new ManagedGroupsError({
				code: "internal-error",
				message: "new tab left its managed group before the request completed",
				outcome: "unknown"
			});
			await chrome.tabs.update(chromeTabId, { url });
			const verified = await chrome.tabs.get(chromeTabId).catch(() => {
				return null;
			});
			if (!verified || verified.groupId !== chromeGroupId) throw new ManagedGroupsError({
				code: "internal-error",
				message: "new tab left its managed group before the request completed",
				outcome: "unknown"
			});
			this.mutate((registry) => {
				return setTabAttachment(registry, {
					tabId,
					targetId: attached.targetInfo.targetId,
					cdpSessionId: attached.sessionId
				});
			});
			this.mutate((registry) => {
				return setTabPageInfo(registry, {
					tabId,
					url: verified.url && verified.url !== "about:blank" ? verified.url : url,
					title: verified.title ?? ""
				});
			});
			this.mutate((registry) => {
				return updateRequestLedgerPhase(registry, {
					sessionId: request.sessionId,
					requestId: request.requestId,
					phase: "completed",
					chromeTabId: createdChromeTabId
				});
			});
			await this.persist();
			await this.publishInventory();
			const tab = findTab(this.getRegistry(), tabId);
			if (!tab) throw new ManagedGroupsError({
				code: "internal-error",
				message: "created tab vanished from the registry"
			});
			return ok(request.requestId, { tab });
		} catch (error) {
			if (recordPersisted && this.requests.isCancelled({
				sessionId: context.sessionId,
				requestId: context.requestId
			})) {
				await this.persist();
				await this.publishInventory();
				throw error;
			}
			await this.cleanupFailedCreate({
				request,
				chromeTabId,
				tabId: recordPersisted ? tabId : void 0,
				approvedChromeGroupId
			});
			throw error;
		}
	}
	/**
	* Cleans up a failed `tabs.create`. The Chrome tab is only removed while it is
	* still provably ours: same epoch, record not released, and still inside the
	* group this operation created. If the user released or moved it meanwhile we
	* stop touching Chrome and just drop control. A pending ledger entry with no
	* persisted record is dropped so a later retry can proceed cleanly.
	*/
	async cleanupFailedCreate(options) {
		const registry = this.getRegistry();
		const record = options.tabId ? findTab(registry, options.tabId) : void 0;
		const observed = options.chromeTabId === void 0 ? null : await chrome.tabs.get(options.chromeTabId).catch(() => {
			return null;
		});
		const decision = options.chromeTabId === void 0 ? "leave-user-tab" : classifyFailedCreateCleanup({
			recordState: record ? record.state : "missing",
			recordBrowserEpoch: record?.browserEpoch,
			browserEpoch: this.browserEpoch,
			approvedChromeGroupId: options.approvedChromeGroupId ?? TAB_ID_NONE,
			observedChromeGroupId: observed ? observed.groupId ?? TAB_ID_NONE : null
		});
		const recordIsCurrent = record !== void 0 && record.browserEpoch === this.browserEpoch && record.state !== "released";
		if (options.tabId && recordIsCurrent) {
			const failedTabId = options.tabId;
			this.mutate((current) => {
				return releaseTab(current, failedTabId);
			});
		}
		if (!options.tabId) this.forgetCreate(options.request);
		if (options.chromeTabId !== void 0) {
			this.deps.detachManagedTab(options.chromeTabId);
			if (decision === "remove-chrome-tab") {
				await chrome.tabs.remove(options.chromeTabId).catch((error) => {
					this.deps.logger.debug(`Failed create cleanup: tab ${options.chromeTabId} already gone:`, error);
				});
				this.deps.logger.warn(`Cleaned up failed tabs.create (chromeTabId=${options.chromeTabId})`);
			} else this.deps.logger.warn(`tabs.create failed after tab ${options.chromeTabId} was taken over by the user; leaving it open`);
		}
		await this.persist();
		await this.publishInventory();
	}
	/**
	* Retry of an interrupted (pending) create. Only a verifiably owned tab is
	* resumed by re-attaching the debugger; navigation is never replayed because we
	* cannot know whether it was already sent.
	*/
	async recoverPendingCreate(request, entry, context) {
		if (entry.operation !== "tabs.create") throw new ManagedGroupsError({
			code: "outcome-unknown",
			outcome: "unknown",
			message: "a previous groups.create was interrupted; the group is either fully written or absent, so it is not resumed automatically"
		});
		this.requests.markSideEffects({
			sessionId: context.sessionId,
			requestId: context.requestId
		});
		this.assertCanContinue(context);
		const registry = this.getRegistry();
		const tab = entry.tabId ? findTab(registry, entry.tabId) : void 0;
		const group = tab ? findGroup(registry, tab.groupId) : void 0;
		const chromeTab = tab ? await chrome.tabs.get(tab.chromeTabId).catch(() => {
			return null;
		}) : null;
		const decision = classifyPendingCreateRecovery({
			hasRecord: tab !== void 0,
			recordState: tab ? tab.state : "missing",
			recordBrowserEpoch: tab?.browserEpoch,
			browserEpoch: this.browserEpoch,
			chromeTabExists: chromeTab !== null,
			observedChromeGroupId: chromeTab ? chromeTab.groupId ?? TAB_ID_NONE : null,
			expectedChromeGroupId: group?.chromeGroupId
		});
		this.assertCanContinue(context, tab ? { tabId: tab.tabId } : {});
		if (decision === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: "the tab from the interrupted create was released and is not resumed"
		});
		if (decision !== "resume-attach" || !tab) throw new ManagedGroupsError({
			code: "outcome-unknown",
			outcome: "unknown",
			message: "the interrupted create cannot be verified against Chrome; its previous navigation is not replayed and the request outcome is unknown"
		});
		try {
			const attached = await this.deps.attachTab(tab.chromeTabId);
			this.assertCanContinue(context, { tabId: tab.tabId });
			this.mutate((current) => {
				return setTabAttachment(current, {
					tabId: tab.tabId,
					targetId: attached.targetInfo.targetId,
					cdpSessionId: attached.sessionId
				});
			});
			this.mutate((current) => {
				return setTabPageInfo(current, {
					tabId: tab.tabId,
					url: chromeTab?.url ?? tab.url,
					title: chromeTab?.title ?? tab.title
				});
			});
			this.mutate((current) => {
				return updateRequestLedgerPhase(current, {
					sessionId: entry.sessionId,
					requestId: entry.requestId,
					phase: "completed",
					chromeTabId: tab.chromeTabId
				});
			});
			const resumed = findTab(this.getRegistry(), tab.tabId);
			if (!resumed || resumed.state === "released") throw new ManagedGroupsError({
				code: "resource-released",
				message: "the tab was released while the interrupted create was being resumed"
			});
			await this.persist();
			await this.publishInventory();
			this.deps.logger.warn(`Resumed interrupted tabs.create (${entry.requestId}): debugger re-attached, navigation not replayed`);
			return ok(request.requestId, { tab: resumed });
		} catch (error) {
			if (error instanceof ManagedGroupsError) throw error;
			throw new ManagedGroupsError({
				code: "outcome-unknown",
				outcome: "unknown",
				message: `failed to resume the interrupted create: ${error instanceof Error ? error.message : String(error)}`
			});
		}
	}
	async handleTabsClose(request, operation) {
		const tab = this.requireTab({
			tabId: operation.tabId,
			sessionId: request.sessionId
		});
		const closed = await this.closeManagedTab(tab.tabId);
		return ok(request.requestId, { tab: closed });
	}
	async handleTabsRelease(request, operation) {
		const tab = this.requireTab({
			tabId: operation.tabId,
			sessionId: request.sessionId
		});
		await this.releaseManagedTab({
			tabId: tab.tabId,
			reason: "requested-by-session",
			ungroup: true
		});
		const released = findTab(this.getRegistry(), tab.tabId);
		if (!released) throw new ManagedGroupsError({
			code: "internal-error",
			message: "tab disappeared during release"
		});
		return ok(request.requestId, { tab: released });
	}
	async handleTabResolve(request, operation) {
		const tab = this.requireTab({
			tabId: operation.tabId,
			sessionId: request.sessionId
		});
		if (tab.state === "needs-rebind" || tab.browserEpoch !== this.browserEpoch) return ok(request.requestId, { tab });
		const chromeTab = await chrome.tabs.get(tab.chromeTabId).catch(() => {
			return null;
		});
		const current = findTab(this.getRegistry(), tab.tabId);
		if (!current || current.state === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: `tab ${tab.tabId} was released while it was being resolved`
		});
		if (!chromeTab) {
			await this.releaseManagedTab({
				tabId: current.tabId,
				reason: "resolved-tab-missing",
				ungroup: false
			});
			throw new ManagedGroupsError({
				code: "resource-released",
				message: `tab ${current.tabId} no longer exists in Chrome`
			});
		}
		if (current.browserEpoch !== this.browserEpoch || current.state === "needs-rebind") throw new ManagedGroupsError({
			code: "needs-rebind",
			message: `tab ${current.tabId} belongs to a previous browser run; its Chrome mapping is not reused`
		});
		const group = findGroup(this.getRegistry(), current.groupId);
		if (group?.chromeGroupId !== void 0 && chromeTab.groupId !== group.chromeGroupId) {
			await this.releaseManagedTab({
				tabId: current.tabId,
				reason: "resolved-tab-moved-out",
				ungroup: false
			});
			throw new ManagedGroupsError({
				code: "resource-released",
				message: `tab ${current.tabId} is no longer inside its managed group`
			});
		}
		this.mutate((registry) => {
			return setTabPageInfo(registry, {
				tabId: current.tabId,
				url: chromeTab.url ?? "",
				title: chromeTab.title ?? ""
			});
		});
		const resolved = findTab(this.getRegistry(), current.tabId);
		if (!resolved || resolved.state === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: `tab ${current.tabId} was released while it was being resolved`
		});
		return ok(request.requestId, { tab: resolved });
	}
	async resolveGroupWindow(group) {
		if (group.windowId !== void 0) {
			if (await chrome.windows.get(group.windowId).then(() => {
				return true;
			}, () => {
				return false;
			})) return group.windowId;
		}
		const groupTabs = activeTabsForGroup(this.getRegistry(), group.groupId);
		for (const tab of groupTabs) {
			const chromeTab = await chrome.tabs.get(tab.chromeTabId).catch(() => {
				return null;
			});
			if (chromeTab) return chromeTab.windowId;
		}
		return this.deps.getPreferredWindowId();
	}
	async ensureTabInManagedGroup(options) {
		const boundGroupId = options.group.chromeGroupId;
		if (boundGroupId !== void 0) {
			if (await this.chromeGroupExists(boundGroupId)) {
				this.internalMoves.register(options.chromeTabId, {
					expectedChromeGroupId: boundGroupId,
					...options.windowId !== void 0 ? { windowId: options.windowId } : {}
				});
				await chrome.tabs.group({
					tabIds: [options.chromeTabId],
					groupId: boundGroupId
				});
				return boundGroupId;
			}
		}
		const groupCount = this.getRegistry().groups.filter((group) => group.state !== "released").length;
		const chromeGroupId = await chrome.tabs.group({
			tabIds: [options.chromeTabId],
			createProperties: { ...options.windowId !== void 0 ? { windowId: options.windowId } : {} }
		});
		this.internalMoves.register(options.chromeTabId, {
			expectedChromeGroupId: chromeGroupId,
			...options.windowId !== void 0 ? { windowId: options.windowId } : {}
		});
		await chrome.tabGroups.update(chromeGroupId, {
			title: options.group.name,
			color: chromeGroupColor(groupCount)
		});
		return chromeGroupId;
	}
	async closeManagedTab(tabId) {
		const tab = findTab(this.getRegistry(), tabId);
		if (!tab || tab.state === "released") throw new ManagedGroupsError({
			code: "resource-released",
			message: `tab ${tabId} is already released`
		});
		this.mutate((registry) => {
			return releaseTab(registry, tabId);
		});
		if (tab.state !== "needs-rebind" && tab.browserEpoch === this.browserEpoch) {
			this.deps.detachManagedTab(tab.chromeTabId);
			await chrome.tabs.remove(tab.chromeTabId).catch((error) => {
				this.deps.logger.debug(`Tab ${tab.chromeTabId} was already gone during close:`, error);
			});
		}
		await this.clearGroupBindingIfEmpty(tab.groupId);
		await this.persist();
		await this.publishInventory();
		const released = findTab(this.getRegistry(), tabId);
		if (!released) throw new ManagedGroupsError({
			code: "internal-error",
			message: "tab disappeared during close"
		});
		return released;
	}
	async releaseManagedTab(options) {
		const tab = findTab(this.getRegistry(), options.tabId);
		if (!tab || tab.state === "released") return;
		const group = findGroup(this.getRegistry(), tab.groupId);
		if (tab.browserEpoch === this.browserEpoch && tab.state !== "needs-rebind") {
			this.deps.detachManagedTab(tab.chromeTabId);
			if (options.ungroup !== false && group?.chromeGroupId !== void 0) {
				if (await this.isTabInChromeGroup({
					chromeTabId: tab.chromeTabId,
					chromeGroupId: group.chromeGroupId
				})) {
					this.internalMoves.register(tab.chromeTabId, { expectedChromeGroupId: TAB_ID_NONE });
					await chrome.tabs.ungroup(tab.chromeTabId).catch((error) => {
						this.deps.logger.debug(`Failed to ungroup released tab ${tab.chromeTabId}:`, error);
					});
				}
			}
		} else this.deps.logger.debug(`Skipping Chrome for stale record ${tab.tabId} (${options.reason})`);
		this.mutate((registry) => {
			return releaseTab(registry, options.tabId);
		});
		this.deps.logger.debug(`Released managed tab ${tab.tabId} (${options.reason})`);
		await this.clearGroupBindingIfEmpty(tab.groupId);
		await this.persist();
		await this.publishInventory();
	}
	async clearGroupBindingIfEmpty(groupId) {
		const group = findGroup(this.getRegistry(), groupId);
		if (!group) return;
		if (group.state === "needs-rebind" || group.browserEpoch !== this.browserEpoch) return;
		if (activeTabsForGroup(this.getRegistry(), groupId).length > 0) return;
		if (group.chromeGroupId === void 0) return;
		if (await this.chromeGroupExists(group.chromeGroupId)) return;
		this.mutate((registry) => {
			return clearGroupChromeBinding(registry, { groupId });
		});
	}
	async isTabInChromeGroup(options) {
		return (await chrome.tabs.get(options.chromeTabId).catch(() => {
			return null;
		}))?.groupId === options.chromeGroupId;
	}
	async chromeGroupExists(chromeGroupId) {
		return (await chrome.tabGroups.query({})).some((group) => group.id === chromeGroupId);
	}
	async chromeTabExists(chromeTabId) {
		return await chrome.tabs.get(chromeTabId).catch(() => {
			return null;
		}) !== null;
	}
	/** A Chrome tab we own was closed by the user/Chrome while the worker was alive. */
	async handleChromeTabRemoved(chromeTabId) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			const tab = this.findManagedTabByChromeTabId(chromeTabId);
			if (!tab) return;
			this.mutate((registry) => {
				return releaseTab(registry, tab.tabId);
			});
			this.deps.logger.debug(`Managed tab removed in Chrome: ${tab.tabId}`);
			await this.clearGroupBindingIfEmpty(tab.groupId);
			await this.persist();
			await this.publishInventory();
		} catch (error) {
			this.deps.logger.error("Failed to handle managed tab removal:", error);
		}
	}
	/**
	* Chrome emptied/removed a managed tab group (last tab moved out or closed).
	* Logical groups are session-owned: only groups.close releases them, so here
	* we just drop the now-meaningless physical binding.
	*/
	async handleChromeGroupRemoved(chromeGroupId) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			const group = this.getRegistry().groups.find((candidate) => candidate.chromeGroupId === chromeGroupId);
			if (!group || group.state === "released" || group.state === "needs-rebind") return;
			if (group.browserEpoch !== this.browserEpoch) return;
			if (activeTabsForGroup(this.getRegistry(), group.groupId).length > 0) return;
			this.mutate((registry) => {
				return clearGroupChromeBinding(registry, { groupId: group.groupId });
			});
			this.deps.logger.debug(`Managed Chrome group ${chromeGroupId} disappeared, binding cleared`);
			await this.persist();
			await this.publishInventory();
		} catch (error) {
			this.deps.logger.error("Failed to handle managed group removal:", error);
		}
	}
	/**
	* The user renamed or moved a managed Chrome group. Identity is the Chrome
	* group id, never the title: the manual rename is recorded as the new logical
	* name (so later operations do not fight it) and window moves update the
	* stored window binding.
	*/
	async handleChromeGroupUpdated(options) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			const group = this.getRegistry().groups.find((candidate) => candidate.chromeGroupId === options.chromeGroupId);
			if (!group || group.state === "released" || group.state === "needs-rebind") return;
			if (group.browserEpoch !== this.browserEpoch) return;
			let changed = false;
			const nextTitle = options.title?.trim();
			if (nextTitle !== void 0 && nextTitle.length > 0 && nextTitle !== group.name) {
				this.mutate((registry) => {
					return renameGroup(registry, {
						groupId: group.groupId,
						name: nextTitle
					});
				});
				changed = true;
			}
			const nextWindowId = options.windowId;
			if (nextWindowId !== void 0 && nextWindowId !== group.windowId) {
				this.mutate((registry) => {
					return setGroupWindowId(registry, {
						groupId: group.groupId,
						windowId: nextWindowId
					});
				});
				changed = true;
			}
			if (!changed) return;
			this.deps.logger.debug(`Managed group ${options.chromeGroupId} updated in Chrome, registry synced`);
			await this.persist();
			await this.publishInventory();
		} catch (error) {
			this.deps.logger.error("Failed to handle managed group update:", error);
		}
	}
	/**
	* chrome.tabs.onUpdated with a groupId change. Only a move that matches an
	* operation we just started is treated as internal; any other move out of the
	* managed group means the user took the tab back and becomes a tombstone.
	*/
	async handleChromeTabUpdatedGroup(options) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			if (this.internalMoves.matches(options.chromeTabId, {
				chromeGroupId: options.chromeGroupId,
				...options.windowId !== void 0 ? { windowId: options.windowId } : {}
			})) return;
			const tab = this.findManagedTabByChromeTabId(options.chromeTabId);
			if (!tab) return;
			const group = findGroup(this.getRegistry(), tab.groupId);
			if (!group) return;
			if (group.origin === "existing") return;
			if (group.chromeGroupId !== void 0 && options.chromeGroupId === group.chromeGroupId) return;
			await this.releaseManagedTab({
				tabId: tab.tabId,
				reason: "user-moved-tab-out",
				ungroup: false
			});
		} catch (error) {
			this.deps.logger.error("Failed to handle managed tab group change:", error);
		}
	}
	/**
	* Merge a managed tab's URL/title into the authoritative registry (revision
	* bump) and coalesce one inventory publish, so `tabs.list` stops serving stale
	* metadata. No per-title disk write; released tabs and other epochs never
	* revive because the active lookup skips them.
	*/
	noteChromeTabPageInfo(chromeTabId, url, title) {
		if (!this.registry) return;
		const tab = this.findManagedTabByChromeTabId(chromeTabId);
		if (!tab) return;
		const before = this.getRegistry();
		if (this.mutate((registry) => {
			return setTabPageInfo(registry, {
				tabId: tab.tabId,
				url,
				title
			});
		}) === before) return;
		this.pageInfoPublishGeneration = this.generation;
		this.pageInfoPublisher.schedule();
	}
	/** Drop the publish when the connection generation changed: restore publishes freshly observed state. */
	flushPageInfoPublish() {
		if (this.pageInfoPublishGeneration !== this.generation) {
			this.deps.logger.debug("Dropping coalesced page-info publish: connection generation changed");
			return;
		}
		this.publishInventory().catch((error) => {
			this.deps.logger.error("Failed to publish coalesced tab page info:", error);
		});
	}
	/**
	* Debugger detach. The Chrome infobar cancel is extension-wide: it stops all
	* automation, so every managed tab becomes a released record (no auto
	* re-attach on reconnect) while logical groups and the Chrome tab layout are
	* left intact. Other detach reasons keep ownership and re-attach later.
	*/
	async handleDebuggerDetached(chromeTabId, reason, options = {}) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			if (reason === "canceled_by_user") {
				if (options.userCanceledAll) {
					await this.releaseAllForUserCancel();
					return;
				}
				const tab = this.findManagedTabByChromeTabId(chromeTabId);
				if (!tab) return;
				await this.releaseManagedTab({
					tabId: tab.tabId,
					reason: "debugger-canceled-by-user",
					ungroup: true
				});
				return;
			}
			const tab = this.findManagedTabByChromeTabId(chromeTabId);
			if (!tab) return;
			this.mutate((registry) => {
				return clearTabAttachment(registry, tab.tabId);
			});
			await this.persist();
			await this.publishInventory();
		} catch (error) {
			this.deps.logger.error("Failed to handle debugger detach for managed tab:", error);
		}
	}
	async releaseAllForUserCancel() {
		const tabs = this.getRegistry().tabs.filter((tab) => {
			return tab.browserEpoch === this.browserEpoch && tab.state !== "released" && tab.state !== "needs-rebind";
		});
		for (const tab of tabs) this.deps.detachManagedTab(tab.chromeTabId);
		for (const tab of tabs) this.mutate((registry) => {
			return releaseTab(registry, tab.tabId);
		});
		this.deps.logger.warn(`User canceled automation in Chrome: released ${tabs.length} managed tab(s), groups kept`);
		await this.persist();
		await this.publishInventory();
	}
	/** Re-attaches a managed tab without changing ownership (used by the icon click). */
	async restoreChromeTab(chromeTabId) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			const tab = this.findManagedTabByChromeTabId(chromeTabId);
			if (!tab || tab.state === "released" || tab.state === "needs-rebind") return;
			const attached = await this.deps.attachTab(chromeTabId);
			this.mutate((registry) => {
				return setTabAttachment(registry, {
					tabId: tab.tabId,
					targetId: attached.targetInfo.targetId,
					cdpSessionId: attached.sessionId
				});
			});
			await this.persist();
			await this.publishInventory();
		} catch (error) {
			this.deps.logger.warn(`Failed to restore managed tab ${chromeTabId}:`, error);
		}
	}
	/**
	* A new tab/window was opened from a managed tab (target=_blank, window.open,
	* OAuth popup). It inherits the source tab's group; unrelated user popups are
	* ignored because only a managed source tab triggers adoption.
	*
	* Order is deliberate: pre-register the tab so the legacy sync cannot claim it,
	* move it into the target group window, group it, persist the record, and only
	* then attach. Every await re-checks that the source tab is still owned; on
	* failure the tab is left open (never a controlled, unregistered tab).
	*/
	async adoptInheritedTab(options) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			if (this.adoptingChromeTabIds.has(options.chromeTabId)) return;
			const initialSource = this.findManagedTabByChromeTabId(options.sourceChromeTabId);
			if (!initialSource || initialSource.state !== "ready") return;
			const initialGroup = findGroup(this.getRegistry(), initialSource.groupId);
			if (!initialGroup || initialGroup.state !== "ready") return;
			if (findActiveTabByChromeTabId(this.getRegistry(), {
				chromeTabId: options.chromeTabId,
				browserEpoch: this.browserEpoch
			})) return;
			if (isChromeTabTombstoned(this.getRegistry(), options.chromeTabId, { browserEpoch: this.browserEpoch })) return;
			this.adoptingChromeTabIds.add(options.chromeTabId);
			this.pendingAdoptions.add(options.chromeTabId);
			try {
				await this.groupQueue.run(initialGroup.groupId, async () => {
					const sourceTab = this.findManagedTabByChromeTabId(options.sourceChromeTabId);
					if (!sourceTab || sourceTab.state !== "ready") return;
					const group = findGroup(this.getRegistry(), sourceTab.groupId);
					if (!group || group.state !== "ready") return;
					const chromeTab = await this.waitForChromeTab(options.chromeTabId);
					if (!chromeTab) return;
					if (this.deps.isRestrictedUrl(chromeTab.url)) return;
					if (isChromeTabTombstoned(this.getRegistry(), options.chromeTabId, { browserEpoch: this.browserEpoch })) return;
					const inPlace = group.origin === "existing";
					let finalWindowId = chromeTab.windowId;
					if (!inPlace) {
						const targetWindowId = await this.resolveAdoptionWindow(group, sourceTab);
						if (targetWindowId !== void 0 && chromeTab.windowId !== targetWindowId) {
							this.internalMoves.register(options.chromeTabId, {
								expectedChromeGroupId: TAB_ID_NONE,
								windowId: targetWindowId
							});
							await chrome.tabs.move(options.chromeTabId, {
								windowId: targetWindowId,
								index: -1
							}).catch((error) => {
								this.deps.logger.warn(`Failed to move inherited tab ${options.chromeTabId} to the group window:`, error);
							});
							const afterMove = await chrome.tabs.get(options.chromeTabId).catch(() => {
								return null;
							});
							if (afterMove?.windowId !== void 0) finalWindowId = afterMove.windowId;
							else if (targetWindowId !== void 0) finalWindowId = targetWindowId;
						}
					}
					const sourceStillOwned = this.findManagedTabByChromeTabId(options.sourceChromeTabId);
					if (!sourceStillOwned || sourceStillOwned.state !== "ready") return;
					const chromeGroupId = inPlace ? void 0 : await this.ensureTabInManagedGroup({
						chromeTabId: options.chromeTabId,
						group,
						windowId: finalWindowId
					});
					const tabId = createOpaqueId("ptab");
					this.mutate((registry) => {
						return addTab(registry, {
							tabId,
							groupId: group.groupId,
							sessionId: sourceTab.sessionId,
							chromeTabId: options.chromeTabId,
							url: chromeTab.url ?? "",
							title: chromeTab.title ?? "",
							browserEpoch: this.browserEpoch,
							origin: inPlace ? "existing" : "task",
							sourceTabId: sourceTab.tabId
						});
					});
					if (chromeGroupId !== void 0) this.mutate((registry) => {
						return setGroupChromeBindingMissing(registry, {
							groupId: group.groupId,
							chromeGroupId,
							windowId: finalWindowId
						});
					});
					await this.persist();
					const sourceAfterPersist = this.findManagedTabByChromeTabId(options.sourceChromeTabId);
					if (!sourceAfterPersist || sourceAfterPersist.state !== "ready") {
						await this.dropAdoptedTab({
							tabId,
							chromeTabId: options.chromeTabId,
							chromeGroupId
						});
						return;
					}
					try {
						const attached = await this.deps.attachTab(options.chromeTabId);
						this.mutate((registry) => {
							return setTabAttachment(registry, {
								tabId,
								targetId: attached.targetInfo.targetId,
								cdpSessionId: attached.sessionId
							});
						});
						this.deps.logger.debug(`Adopted inherited tab ${options.chromeTabId} into managed group ${group.groupId} (source=${options.sourceChromeTabId})`);
						await this.persist();
						await this.publishInventory();
					} catch (error) {
						await this.dropAdoptedTab({
							tabId,
							chromeTabId: options.chromeTabId,
							chromeGroupId
						});
						throw error;
					}
				});
			} finally {
				this.pendingAdoptions.delete(options.chromeTabId);
				this.adoptingChromeTabIds.delete(options.chromeTabId);
			}
		} catch (error) {
			this.deps.logger.warn(`Failed to adopt inherited tab ${options.chromeTabId}:`, error);
		}
	}
	async dropAdoptedTab(options) {
		const stillOurs = this.findManagedTabByChromeTabId(options.chromeTabId);
		if (stillOurs && stillOurs.tabId === options.tabId) {
			const releasedTabId = options.tabId;
			this.mutate((registry) => {
				return releaseTab(registry, releasedTabId);
			});
		}
		if (options.chromeGroupId !== void 0) {
			const chromeTab = await chrome.tabs.get(options.chromeTabId).catch(() => {
				return null;
			});
			if (chromeTab && chromeTab.groupId === options.chromeGroupId) {
				this.internalMoves.register(options.chromeTabId, { expectedChromeGroupId: TAB_ID_NONE });
				await chrome.tabs.ungroup(options.chromeTabId).catch((error) => {
					this.deps.logger.debug(`Failed to ungroup dropped adopted tab ${options.chromeTabId}:`, error);
				});
			}
		}
		await this.persist();
		await this.publishInventory();
	}
	async resolveAdoptionWindow(group, sourceTab) {
		if (group.windowId !== void 0) {
			if (await chrome.windows.get(group.windowId).then(() => {
				return true;
			}, () => {
				return false;
			})) return group.windowId;
		}
		return (await chrome.tabs.get(sourceTab.chromeTabId).catch(() => {
			return null;
		}))?.windowId;
	}
	async waitForChromeTab(chromeTabId) {
		for (let attempt = 0; attempt < 5; attempt++) {
			const tab = await chrome.tabs.get(chromeTabId).catch(() => {
				return null;
			});
			if (tab) return tab;
			await sleep$1(30);
		}
		return null;
	}
	/** Explicit user/API release through legacy paths (icon click, disconnect all). */
	async releaseChromeTab(chromeTabId, reason) {
		await this.initialize();
		if (!this.isAvailable()) return;
		const tab = this.findManagedTabByChromeTabId(chromeTabId);
		if (!tab) return;
		await this.releaseManagedTab({
			tabId: tab.tabId,
			reason,
			ungroup: true
		});
	}
	/**
	* Releases every managed tab without touching the Chrome side beyond detaching
	* (explicit disconnect-everything, not a transport drop). Group layout is kept.
	*/
	async releaseAllChromeTabs(reason) {
		try {
			await this.initialize();
			if (!this.isAvailable()) return;
			const tabs = this.getRegistry().tabs.filter((tab) => {
				return tab.browserEpoch === this.browserEpoch && tab.state !== "released" && tab.state !== "needs-rebind" && !this.pendingAdoptions.has(tab.chromeTabId);
			});
			for (const tab of tabs) await this.releaseManagedTab({
				tabId: tab.tabId,
				reason,
				ungroup: false
			});
		} catch (error) {
			this.deps.logger.error("Failed to release all managed tabs:", error);
		}
	}
};
function setGroupChromeBindingMissing(registry, options) {
	if (findGroup(registry, options.groupId)?.chromeGroupId !== void 0) return registry;
	return setGroupChromeBinding(registry, options);
}
//#endregion
//#region src/extension-url.ts
var EXTENSION_URL_PREFIX = "chrome-extension://";
var RESTRICTED_URL_PREFIXES = [
	"chrome://",
	"devtools://",
	"edge://",
	"https://chrome.google.com/",
	"https://chromewebstore.google.com/"
];
function isOwnExtensionUrl({ url, ownExtensionId }) {
	if (!url || !ownExtensionId || !url.startsWith(EXTENSION_URL_PREFIX)) return false;
	const remainder = url.slice(19);
	return remainder === ownExtensionId || remainder.startsWith(`${ownExtensionId}/`);
}
function isRestrictedExtensionTargetUrl({ url, ownExtensionId }) {
	if (!url) return false;
	if (url.startsWith(EXTENSION_URL_PREFIX)) return !isOwnExtensionUrl({
		url,
		ownExtensionId
	});
	return RESTRICTED_URL_PREFIXES.some((prefix) => {
		return url.startsWith(prefix);
	});
}
//#endregion
//#region src/runtime-auth.ts
var RUNTIME_TOKEN_STORAGE_KEY = "piBrowserToken";
function buildRuntimeAuthHeaders(token) {
	if (!token) return {};
	return { Authorization: `Bearer ${token}` };
}
function normalizeRuntimeToken(value) {
	if (typeof value !== "string") return void 0;
	const trimmed = value.trim();
	return trimmed ? trimmed : void 0;
}
//#endregion
//#region ../playwriter/src/ghost-browser.ts
/**
* Handles ghost-browser commands in the extension.
* Calls the appropriate chrome.* API and returns the result.
*
* @param params - Command parameters (namespace, method, args)
* @param chromeApi - The chrome object (passed to avoid global dependency)
* @returns Result object with success/error status
*/
async function handleGhostBrowserCommand(params, chromeApi) {
	const { namespace, method, args } = params;
	try {
		const api = chromeApi[namespace];
		if (!api) return {
			success: false,
			error: `chrome.${namespace} not available (not running in Ghost Browser?)`
		};
		const fn = api[method];
		if (typeof fn !== "function") {
			if (method in api) return {
				success: true,
				result: api[method]
			};
			return {
				success: false,
				error: `chrome.${namespace}.${method} is not a function or property`
			};
		}
		return {
			success: true,
			result: await new Promise((resolve, reject) => {
				fn.call(api, ...args, (result) => {
					if (chromeApi.runtime.lastError) reject(new Error(chromeApi.runtime.lastError.message));
					else resolve(result);
				});
			})
		};
	} catch (error) {
		return {
			success: false,
			error: error.message
		};
	}
}
//#endregion
//#region ../playwriter/dist/ghost-cursor-client.js?raw
var ghost_cursor_client_default = "(() => {\n  var __defProp = Object.defineProperty;\n  var __getOwnPropNames = Object.getOwnPropertyNames;\n  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;\n  var __hasOwnProp = Object.prototype.hasOwnProperty;\n  function __accessProp(key) {\n    return this[key];\n  }\n  var __toCommonJS = (from) => {\n    var entry = (__moduleCache ??= new WeakMap).get(from), desc;\n    if (entry)\n      return entry;\n    entry = __defProp({}, \"__esModule\", { value: true });\n    if (from && typeof from === \"object\" || typeof from === \"function\") {\n      for (var key of __getOwnPropNames(from))\n        if (!__hasOwnProp.call(entry, key))\n          __defProp(entry, key, {\n            get: __accessProp.bind(from, key),\n            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable\n          });\n    }\n    __moduleCache.set(from, entry);\n    return entry;\n  };\n  var __moduleCache;\n\n  // src/ghost-cursor-client.ts\n  var exports_ghost_cursor_client = {};\n\n  // src/assets/cursors/screen-studio/pointer-macos-tahoe-svg.ts\n  var SCREENSTUDIO_POINTER_MACOS_TAHOE_SVG = `<svg width=\"618\" height=\"958\" viewBox=\"0 0 618 958\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\">\n<g filter=\"url(#filter0_d_384_27)\">\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M127.062 37.0331L540.696 451.555C592.653 503.66 555.794 592.574 482.226 592.574L421.831 592.569L481.821 735.054C492.331 760.021 492.479 787.652 482.265 812.767C472.002 837.932 452.561 857.57 427.496 868.08C414.864 873.359 401.64 876.024 388.121 876.024C347.117 876.024 310.358 851.6 294.47 813.804L231.42 663.918L190.368 700.337C137.029 747.508 53 709.663 53 638.413V67.6744C53 28.9903 99.7268 9.64828 127.062 37.0331Z\" fill=\"white\"/>\n<path fill-rule=\"evenodd\" clip-rule=\"evenodd\" d=\"M102.316 99.652C102.316 93.1882 110.162 89.9316 114.701 94.5204L504.897 485.555C526.164 506.871 511.065 543.236 480.967 543.236L347.546 543.161L436.342 754.143C447.542 780.788 435.009 811.429 408.414 822.581C381.72 833.781 351.128 821.298 339.977 794.702L250.293 581.352L158.517 662.644C137.991 680.801 106.319 668.145 102.664 642.323L102.316 637.331V99.652Z\" fill=\"black\"/>\n</g>\n<defs>\n<filter id=\"filter0_d_384_27\" x=\"0.34\" y=\"0.799219\" width=\"617.32\" height=\"957.144\" filterUnits=\"userSpaceOnUse\" color-interpolation-filters=\"sRGB\">\n<feFlood flood-opacity=\"0\" result=\"BackgroundImageFix\"/>\n<feColorMatrix in=\"SourceAlpha\" type=\"matrix\" values=\"0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0\" result=\"hardAlpha\"/>\n<feOffset dy=\"29.26\"/>\n<feGaussianBlur stdDeviation=\"26.33\"/>\n<feComposite in2=\"hardAlpha\" operator=\"out\"/>\n<feColorMatrix type=\"matrix\" values=\"0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.65 0\"/>\n<feBlend mode=\"normal\" in2=\"BackgroundImageFix\" result=\"effect1_dropShadow_384_27\"/>\n<feBlend mode=\"normal\" in=\"SourceGraphic\" in2=\"effect1_dropShadow_384_27\" result=\"shape\"/>\n</filter>\n</defs>\n</svg>`;\n\n  // src/ghost-cursor-client.ts\n  var isTopFrame = (() => {\n    try {\n      return window === window.top;\n    } catch {\n      return false;\n    }\n  })();\n  var CURSOR_ID = \"__playwriter_ghost_cursor__\";\n  var SCREENSTUDIO_POINTER_ASPECT_RATIO = 618 / 958;\n  var SCREENSTUDIO_HOTSPOT_X_RATIO = 0.14;\n  var SCREENSTUDIO_HOTSPOT_Y_RATIO = 0.06;\n  var MINIMAL_TRIANGLE_HOTSPOT_X_RATIO = 0.07;\n  var MINIMAL_TRIANGLE_HOTSPOT_Y_RATIO = 0.06;\n  var MOVE_EASING = \"cubic-bezier(0.65, 0, 0.35, 1)\";\n  var PRESS_EASING = \"cubic-bezier(0.23, 1, 0.32, 1)\";\n  var PRESS_DURATION_MS = 140;\n  var IDLE_HIDE_DELAY_MS = 5000;\n  var IDLE_FADE_OUT_MS = 600;\n  var DEFAULT_OPTIONS = {\n    style: \"minimal\",\n    color: \"#111827\",\n    size: 22,\n    zIndex: 2147483647,\n    easing: MOVE_EASING,\n    minDurationMs: 220,\n    maxDurationMs: 1500,\n    speedPxPerMs: 1.2\n  };\n  var runtime = {\n    outerElement: null,\n    innerElement: null,\n    options: DEFAULT_OPTIONS,\n    x: 0,\n    y: 0,\n    scale: 1,\n    hasPosition: false,\n    enabled: false,\n    idleHidden: false\n  };\n  var idleHideTimer = null;\n  function clamp(options) {\n    const { value, min, max } = options;\n    return Math.min(max, Math.max(min, value));\n  }\n  function mergeOptions(options) {\n    if (!options) {\n      return DEFAULT_OPTIONS;\n    }\n    return {\n      style: options.style ?? DEFAULT_OPTIONS.style,\n      color: options.color ?? DEFAULT_OPTIONS.color,\n      size: options.size ?? DEFAULT_OPTIONS.size,\n      zIndex: options.zIndex ?? DEFAULT_OPTIONS.zIndex,\n      easing: options.easing ?? DEFAULT_OPTIONS.easing,\n      minDurationMs: options.minDurationMs ?? DEFAULT_OPTIONS.minDurationMs,\n      maxDurationMs: options.maxDurationMs ?? DEFAULT_OPTIONS.maxDurationMs,\n      speedPxPerMs: options.speedPxPerMs ?? DEFAULT_OPTIONS.speedPxPerMs\n    };\n  }\n  function getCursorDimensions() {\n    if (runtime.options.style === \"screenstudio\") {\n      const height = runtime.options.size;\n      const width = Math.max(10, Math.round(height * SCREENSTUDIO_POINTER_ASPECT_RATIO));\n      return { width, height };\n    }\n    if (runtime.options.style === \"minimal\") {\n      const size = Math.max(12, runtime.options.size);\n      return { width: size, height: size };\n    }\n    return { width: runtime.options.size, height: runtime.options.size };\n  }\n  function getHotspotOffsetPx() {\n    const dimensions = getCursorDimensions();\n    if (runtime.options.style === \"screenstudio\") {\n      return {\n        x: Math.round(dimensions.width * SCREENSTUDIO_HOTSPOT_X_RATIO),\n        y: Math.round(dimensions.height * SCREENSTUDIO_HOTSPOT_Y_RATIO)\n      };\n    }\n    if (runtime.options.style === \"minimal\") {\n      return {\n        x: Math.round(dimensions.width * MINIMAL_TRIANGLE_HOTSPOT_X_RATIO),\n        y: Math.round(dimensions.height * MINIMAL_TRIANGLE_HOTSPOT_Y_RATIO)\n      };\n    }\n    return {\n      x: Math.round(dimensions.width / 2),\n      y: Math.round(dimensions.height / 2)\n    };\n  }\n  function getBaseOpacity() {\n    if (runtime.options.style === \"screenstudio\") {\n      return \"0.95\";\n    }\n    if (runtime.options.style === \"minimal\") {\n      return \"1\";\n    }\n    return \"0.72\";\n  }\n  function applyTranslate() {\n    if (!runtime.outerElement) {\n      return;\n    }\n    const hotspot = getHotspotOffsetPx();\n    runtime.outerElement.style.transform = `translate3d(${runtime.x - hotspot.x}px, ${runtime.y - hotspot.y}px, 0)`;\n  }\n  function applyScale() {\n    if (!runtime.innerElement) {\n      return;\n    }\n    runtime.innerElement.style.transform = `scale(${runtime.scale})`;\n  }\n  function computeDurationMs(options) {\n    if (!runtime.hasPosition) {\n      return 0;\n    }\n    const dx = options.targetX - runtime.x;\n    const dy = options.targetY - runtime.y;\n    const distance = Math.hypot(dx, dy);\n    const rawDurationMs = distance / runtime.options.speedPxPerMs;\n    return clamp({\n      value: rawDurationMs,\n      min: runtime.options.minDurationMs,\n      max: runtime.options.maxDurationMs\n    });\n  }\n  function createCursorElement() {\n    const outer = document.createElement(\"div\");\n    outer.id = CURSOR_ID;\n    outer.setAttribute(\"aria-hidden\", \"true\");\n    outer.style.position = \"fixed\";\n    outer.style.left = \"0\";\n    outer.style.top = \"0\";\n    outer.style.pointerEvents = \"none\";\n    outer.style.zIndex = `${runtime.options.zIndex}`;\n    outer.style.transitionProperty = \"transform\";\n    outer.style.transitionTimingFunction = runtime.options.easing;\n    outer.style.transitionDuration = \"0ms\";\n    outer.style.willChange = \"transform\";\n    const inner = document.createElement(\"div\");\n    inner.style.transitionProperty = \"transform, opacity\";\n    inner.style.transitionTimingFunction = PRESS_EASING;\n    inner.style.transitionDuration = `${PRESS_DURATION_MS}ms`;\n    inner.style.opacity = getBaseOpacity();\n    outer.appendChild(inner);\n    runtime.outerElement = outer;\n    runtime.innerElement = inner;\n    applyRuntimeVisualOptions();\n    return outer;\n  }\n  function ensureCursorElement() {\n    const existing = document.getElementById(CURSOR_ID);\n    if (existing) {\n      runtime.outerElement = existing;\n      runtime.innerElement = existing.firstElementChild || null;\n      return existing;\n    }\n    const outer = createCursorElement();\n    const root = document.documentElement || document.body;\n    root.appendChild(outer);\n    return outer;\n  }\n  function applyRuntimeVisualOptions() {\n    if (!runtime.innerElement) {\n      return;\n    }\n    const dimensions = getCursorDimensions();\n    runtime.innerElement.style.width = `${dimensions.width}px`;\n    runtime.innerElement.style.height = `${dimensions.height}px`;\n    if (runtime.outerElement) {\n      runtime.outerElement.style.zIndex = `${runtime.options.zIndex}`;\n      runtime.outerElement.style.transitionTimingFunction = runtime.options.easing;\n    }\n    const hotspot = getHotspotOffsetPx();\n    runtime.innerElement.style.transformOrigin = `${hotspot.x}px ${hotspot.y}px`;\n    runtime.innerElement.replaceChildren();\n    runtime.innerElement.style.backgroundImage = \"none\";\n    if (runtime.options.style === \"screenstudio\") {\n      runtime.innerElement.style.borderRadius = \"0\";\n      runtime.innerElement.style.border = \"none\";\n      runtime.innerElement.style.backgroundColor = \"transparent\";\n      runtime.innerElement.style.backdropFilter = \"none\";\n      runtime.innerElement.style.filter = \"none\";\n      runtime.innerElement.style.boxShadow = \"none\";\n      runtime.innerElement.style.opacity = getBaseOpacity();\n      setInnerSvg(runtime.innerElement, SCREENSTUDIO_POINTER_MACOS_TAHOE_SVG);\n      return;\n    }\n    if (runtime.options.style === \"minimal\") {\n      const triangleSvg = `<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"32\" height=\"32\" viewBox=\"-1 -1 26 26\"><path fill=\"white\" stroke=\"${runtime.options.color}\" stroke-width=\"1.5\" stroke-linejoin=\"round\" d=\"m23.284 19.124l-6.866-6.895a.4.4 0 0 1-.118-.296a.43.43 0 0 1 .163-.282l4.439-3.077a1.48 1.48 0 0 0 .621-1.48a1.48 1.48 0 0 0-1.036-1.198L1.623.302a1.14 1.14 0 0 0-1.11.282A1.13 1.13 0 0 0 .29 1.649L5.928 20.44a1.48 1.48 0 0 0 1.183 1.035a1.48 1.48 0 0 0 1.48-.621l3.078-4.44a.37.37 0 0 1 .31-.118a.43.43 0 0 1 .296.104l6.91 6.91a1.48 1.48 0 0 0 2.087 0l2.086-2.086a1.48 1.48 0 0 0-.074-2.101\"/></svg>`;\n      runtime.innerElement.style.borderRadius = \"0\";\n      runtime.innerElement.style.border = \"none\";\n      runtime.innerElement.style.backgroundColor = \"transparent\";\n      runtime.innerElement.style.backdropFilter = \"none\";\n      runtime.innerElement.style.boxShadow = \"none\";\n      runtime.innerElement.style.filter = \"drop-shadow(0 1px 2px rgba(0, 0, 0, 0.4))\";\n      runtime.innerElement.style.opacity = getBaseOpacity();\n      setInnerSvg(runtime.innerElement, triangleSvg);\n      return;\n    }\n    runtime.innerElement.style.borderRadius = \"999px\";\n    runtime.innerElement.style.border = \"none\";\n    runtime.innerElement.style.backgroundColor = runtime.options.color;\n    runtime.innerElement.style.backdropFilter = \"none\";\n    runtime.innerElement.style.filter = \"none\";\n    runtime.innerElement.style.boxShadow = \"0 2px 10px rgba(0, 0, 0, 0.18), inset 0 0 0 2px rgba(255, 255, 255, 0.55)\";\n    runtime.innerElement.style.opacity = getBaseOpacity();\n  }\n  function setInnerSvg(host, markup) {\n    const parsed = new DOMParser().parseFromString(markup, \"image/svg+xml\");\n    const svg = parsed.documentElement;\n    if (svg.namespaceURI !== \"http://www.w3.org/2000/svg\" || svg.localName !== \"svg\") {\n      return;\n    }\n    const imported = host.ownerDocument.importNode(svg, true);\n    imported.setAttribute(\"width\", \"100%\");\n    imported.setAttribute(\"height\", \"100%\");\n    imported.style.display = \"block\";\n    host.appendChild(imported);\n  }\n  function clearIdleHideTimer() {\n    if (idleHideTimer !== null) {\n      clearTimeout(idleHideTimer);\n      idleHideTimer = null;\n    }\n  }\n  function scheduleIdleHide() {\n    clearIdleHideTimer();\n    idleHideTimer = setTimeout(() => {\n      idleHideTimer = null;\n      if (!runtime.enabled || !runtime.innerElement) {\n        return;\n      }\n      runtime.idleHidden = true;\n      runtime.innerElement.style.transitionDuration = `${IDLE_FADE_OUT_MS}ms`;\n      runtime.innerElement.style.transitionTimingFunction = PRESS_EASING;\n      runtime.innerElement.style.opacity = \"0\";\n    }, IDLE_HIDE_DELAY_MS);\n  }\n  function wakeFromIdle(options) {\n    runtime.x = options.x;\n    runtime.y = options.y;\n    runtime.hasPosition = true;\n    if (runtime.innerElement) {\n      runtime.innerElement.style.transitionDuration = `${PRESS_DURATION_MS}ms`;\n      runtime.innerElement.style.transitionTimingFunction = PRESS_EASING;\n      runtime.innerElement.style.opacity = getBaseOpacity();\n    }\n  }\n  function moveCursor(options) {\n    if (!runtime.enabled) {\n      return;\n    }\n    ensureCursorElement();\n    const durationMs = computeDurationMs({ targetX: options.x, targetY: options.y });\n    if (runtime.outerElement) {\n      runtime.outerElement.style.transitionDuration = `${Math.round(durationMs)}ms`;\n      runtime.outerElement.style.transitionTimingFunction = runtime.options.easing;\n    }\n    runtime.x = options.x;\n    runtime.y = options.y;\n    runtime.hasPosition = true;\n    applyTranslate();\n  }\n  function setPressed(options) {\n    if (!runtime.enabled || !runtime.innerElement) {\n      return;\n    }\n    runtime.scale = options.pressed ? runtime.options.style === \"dot\" ? 0.92 : 0.95 : 1;\n    runtime.innerElement.style.transitionDuration = `${PRESS_DURATION_MS}ms`;\n    runtime.innerElement.style.transitionTimingFunction = PRESS_EASING;\n    runtime.innerElement.style.opacity = options.pressed ? \"1\" : getBaseOpacity();\n    applyScale();\n  }\n  function enable(options) {\n    runtime.options = mergeOptions(options);\n    runtime.enabled = true;\n    ensureCursorElement();\n    applyRuntimeVisualOptions();\n    if (!runtime.hasPosition) {\n      runtime.x = Math.round(window.innerWidth / 2);\n      runtime.y = Math.round(window.innerHeight / 2);\n      runtime.scale = 1;\n      runtime.hasPosition = true;\n    }\n    runtime.idleHidden = false;\n    if (runtime.innerElement) {\n      runtime.innerElement.style.opacity = getBaseOpacity();\n    }\n    applyTranslate();\n    applyScale();\n    scheduleIdleHide();\n  }\n  function disable() {\n    runtime.enabled = false;\n    runtime.scale = 1;\n    runtime.hasPosition = false;\n    runtime.idleHidden = false;\n    clearIdleHideTimer();\n    if (runtime.outerElement) {\n      runtime.outerElement.remove();\n      runtime.outerElement = null;\n      runtime.innerElement = null;\n    }\n  }\n  function applyMouseAction(action) {\n    if (!runtime.enabled) {\n      return;\n    }\n    if (runtime.idleHidden) {\n      runtime.idleHidden = false;\n      wakeFromIdle({ x: action.x, y: action.y });\n    }\n    if (action.type === \"move\" || action.type === \"wheel\") {\n      moveCursor({ x: action.x, y: action.y });\n    } else if (action.type === \"down\") {\n      moveCursor({ x: action.x, y: action.y });\n      setPressed({ pressed: true });\n    } else if (action.type === \"up\") {\n      moveCursor({ x: action.x, y: action.y });\n      setPressed({ pressed: false });\n    }\n    scheduleIdleHide();\n  }\n  var api = {\n    enable,\n    disable,\n    applyMouseAction,\n    isEnabled: () => {\n      return runtime.enabled;\n    }\n  };\n  if (isTopFrame) {\n    globalThis.__playwriterGhostCursor = api;\n    try {\n      if (document.readyState === \"loading\") {\n        document.addEventListener(\"DOMContentLoaded\", () => {\n          try {\n            api.enable();\n          } catch {}\n        }, { once: true });\n      } else {\n        api.enable();\n      }\n    } catch {}\n  }\n})();\n";
//#endregion
//#region ../playwriter/dist/bippy.js?raw
var bippy_default = "(() => {\n  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/rdt-hook-BZMdLD7S.js\n  var e = `0.5.27`;\n  var t = `bippy-${e}`;\n  var n = Object.defineProperty;\n  var r = Object.prototype.hasOwnProperty;\n  var i = () => {};\n  var a = (e) => {\n    try {\n      let t = Function.prototype.toString.call(e);\n      t.indexOf(`^_^`) > -1 && setTimeout(() => {\n        throw Error(`React is running in production mode, but dead code elimination has not been applied. Read how to correctly configure React for production: https://reactjs.org/link/perf-use-production-build`);\n      });\n    } catch {}\n  };\n  var o = (e = h()) => (`getFiberRoots` in e);\n  var s = false;\n  var c;\n  var l = (e = h()) => s ? true : (typeof e.inject == `function` && (c = e.inject.toString()), !!c?.includes(`(injected)`));\n  var u = new Set;\n  var d = new Set;\n  var f = (e) => {\n    let r = new Map, o = 0, s = { _instrumentationIsActive: false, _instrumentationSource: t, checkDCE: a, hasUnsupportedRendererAttached: false, inject(e) {\n      let t = ++o;\n      return r.set(t, e), d.add(e), s._instrumentationIsActive || (s._instrumentationIsActive = true, u.forEach((e) => e())), t;\n    }, on: i, onCommitFiberRoot: i, onCommitFiberUnmount: i, onPostCommitFiberRoot: i, renderers: r, supportsFiber: true, supportsFlight: true };\n    try {\n      n(globalThis, `__REACT_DEVTOOLS_GLOBAL_HOOK__`, { configurable: true, enumerable: true, get() {\n        return s;\n      }, set(t) {\n        if (t && typeof t == `object`) {\n          let n = s.renderers;\n          s = t, n.size > 0 && (n.forEach((e, n) => {\n            d.add(e), t.renderers.set(n, e);\n          }), p(e));\n        }\n      } });\n      let t = window.hasOwnProperty, r = false;\n      n(window, `hasOwnProperty`, { configurable: true, value: function(...e) {\n        try {\n          if (!r && e[0] === `__REACT_DEVTOOLS_GLOBAL_HOOK__`)\n            return globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = undefined, r = true, -0;\n        } catch {}\n        return t.apply(this, e);\n      }, writable: true });\n    } catch {\n      p(e);\n    }\n    return s;\n  };\n  var p = (e) => {\n    e && u.add(e);\n    try {\n      let n = globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;\n      if (!n)\n        return;\n      if (!n._instrumentationSource) {\n        n.checkDCE = a, n.supportsFiber = true, n.supportsFlight = true, n.hasUnsupportedRendererAttached = false, n._instrumentationSource = t, n._instrumentationIsActive = false;\n        let e = o(n);\n        if (e || (n.on = i), n.renderers.size) {\n          n._instrumentationIsActive = true, u.forEach((e) => e());\n          return;\n        }\n        let r = n.inject, c = l(n);\n        if (c && !e) {\n          s = true;\n          let e = n.inject({ scheduleRefresh() {} });\n          e && (n._instrumentationIsActive = true);\n        }\n        n.inject = (e) => {\n          let t = r(e);\n          return d.add(e), c && n.renderers.set(t, e), n._instrumentationIsActive = true, u.forEach((e) => e()), t;\n        };\n      }\n      (n.renderers.size || n._instrumentationIsActive || l()) && e?.();\n    } catch {}\n  };\n  var m = () => r.call(globalThis, `__REACT_DEVTOOLS_GLOBAL_HOOK__`);\n  var h = (e) => m() ? (p(e), globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__) : f(e);\n  var g = () => !!(typeof window < `u` && (window.document?.createElement || window.navigator?.product === `ReactNative`));\n  var _ = () => {\n    try {\n      g() && h();\n    } catch {}\n  };\n\n  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/install-hook-only-BOBPiBkc.js\n  _();\n\n  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/core-coQbWNwP.js\n  var a2 = 0;\n  var o2 = 1;\n  var c2 = 5;\n  var f2 = 11;\n  var p2 = 13;\n  var m2 = 14;\n  var h2 = 15;\n  var ee = 16;\n  var te = 19;\n  var y = 26;\n  var b = 27;\n  var ne = 28;\n  var re = 30;\n  var ie = 2;\n  var ae = 4096;\n  var oe = 4;\n  var se = 16;\n  var ce = 32;\n  var le = 1024;\n  var ue = 8192;\n  var O = ie | oe | se | ce | ae | ue | le;\n  var k = (e) => {\n    switch (e.tag) {\n      case c2:\n      case y:\n      case b:\n        return true;\n      default:\n        return typeof e.type == `string`;\n    }\n  };\n  var pe = (e) => {\n    switch (e.tag) {\n      case o2:\n      case f2:\n      case a2:\n      case m2:\n      case h2:\n        return true;\n      default:\n        return false;\n    }\n  };\n  function N(e, t, n = false) {\n    if (!e)\n      return null;\n    let r = t(e);\n    if (r instanceof Promise)\n      return (async () => {\n        if (await r === true)\n          return e;\n        let i = n ? e.return : e.child;\n        for (;i; ) {\n          let e = await F(i, t, n);\n          if (e)\n            return e;\n          i = n ? null : i.sibling;\n        }\n        return null;\n      })();\n    if (r === true)\n      return e;\n    let i = n ? e.return : e.child;\n    for (;i; ) {\n      let e = P(i, t, n);\n      if (e)\n        return e;\n      i = n ? null : i.sibling;\n    }\n    return null;\n  }\n  var P = (e, t, n = false) => {\n    if (!e)\n      return null;\n    if (t(e) === true)\n      return e;\n    let r = n ? e.return : e.child;\n    for (;r; ) {\n      let e = P(r, t, n);\n      if (e)\n        return e;\n      r = n ? null : r.sibling;\n    }\n    return null;\n  };\n  var F = async (e, t, n = false) => {\n    if (!e)\n      return null;\n    if (await t(e) === true)\n      return e;\n    let r = n ? e.return : e.child;\n    for (;r; ) {\n      let e = await F(r, t, n);\n      if (e)\n        return e;\n      r = n ? null : r.sibling;\n    }\n    return null;\n  };\n  var I = (e) => {\n    let t = e;\n    return typeof t == `function` ? t : typeof t == `object` && t ? I(t.type || t.render) : null;\n  };\n  var Te = (e) => {\n    let t = e;\n    if (typeof t == `string`)\n      return t;\n    if (typeof t != `function` && !(typeof t == `object` && t))\n      return null;\n    let n = t.displayName || t.name || null;\n    if (n)\n      return n;\n    let r = I(t);\n    return r && (r.displayName || r.name) || null;\n  };\n  var z = new WeakMap;\n  var K = new WeakMap;\n  var Pe = (e) => {\n    let n = h();\n    for (let t of n.renderers.values())\n      try {\n        let n = t.findFiberByHostInstance?.(e);\n        if (n)\n          return n;\n      } catch {}\n    if (typeof e == `object` && e) {\n      if (`_reactRootContainer` in e)\n        return e._reactRootContainer?._internalRoot?.current?.child;\n      for (let t in e)\n        if (t.startsWith(`__reactContainer$`) || t.startsWith(`__reactInternalInstance$`) || t.startsWith(`__reactFiber`))\n          return e[t] || null;\n    }\n    return null;\n  };\n  var Fe = Error();\n  var $ = new Set;\n\n  // ../node_modules/.pnpm/bippy@0.5.27_@types+react@19.2.7_react@19.2.7/node_modules/bippy/dist/source.js\n  var g3 = Object.create;\n  var _3 = Object.defineProperty;\n  var v2 = Object.getOwnPropertyDescriptor;\n  var y2 = Object.getOwnPropertyNames;\n  var b2 = Object.getPrototypeOf;\n  var x2 = Object.prototype.hasOwnProperty;\n  var S2 = (e, t) => () => (t || e((t = { exports: {} }).exports, t), t.exports);\n  var ee2 = (e, t, n, r) => {\n    if (t && typeof t == `object` || typeof t == `function`)\n      for (var i = y2(t), a = 0, o = i.length, s;a < o; a++)\n        s = i[a], !x2.call(e, s) && s !== n && _3(e, s, { get: ((e) => t[e]).bind(null, s), enumerable: !(r = v2(t, s)) || r.enumerable });\n    return e;\n  };\n  var C2 = (e, t, n) => (n = e == null ? {} : g3(b2(e)), ee2(t || !e || !e.__esModule ? _3(n, `default`, { value: e, enumerable: true }) : n, e));\n  var w2 = /^[a-zA-Z][a-zA-Z\\d+\\-.]*:/;\n  var te2 = [`rsc://`, `file:///`, `webpack://`, `webpack-internal://`, `node:`, `turbopack://`, `metro://`, `/app-pages-browser/`];\n  var T2 = `about://React/`;\n  var ne2 = [`<anonymous>`, `eval`, ``];\n  var re2 = /\\.(jsx|tsx|ts|js)$/;\n  var ie2 = /(\\.min|bundle|chunk|vendor|vendors|runtime|polyfill|polyfills)\\.(js|mjs|cjs)$|(chunk|bundle|vendor|vendors|runtime|polyfill|polyfills|framework|app|main|index)[-_.][A-Za-z0-9_-]{4,}\\.(js|mjs|cjs)$|[\\da-f]{8,}\\.(js|mjs|cjs)$|[-_.][\\da-f]{20,}\\.(js|mjs|cjs)$|\\/dist\\/|\\/build\\/|\\/.next\\/|\\/out\\/|\\/node_modules\\/|\\.webpack\\.|\\.vite\\.|\\.turbopack\\./i;\n  var ae2 = /^\\?[\\w~.\\-]+(?:=[^&#]*)?(?:&[\\w~.\\-]+(?:=[^&#]*)?)*$/;\n  var E = `(at Server)`;\n  var oe2 = /(^|@)\\S+:\\d+/;\n  var se2 = /^\\s*at .*(\\S+:\\d+|\\(native\\))/m;\n  var ce2 = /^(eval@)?(\\[native code\\])?$/;\n  var D = (e, t) => {\n    if (t?.includeInElement !== false) {\n      let n = e.split(`\n`), r = [];\n      for (let e of n)\n        if (/^\\s*at\\s+/.test(e)) {\n          let t = A2(e, undefined)[0];\n          t && r.push(t);\n        } else if (/^\\s*in\\s+/.test(e)) {\n          let t = e.replace(/^\\s*in\\s+/, ``).replace(/\\s*\\(at .*\\)$/, ``);\n          r.push({ functionName: t, source: e });\n        } else if (e.match(oe2)) {\n          let t = j2(e, undefined)[0];\n          t && r.push(t);\n        }\n      return k2(r, t);\n    }\n    return e.match(se2) ? A2(e, t) : j2(e, t);\n  };\n  var O2 = (e) => {\n    if (!e.includes(`:`))\n      return [e, undefined, undefined];\n    let t = /(.+?)(?::(\\d+))?(?::(\\d+))?$/, n = e.startsWith(`(`) && e.endsWith(`)`) ? e.slice(1, -1) : e, r = t.exec(n);\n    return [r[1], r[2] || undefined, r[3] || undefined];\n  };\n  var k2 = (e, t) => t && t.slice != null ? Array.isArray(t.slice) ? e.slice(t.slice[0], t.slice[1]) : e.slice(0, t.slice) : e;\n  var A2 = (e, t) => {\n    let n = k2(e.split(`\n`).filter((e) => !!e.match(se2)), t);\n    return n.map((e) => {\n      let t = e;\n      t.includes(`(eval `) && (t = t.replace(/eval code/g, `eval`).replace(/(\\(eval at [^()]*)|(,.*$)/g, ``));\n      let n = t.replace(/^\\s+/, ``).replace(/\\(eval code/g, `(`).replace(/^.*?\\s+/, ``), r = n.match(/ (\\(.+\\)$)/);\n      n = r ? n.replace(r[0], ``) : n;\n      let i = O2(r ? r[1] : n), a = r && n || undefined, o = [`eval`, `<anonymous>`].includes(i[0]) ? undefined : i[0];\n      return { functionName: a, fileName: o, lineNumber: i[1] ? +i[1] : undefined, columnNumber: i[2] ? +i[2] : undefined, source: t };\n    });\n  };\n  var j2 = (e, t) => {\n    let n = k2(e.split(`\n`).filter((e) => !e.match(ce2)), t);\n    return n.map((e) => {\n      let t = e;\n      if (t.includes(` > eval`) && (t = t.replace(/ line (\\d+)(?: > eval line \\d+)* > eval:\\d+:\\d+/g, `:$1`)), !t.includes(`@`) && !t.includes(`:`))\n        return { functionName: t };\n      {\n        let e = /(([^\\n\\r\"\\u2028\\u2029]*\".[^\\n\\r\"\\u2028\\u2029]*\"[^\\n\\r@\\u2028\\u2029]*(?:@[^\\n\\r\"\\u2028\\u2029]*\"[^\\n\\r@\\u2028\\u2029]*)*(?:[\\n\\r\\u2028\\u2029][^@]*)?)?[^@]*)@/, n = t.match(e), r = n && n[1] ? n[1] : undefined, i = O2(t.replace(e, ``));\n        return { functionName: r, fileName: i[0], lineNumber: i[1] ? +i[1] : undefined, columnNumber: i[2] ? +i[2] : undefined, source: t };\n      }\n    });\n  };\n  var pe2 = S2((exports, t) => {\n    (function(n, r) {\n      typeof exports == `object` && t !== undefined ? r(exports) : typeof define == `function` && define.amd ? define([`exports`], r) : (n = typeof globalThis < `u` ? globalThis : n || self, r(n.sourcemapCodec = {}));\n    })(undefined, function(e) {\n      let t = 44, n = 59, r = `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/`, i = new Uint8Array(64), a = new Uint8Array(128);\n      for (let e = 0;e < r.length; e++) {\n        let t = r.charCodeAt(e);\n        i[e] = t, a[t] = e;\n      }\n      function o(e, t) {\n        let n = 0, r = 0, i = 0;\n        do {\n          let t = e.next();\n          i = a[t], n |= (i & 31) << r, r += 5;\n        } while (i & 32);\n        let o = n & 1;\n        return n >>>= 1, o && (n = -2147483648 | -n), t + n;\n      }\n      function s(e, t, n) {\n        let r = t - n;\n        r = r < 0 ? -r << 1 | 1 : r << 1;\n        do {\n          let t = r & 31;\n          r >>>= 5, r > 0 && (t |= 32), e.write(i[t]);\n        } while (r > 0);\n        return t;\n      }\n      function c(e, n) {\n        return e.pos >= n ? false : e.peek() !== t;\n      }\n      let l = 1024 * 16, u = typeof TextDecoder < `u` ? new TextDecoder : typeof Buffer < `u` ? { decode(e) {\n        let t = Buffer.from(e.buffer, e.byteOffset, e.byteLength);\n        return t.toString();\n      } } : { decode(e) {\n        let t = ``;\n        for (let n = 0;n < e.length; n++)\n          t += String.fromCharCode(e[n]);\n        return t;\n      } };\n\n      class d {\n        constructor() {\n          this.pos = 0, this.out = ``, this.buffer = new Uint8Array(l);\n        }\n        write(e) {\n          let { buffer: t } = this;\n          t[this.pos++] = e, this.pos === l && (this.out += u.decode(t), this.pos = 0);\n        }\n        flush() {\n          let { buffer: e, out: t, pos: n } = this;\n          return n > 0 ? t + u.decode(e.subarray(0, n)) : t;\n        }\n      }\n\n      class f {\n        constructor(e) {\n          this.pos = 0, this.buffer = e;\n        }\n        next() {\n          return this.buffer.charCodeAt(this.pos++);\n        }\n        peek() {\n          return this.buffer.charCodeAt(this.pos);\n        }\n        indexOf(e) {\n          let { buffer: t, pos: n } = this, r = t.indexOf(e, n);\n          return r === -1 ? t.length : r;\n        }\n      }\n      let p = [];\n      function m(e) {\n        let { length: t } = e, n = new f(e), r = [], i = [], a = 0;\n        for (;n.pos < t; n.pos++) {\n          a = o(n, a);\n          let e = o(n, 0);\n          if (!c(n, t)) {\n            let t = i.pop();\n            t[2] = a, t[3] = e;\n            continue;\n          }\n          let s = o(n, 0), l = o(n, 0), u = l & 1, d = u ? [a, e, 0, 0, s, o(n, 0)] : [a, e, 0, 0, s], f = p;\n          if (c(n, t)) {\n            f = [];\n            do {\n              let e = o(n, 0);\n              f.push(e);\n            } while (c(n, t));\n          }\n          d.vars = f, r.push(d), i.push(d);\n        }\n        return r;\n      }\n      function h(e) {\n        let t = new d;\n        for (let n = 0;n < e.length; )\n          n = g(e, n, t, [0]);\n        return t.flush();\n      }\n      function g(e, n, r, i) {\n        let a = e[n], { 0: o, 1: c, 2: l, 3: u, 4: d, vars: f } = a;\n        n > 0 && r.write(t), i[0] = s(r, o, i[0]), s(r, c, 0), s(r, d, 0);\n        let p = a.length === 6 ? 1 : 0;\n        s(r, p, 0), a.length === 6 && s(r, a[5], 0);\n        for (let e of f)\n          s(r, e, 0);\n        for (n++;n < e.length; ) {\n          let t = e[n], { 0: a, 1: o } = t;\n          if (a > l || a === l && o >= u)\n            break;\n          n = g(e, n, r, i);\n        }\n        return r.write(t), i[0] = s(r, l, i[0]), s(r, u, 0), n;\n      }\n      function _(e) {\n        let { length: t } = e, n = new f(e), r = [], i = [], a = 0, s = 0, l = 0, u = 0, d = 0, m = 0, h = 0, g = 0;\n        do {\n          let e = n.indexOf(`;`), t = 0;\n          for (;n.pos < e; n.pos++) {\n            if (t = o(n, t), !c(n, e)) {\n              let e = i.pop();\n              e[2] = a, e[3] = t;\n              continue;\n            }\n            let f = o(n, 0), _ = f & 1, v = f & 2, y = f & 4, b = null, x = p, S;\n            if (_) {\n              let e = o(n, s);\n              l = o(n, s === e ? l : 0), s = e, S = [a, t, 0, 0, e, l];\n            } else\n              S = [a, t, 0, 0];\n            if (S.isScope = !!y, v) {\n              let e = u, t = d;\n              u = o(n, u);\n              let r = e === u;\n              d = o(n, r ? d : 0), m = o(n, r && t === d ? m : 0), b = [u, d, m];\n            }\n            if (S.callsite = b, c(n, e)) {\n              x = [];\n              do {\n                h = a, g = t;\n                let e = o(n, 0), r;\n                if (e < -1) {\n                  r = [[o(n, 0)]];\n                  for (let t = -1;t > e; t--) {\n                    let e = h;\n                    h = o(n, h), g = o(n, h === e ? g : 0);\n                    let t = o(n, 0);\n                    r.push([t, h, g]);\n                  }\n                } else\n                  r = [[e]];\n                x.push(r);\n              } while (c(n, e));\n            }\n            S.bindings = x, r.push(S), i.push(S);\n          }\n          a++, n.pos = e + 1;\n        } while (n.pos < t);\n        return r;\n      }\n      function v(e) {\n        if (e.length === 0)\n          return ``;\n        let t = new d;\n        for (let n = 0;n < e.length; )\n          n = y(e, n, t, [0, 0, 0, 0, 0, 0, 0]);\n        return t.flush();\n      }\n      function y(e, n, r, i) {\n        let a = e[n], { 0: o, 1: c, 2: l, 3: u, isScope: d, callsite: f, bindings: p } = a;\n        i[0] < o ? (b(r, i[0], o), i[0] = o, i[1] = 0) : n > 0 && r.write(t), i[1] = s(r, a[1], i[1]);\n        let m = (a.length === 6 ? 1 : 0) | (f ? 2 : 0) | (d ? 4 : 0);\n        if (s(r, m, 0), a.length === 6) {\n          let { 4: e, 5: t } = a;\n          e !== i[2] && (i[3] = 0), i[2] = s(r, e, i[2]), i[3] = s(r, t, i[3]);\n        }\n        if (f) {\n          let { 0: e, 1: t, 2: n } = a.callsite;\n          e === i[4] ? t !== i[5] && (i[6] = 0) : (i[5] = 0, i[6] = 0), i[4] = s(r, e, i[4]), i[5] = s(r, t, i[5]), i[6] = s(r, n, i[6]);\n        }\n        if (p)\n          for (let e of p) {\n            e.length > 1 && s(r, -e.length, 0);\n            let t = e[0][0];\n            s(r, t, 0);\n            let n = o, i = c;\n            for (let t = 1;t < e.length; t++) {\n              let a = e[t];\n              n = s(r, a[1], n), i = s(r, a[2], i), s(r, a[0], 0);\n            }\n          }\n        for (n++;n < e.length; ) {\n          let t = e[n], { 0: a, 1: o } = t;\n          if (a > l || a === l && o >= u)\n            break;\n          n = y(e, n, r, i);\n        }\n        return i[0] < l ? (b(r, i[0], l), i[0] = l, i[1] = 0) : r.write(t), i[1] = s(r, u, i[1]), n;\n      }\n      function b(e, t, r) {\n        do\n          e.write(n);\n        while (++t < r);\n      }\n      function x(e) {\n        let { length: t } = e, n = new f(e), r = [], i = 0, a = 0, s = 0, l = 0, u = 0;\n        do {\n          let e = n.indexOf(`;`), t = [], d = true, f = 0;\n          for (i = 0;n.pos < e; ) {\n            let r;\n            i = o(n, i), i < f && (d = false), f = i, c(n, e) ? (a = o(n, a), s = o(n, s), l = o(n, l), c(n, e) ? (u = o(n, u), r = [i, a, s, l, u]) : r = [i, a, s, l]) : r = [i], t.push(r), n.pos++;\n          }\n          d || S(t), r.push(t), n.pos = e + 1;\n        } while (n.pos <= t);\n        return r;\n      }\n      function S(e) {\n        e.sort(ee);\n      }\n      function ee(e, t) {\n        return e[0] - t[0];\n      }\n      function C(e) {\n        let r = new d, i = 0, a = 0, o = 0, c = 0;\n        for (let l = 0;l < e.length; l++) {\n          let u = e[l];\n          if (l > 0 && r.write(n), u.length === 0)\n            continue;\n          let d = 0;\n          for (let e = 0;e < u.length; e++) {\n            let n = u[e];\n            e > 0 && r.write(t), d = s(r, n[0], d), n.length !== 1 && (i = s(r, n[1], i), a = s(r, n[2], a), o = s(r, n[3], o), n.length !== 4 && (c = s(r, n[4], c)));\n          }\n        }\n        return r.flush();\n      }\n      e.decode = x, e.decodeGeneratedRanges = _, e.decodeOriginalScopes = m, e.encode = C, e.encodeGeneratedRanges = v, e.encodeOriginalScopes = h, Object.defineProperty(e, `__esModule`, { value: true });\n    });\n  });\n  var F2 = C2(pe2(), 1);\n  var I2 = /^[a-zA-Z][a-zA-Z\\d+\\-.]*:/;\n  var me2 = /^data:application\\/json[^,]+base64,/;\n  var he2 = /(?:\\/\\/[@#][ \\t]+sourceMappingURL=([^\\s'\"]+?)[ \\t]*$)|(?:\\/\\*[@#][ \\t]+sourceMappingURL=([^*]+?)[ \\t]*(?:\\*\\/)[ \\t]*$)/;\n  var L2 = typeof WeakRef < `u`;\n  var R = new Map;\n  var z2 = new Map;\n  var ge2 = (e) => L2 && e instanceof WeakRef;\n  var B2 = (e, t, n, r) => {\n    if (n < 0 || n >= e.length)\n      return null;\n    let i = e[n];\n    if (!i || i.length === 0)\n      return null;\n    let a = null;\n    for (let e of i)\n      if (e[0] <= r)\n        a = e;\n      else\n        break;\n    if (!a || a.length < 4)\n      return null;\n    let [, o, s, c] = a;\n    if (o === undefined || s === undefined || c === undefined)\n      return null;\n    let l = t[o];\n    return l ? { columnNumber: c, fileName: l, lineNumber: s + 1 } : null;\n  };\n  var V2 = (e, t, n) => {\n    if (e.sections) {\n      let r = null;\n      for (let i of e.sections)\n        if (t > i.offset.line || t === i.offset.line && n >= i.offset.column)\n          r = i;\n        else\n          break;\n      if (!r)\n        return null;\n      let i = t - r.offset.line, a = t === r.offset.line ? n - r.offset.column : n;\n      return B2(r.map.mappings, r.map.sources, i, a);\n    }\n    return B2(e.mappings, e.sources, t - 1, n);\n  };\n  var _e2 = (e, t) => {\n    let n = t.split(`\n`), r;\n    for (let e = n.length - 1;e >= 0 && !r; e--) {\n      let t = n[e].match(he2);\n      t && (r = t[1] || t[2]);\n    }\n    if (!r)\n      return null;\n    let i = I2.test(r);\n    if (!(me2.test(r) || i || r.startsWith(`/`))) {\n      let t = e.split(`/`);\n      t[t.length - 1] = r, r = t.join(`/`);\n    }\n    return r;\n  };\n  var ve2 = (e) => ({ file: e.file, mappings: (0, F2.decode)(e.mappings), names: e.names, sourceRoot: e.sourceRoot, sources: e.sources, sourcesContent: e.sourcesContent, version: 3 });\n  var ye2 = (e) => {\n    let t = e.sections.map(({ map: e, offset: t }) => ({ map: { ...e, mappings: (0, F2.decode)(e.mappings) }, offset: t })), n = new Set;\n    for (let e of t)\n      for (let t of e.map.sources)\n        n.add(t);\n    return { file: e.file, mappings: [], names: [], sections: t, sourceRoot: undefined, sources: Array.from(n), sourcesContent: undefined, version: 3 };\n  };\n  var H2 = (e) => {\n    if (!e)\n      return false;\n    let t = e.trim();\n    if (!t)\n      return false;\n    let n = t.match(I2);\n    if (!n)\n      return true;\n    let r = n[0].toLowerCase();\n    return r === `http:` || r === `https:`;\n  };\n  var U2 = async (e, t = fetch) => {\n    if (!H2(e))\n      return null;\n    let n;\n    try {\n      let r = await t(e);\n      n = await r.text();\n    } catch {\n      return null;\n    }\n    if (!n)\n      return null;\n    let r = _e2(e, n);\n    if (!r || !H2(r))\n      return null;\n    try {\n      let e = await t(r), n = await e.json();\n      return `sections` in n ? ye2(n) : ve2(n);\n    } catch {\n      return null;\n    }\n  };\n  var W2 = async (e, t = true, n) => {\n    if (t && R.has(e)) {\n      let t = R.get(e);\n      if (t == null)\n        return null;\n      if (ge2(t)) {\n        let n = t.deref();\n        if (n)\n          return n;\n        R.delete(e);\n      } else\n        return t;\n    }\n    if (t && z2.has(e))\n      return z2.get(e);\n    let r = U2(e, n);\n    t && z2.set(e, r);\n    let i = await r;\n    return t && z2.delete(e), t && (i === null ? R.set(e, null) : R.set(e, L2 ? new WeakRef(i) : i)), i;\n  };\n  var G2 = async (e, t = true, n) => await Promise.all(e.map(async (e) => {\n    if (!e.fileName)\n      return e;\n    let r = await W2(e.fileName, t, n);\n    if (!r || typeof e.lineNumber != `number` || typeof e.columnNumber != `number`)\n      return e;\n    let i = V2(r, e.lineNumber, e.columnNumber);\n    return i ? { ...e, source: i.fileName && e.source ? e.source.replace(e.fileName, i.fileName) : e.source, fileName: i.fileName, lineNumber: i.lineNumber, columnNumber: i.columnNumber, isSymbolicated: true } : e;\n  }));\n  var K2 = (e) => e._debugStack instanceof Error && typeof e._debugStack?.stack == `string`;\n  var be2 = () => {\n    let n = h();\n    for (let t of [...Array.from(d), ...Array.from(n.renderers.values())]) {\n      let e = t.currentDispatcherRef;\n      if (e && typeof e == `object`)\n        return `H` in e ? e.H : e.current;\n    }\n    return null;\n  };\n  var q = (t) => {\n    for (let n of d) {\n      let e = n.currentDispatcherRef;\n      e && typeof e == `object` && (`H` in e ? e.H = t : e.current = t);\n    }\n  };\n  var J = (e) => `\n    in ${e}`;\n  var Y = (e, t) => {\n    let n = J(e);\n    return t && (n += ` (at ${t})`), n;\n  };\n  var X2 = false;\n  var Z = (e, t) => {\n    if (!e || X2)\n      return ``;\n    let n = Error.prepareStackTrace;\n    Error.prepareStackTrace = undefined, X2 = true;\n    let r = be2();\n    q(null);\n    let { error: i, warn: a } = console;\n    console.error = () => {}, console.warn = () => {};\n    try {\n      let n = { DetermineComponentFrameRoot() {\n        let n;\n        try {\n          if (t) {\n            let t = function() {\n              throw Error();\n            };\n            if (Object.defineProperty(t.prototype, `props`, { set: function() {\n              throw Error();\n            } }), typeof Reflect == `object` && Reflect.construct) {\n              try {\n                Reflect.construct(t, []);\n              } catch (e) {\n                n = e;\n              }\n              Reflect.construct(e, [], t);\n            } else {\n              try {\n                t.call();\n              } catch (e) {\n                n = e;\n              }\n              e.call(t.prototype);\n            }\n          } else {\n            try {\n              throw Error();\n            } catch (e) {\n              n = e;\n            }\n            let t = e();\n            t && typeof t.catch == `function` && t.catch(() => {});\n          }\n        } catch (e) {\n          if (e instanceof Error && n instanceof Error && typeof e.stack == `string`)\n            return [e.stack, n.stack];\n        }\n        return [null, null];\n      } };\n      n.DetermineComponentFrameRoot.displayName = `DetermineComponentFrameRoot`;\n      let r = Object.getOwnPropertyDescriptor(n.DetermineComponentFrameRoot, `name`);\n      r?.configurable && Object.defineProperty(n.DetermineComponentFrameRoot, `name`, { value: `DetermineComponentFrameRoot` });\n      let [i, a] = n.DetermineComponentFrameRoot();\n      if (i && a) {\n        let t = i.split(`\n`), n = a.split(`\n`), r = 0, o = 0;\n        for (;r < t.length && !t[r].includes(`DetermineComponentFrameRoot`); )\n          r++;\n        for (;o < n.length && !n[o].includes(`DetermineComponentFrameRoot`); )\n          o++;\n        if (r === t.length || o === n.length)\n          for (r = t.length - 1, o = n.length - 1;r >= 1 && o >= 0 && t[r] !== n[o]; )\n            o--;\n        for (;r >= 1 && o >= 0; r--, o--)\n          if (t[r] !== n[o]) {\n            if (r !== 1 || o !== 1)\n              do\n                if (r--, o--, o < 0 || t[r] !== n[o]) {\n                  let n = `\n${t[r].replace(` at new `, ` at `)}`, i = Te(e);\n                  return i && n.includes(`<anonymous>`) && (n = n.replace(`<anonymous>`, i)), n;\n                }\n              while (r >= 1 && o >= 0);\n            break;\n          }\n      }\n    } finally {\n      X2 = false, Error.prepareStackTrace = n, q(r), console.error = i, console.warn = a;\n    }\n    let o = e ? Te(e) : ``, s = o ? J(o) : ``;\n    return s;\n  };\n  var xe2 = (e, t) => {\n    let m = e.tag, h = ``;\n    switch (m) {\n      case ne:\n        h = J(`Activity`);\n        break;\n      case o2:\n        h = Z(e.type, true);\n        break;\n      case f2:\n        h = Z(e.type.render, false);\n        break;\n      case a2:\n      case h2:\n        h = Z(e.type, false);\n        break;\n      case c2:\n      case y:\n      case b:\n        h = J(e.type);\n        break;\n      case ee:\n        h = J(`Lazy`);\n        break;\n      case p2:\n        h = e.child !== t && t !== null ? J(`Suspense Fallback`) : J(`Suspense`);\n        break;\n      case te:\n        h = J(`SuspenseList`);\n        break;\n      case re:\n        h = J(`ViewTransition`);\n        break;\n      default:\n        return ``;\n    }\n    return h;\n  };\n  var Se2 = (e) => {\n    try {\n      let t = ``, n = e, r = null;\n      do {\n        t += xe2(n, r);\n        let e = n._debugInfo;\n        if (e && Array.isArray(e))\n          for (let n = e.length - 1;n >= 0; n--) {\n            let r = e[n];\n            typeof r.name == `string` && (t += Y(r.name, r.env));\n          }\n        r = n, n = n.return;\n      } while (n);\n      return t;\n    } catch (e) {\n      return e instanceof Error ? `\nError generating stack: ${e.message}\n${e.stack}` : ``;\n    }\n  };\n  var Ce2 = (e) => {\n    let t = Error.prepareStackTrace;\n    Error.prepareStackTrace = undefined;\n    let n = e;\n    if (!n)\n      return ``;\n    Error.prepareStackTrace = t, n.startsWith(`Error: react-stack-top-frame\n`) && (n = n.slice(29));\n    let r = n.indexOf(`\n`);\n    if (r !== -1 && (n = n.slice(r + 1)), r = Math.max(n.indexOf(`react_stack_bottom_frame`), n.indexOf(`react-stack-bottom-frame`)), r !== -1 && (r = n.lastIndexOf(`\n`, r)), r !== -1)\n      n = n.slice(0, r);\n    else\n      return ``;\n    return n;\n  };\n  var we2 = (e) => !!(e.fileName?.startsWith(`rsc://`) && e.functionName);\n  var Te2 = (e, t) => e.fileName === t.fileName && e.lineNumber === t.lineNumber && e.columnNumber === t.columnNumber;\n  var Ee2 = (e) => {\n    let t = new Map;\n    for (let n of e)\n      for (let e of n.stackFrames) {\n        if (!we2(e))\n          continue;\n        let n = e.functionName, r = t.get(n) ?? [], i = r.some((t) => Te2(t, e));\n        i || (r.push(e), t.set(n, r));\n      }\n    return t;\n  };\n  var De2 = (e, t, n) => {\n    if (!e.functionName)\n      return { ...e, isServer: true };\n    let r = t.get(e.functionName);\n    if (!r || r.length === 0)\n      return { ...e, isServer: true };\n    let i = n.get(e.functionName) ?? 0, a = r[i % r.length];\n    return n.set(e.functionName, i + 1), { ...e, isServer: true, fileName: a.fileName, lineNumber: a.lineNumber, columnNumber: a.columnNumber, source: e.source?.replace(E, `(${a.fileName}:${a.lineNumber}:${a.columnNumber})`) };\n  };\n  var Oe = (e) => {\n    let t = [];\n    return N(e, (e) => {\n      if (!K2(e))\n        return;\n      let n = typeof e.type == `string` ? e.type : Te(e.type) || `<anonymous>`;\n      t.push({ componentName: n, stackFrames: D(Ce2(e._debugStack?.stack)) });\n    }, true), t;\n  };\n  var Q = async (e, t = true, n) => {\n    let r = Oe(e), i = D(Se2(e)), a = Ee2(r), o = new Map, s = i.map((e) => {\n      let t = e.source?.includes(E) ?? false;\n      return t ? De2(e, a, o) : e;\n    }), c = s.filter((e, t, n) => {\n      if (t === 0)\n        return true;\n      let r = n[t - 1];\n      return e.functionName !== r.functionName;\n    });\n    return G2(c, t, n);\n  };\n  var ke2 = (e) => {\n    let t = e._debugSource;\n    return t ? typeof t == `object` && !!t && `fileName` in t && typeof t.fileName == `string` && `lineNumber` in t && typeof t.lineNumber == `number` : false;\n  };\n  var Ae2 = async (e, t = true, n) => {\n    if (ke2(e)) {\n      let t = e._debugSource;\n      return t || null;\n    }\n    let r = await Q(e, t, n);\n    for (let e of r)\n      if (e.fileName)\n        return { fileName: e.fileName, lineNumber: e.lineNumber, columnNumber: e.columnNumber, functionName: e.functionName };\n    return null;\n  };\n  var $2 = (e) => {\n    if (!e || ne2.some((t) => t === e))\n      return ``;\n    let t = e;\n    if (t.startsWith(`http://`) || t.startsWith(`https://`))\n      try {\n        let e = new URL(t);\n        t = e.pathname;\n      } catch {}\n    if (t.startsWith(T2)) {\n      let e = t.slice(T2.length), n = e.indexOf(`/`), r = e.indexOf(`:`);\n      t = n !== -1 && (r === -1 || n < r) ? e.slice(n + 1) : e;\n    }\n    let n = true;\n    for (;n; ) {\n      n = false;\n      for (let e of te2)\n        if (t.startsWith(e)) {\n          t = t.slice(e.length), e === `file:///` && (t = `/${t.replace(/^\\/+/, ``)}`), n = true;\n          break;\n        }\n    }\n    if (w2.test(t)) {\n      let e = t.match(w2);\n      e && (t = t.slice(e[0].length));\n    }\n    if (t.startsWith(`//`)) {\n      let e = t.indexOf(`/`, 2);\n      t = e === -1 ? `` : t.slice(e);\n    }\n    let r = t.indexOf(`?`);\n    if (r !== -1) {\n      let e = t.slice(r);\n      ae2.test(e) && (t = t.slice(0, r));\n    }\n    return t;\n  };\n  var je2 = (e) => {\n    let t = $2(e);\n    return !(!t || !re2.test(t) || ie2.test(t));\n  };\n\n  // dist/_bippy-entry-2685-1798443243316.js\n  globalThis.__bippy = {\n    getFiberFromHostInstance: Pe,\n    getDisplayName: Te,\n    traverseFiber: N,\n    isCompositeFiber: pe,\n    isHostFiber: k,\n    getSource: Ae2,\n    getOwnerStack: Q,\n    normalizeFileName: $2,\n    isSourceFile: je2\n  };\n})();\n";
//#endregion
//#region src/recording.ts
var activeRecordings = /* @__PURE__ */ new Map();
var offscreenDocumentCreating = null;
/**
* Get the active recordings map (for cleanup on tab disconnect).
*/
function getActiveRecordings() {
	return activeRecordings;
}
async function ensureOffscreenDocument() {
	if ((await chrome.runtime.getContexts({
		contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
		documentUrls: [chrome.runtime.getURL("src/offscreen.html")]
	})).length > 0) return;
	if (offscreenDocumentCreating) return offscreenDocumentCreating;
	offscreenDocumentCreating = chrome.offscreen.createDocument({
		url: "src/offscreen.html",
		reasons: [chrome.offscreen.Reason.USER_MEDIA],
		justification: "Screen recording via chrome.tabCapture"
	});
	try {
		await offscreenDocumentCreating;
	} finally {
		offscreenDocumentCreating = null;
	}
}
function resolveTabIdFromSessionId(sessionId) {
	if (!sessionId) {
		for (const [tabId, tab] of store.getState().tabs) if (tab.state === "connected") return tabId;
		return;
	}
	return getTabBySessionId(sessionId)?.tabId;
}
function updateTabRecordingState(tabId, isRecording) {
	store.setState((state) => {
		const newTabs = new Map(state.tabs);
		const existing = newTabs.get(tabId);
		if (existing) newTabs.set(tabId, {
			...existing,
			isRecording
		});
		return { tabs: newTabs };
	});
}
async function handleStartRecording(params) {
	const tabId = resolveTabIdFromSessionId(params.sessionId);
	if (!tabId) return {
		success: false,
		error: "No connected tab found for recording. Click the Playwriter extension icon on the tab you want to record."
	};
	if (activeRecordings.has(tabId)) return {
		success: false,
		error: "Recording already in progress for this tab"
	};
	const tabInfo = store.getState().tabs.get(tabId);
	if (!tabInfo || tabInfo.state !== "connected") return {
		success: false,
		error: "Tab is not connected"
	};
	logger.debug("Starting recording for tab:", tabId, "params:", params);
	try {
		await ensureOffscreenDocument();
		const streamId = await new Promise((resolve, reject) => {
			chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
				if (chrome.runtime.lastError) {
					const errorMsg = chrome.runtime.lastError.message || "Unknown error";
					if (errorMsg.includes("Extension has not been invoked") || errorMsg.includes("activeTab")) reject(/* @__PURE__ */ new Error(`${errorMsg}. Click the Playwriter extension icon on this tab to enable recording.`));
					else reject(new Error(errorMsg));
				} else if (!id) reject(/* @__PURE__ */ new Error("Failed to get media stream ID"));
				else resolve(id);
			});
		});
		logger.debug("Got stream ID for tab:", tabId, "streamId:", streamId.substring(0, 20) + "...");
		const result = await chrome.runtime.sendMessage({
			action: "startRecording",
			tabId,
			streamId,
			frameRate: params.frameRate ?? 30,
			videoBitsPerSecond: params.videoBitsPerSecond ?? 25e5,
			audioBitsPerSecond: params.audioBitsPerSecond ?? 128e3,
			audio: params.audio ?? false
		});
		if (!result.success) return {
			success: false,
			error: result.error || "Failed to start recording in offscreen document"
		};
		const startedAt = result.startedAt || Date.now();
		activeRecordings.set(tabId, {
			tabId,
			startedAt
		});
		updateTabRecordingState(tabId, true);
		logger.debug("Recording started for tab:", tabId, "mimeType:", result.mimeType);
		return {
			success: true,
			tabId,
			startedAt
		};
	} catch (error) {
		const errorMessage = error instanceof Error ? error.message : String(error);
		logger.error("Failed to start recording:", error);
		return {
			success: false,
			error: errorMessage
		};
	}
}
async function handleStopRecording(params) {
	const tabId = resolveTabIdFromSessionId(params.sessionId);
	if (!tabId) return {
		success: false,
		error: "No connected tab found"
	};
	const recording = activeRecordings.get(tabId);
	if (!recording) return {
		success: false,
		error: "No active recording for this tab"
	};
	logger.debug("Stopping recording for tab:", tabId);
	try {
		const result = await chrome.runtime.sendMessage({
			action: "stopRecording",
			tabId
		});
		if (!result.success) return {
			success: false,
			error: result.error || "Failed to stop recording in offscreen document"
		};
		const duration = result.duration || Date.now() - recording.startedAt;
		activeRecordings.delete(tabId);
		updateTabRecordingState(tabId, false);
		logger.debug("Recording stopped for tab:", tabId, "duration:", duration);
		return {
			success: true,
			tabId,
			duration
		};
	} catch (error) {
		const errorMessage = error instanceof Error ? error.message : String(error);
		logger.error("Failed to stop recording:", error);
		return {
			success: false,
			error: errorMessage
		};
	}
}
async function handleIsRecording(params) {
	const tabId = resolveTabIdFromSessionId(params.sessionId);
	if (!tabId) return { isRecording: false };
	const recording = activeRecordings.get(tabId);
	if (!recording) return {
		isRecording: false,
		tabId
	};
	try {
		return {
			isRecording: (await chrome.runtime.sendMessage({
				action: "isRecording",
				tabId
			})).isRecording,
			tabId,
			startedAt: recording.startedAt
		};
	} catch {
		return {
			isRecording: false,
			tabId
		};
	}
}
async function handleCancelRecording(params) {
	const tabId = resolveTabIdFromSessionId(params.sessionId);
	if (!tabId) return {
		success: false,
		error: "No connected tab found"
	};
	if (!activeRecordings.get(tabId)) return { success: true };
	logger.debug("Cancelling recording for tab:", tabId);
	try {
		await chrome.runtime.sendMessage({
			action: "cancelRecording",
			tabId
		});
		activeRecordings.delete(tabId);
		updateTabRecordingState(tabId, false);
		if (connectionManager.ws?.readyState === WebSocket.OPEN) sendMessage({
			method: "recordingCancelled",
			params: { tabId }
		});
		return { success: true };
	} catch (error) {
		const errorMessage = error instanceof Error ? error.message : String(error);
		logger.error("Failed to cancel recording:", error);
		return {
			success: false,
			error: errorMessage
		};
	}
}
/**
* Clean up recordings when tab is disconnected.
*/
async function cleanupRecordingForTab(tabId) {
	if (activeRecordings.get(tabId)) {
		logger.debug("Cleaning up recording for disconnected tab:", tabId);
		try {
			await chrome.runtime.sendMessage({
				action: "cancelRecording",
				tabId
			});
		} catch (e) {
			logger.debug("Error cleaning up recording:", e);
		}
		activeRecordings.delete(tabId);
	}
}
//#endregion
//#region src/background.ts
var js = dedent;
function isTruthy(value) {
	return Boolean(value);
}
var RELAY_HOST = "127.0.0.1";
var RELAY_PORT = 19989;
async function getRuntimeAuthToken() {
	return normalizeRuntimeToken((await chrome.storage.local.get(RUNTIME_TOKEN_STORAGE_KEY))[RUNTIME_TOKEN_STORAGE_KEY]);
}
var FAST_CDP_COMMAND_TIMEOUT_MS = new Map([
	["Browser.getWindowForTarget", 1e4],
	["Page.enable", 1e4],
	["Page.getFrameTree", 1e4],
	["Page.setLifecycleEventsEnabled", 1e4],
	["Page.createIsolatedWorld", 1e4],
	["Page.setDownloadBehavior", 1e4],
	["Log.enable", 1e4],
	["Network.enable", 1e4],
	["Emulation.setFocusEmulationEnabled", 1e4],
	["Emulation.setEmulatedMedia", 1e4],
	["Runtime.runIfWaitingForDebugger", 1e4],
	["Target.setAutoAttach", 1e4]
]);
async function sendCommandWithTimeout(debuggee, method, params, timeout) {
	let timeoutId;
	try {
		return await Promise.race([chrome.debugger.sendCommand(debuggee, method, params), new Promise((_, reject) => {
			timeoutId = setTimeout(() => {
				reject(/* @__PURE__ */ new Error(`CDP command timed out after ${timeout}ms: ${method} (tab may be frozen/hibernated)`));
			}, timeout);
		})]);
	} finally {
		if (timeoutId) clearTimeout(timeoutId);
	}
}
function sleep(ms) {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
function createInstallId() {
	const values = new Uint32Array(2);
	crypto.getRandomValues(values);
	return Array.from(values).map((value) => {
		return value.toString(36);
	}).join("");
}
function browserNameFromBrands(brands) {
	const brandNames = brands.map((brand) => {
		return brand.brand.trim().toLowerCase();
	});
	if (brandNames.some((brand) => brand === "brave")) return "Brave";
	if (brandNames.some((brand) => brand === "microsoft edge")) return "Edge";
	if (brandNames.some((brand) => brand === "opera")) return "Opera";
	if (brandNames.some((brand) => brand === "vivaldi")) return "Vivaldi";
	if (brandNames.some((brand) => brand === "google chrome canary")) return "Chrome Canary";
	if (brandNames.some((brand) => brand === "google chrome")) return "Chrome";
	if (brandNames.some((brand) => brand === "chromium")) return "Chromium";
	return null;
}
async function detectBrowserName() {
	if (chrome.ghostPublicAPI) return "Ghost";
	const navigatorWithUaData = navigator;
	const brands = navigatorWithUaData.userAgentData?.brands;
	const highEntropyName = browserNameFromBrands((await navigatorWithUaData.userAgentData?.getHighEntropyValues?.(["fullVersionList"]).catch(() => {
		return null;
	}))?.fullVersionList || []);
	if (highEntropyName) return highEntropyName;
	if (brands && brands.length > 0) {
		const lowEntropyName = browserNameFromBrands(brands);
		if (lowEntropyName) return lowEntropyName;
	}
	const ua = navigator.userAgent.toLowerCase();
	if (ua.includes("edg/")) return "Edge";
	if (ua.includes("opr/")) return "Opera";
	if (ua.includes("vivaldi")) return "Vivaldi";
	if (ua.includes("brave")) return "Brave";
	if (ua.includes("chrome")) return "Chrome";
	return "Chromium";
}
var identityPromise = null;
var installIdPromise = null;
var tabSessionScope = (() => {
	const values = new Uint32Array(2);
	crypto.getRandomValues(values);
	return Array.from(values).map((value) => {
		return value.toString(36);
	}).join("");
})();
async function getInstallId() {
	if (installIdPromise) return installIdPromise;
	installIdPromise = (async () => {
		const existing = await chrome.storage.local.get("playwriterInstallId");
		const storedInstallId = typeof existing.playwriterInstallId === "string" ? existing.playwriterInstallId : "";
		if (storedInstallId) return storedInstallId;
		const installId = createInstallId();
		await chrome.storage.local.set({ playwriterInstallId: installId });
		return installId;
	})().catch((error) => {
		installIdPromise = null;
		throw error;
	});
	return installIdPromise;
}
async function getExtensionIdentity() {
	if (identityPromise) return identityPromise;
	identityPromise = (async () => {
		const browser = await detectBrowserName();
		const installId = await getInstallId().catch(() => {
			return tabSessionScope;
		});
		try {
			const info = await chrome.identity.getProfileUserInfo({ accountStatus: "ANY" });
			return {
				browser,
				email: info.email || "",
				id: info.id || "",
				installId
			};
		} catch {
			return {
				browser,
				email: "",
				id: "",
				installId
			};
		}
	})();
	return identityPromise;
}
var TAB_GROUP_COLOR = "green";
var TAB_GROUP_TITLE = "playwriter";
var childSessions = /* @__PURE__ */ new Map();
var nextSessionId = 1;
var tabGroupQueue = Promise.resolve();
var autoAttachParams = null;
var recordingChunkBuffer = [];
/**
* Flush buffered recording chunks to the WebSocket.
* Called when WebSocket becomes ready.
*/
function flushRecordingChunkBuffer(ws) {
	if (recordingChunkBuffer.length === 0) return;
	logger.debug(`Flushing ${recordingChunkBuffer.length} buffered recording chunks`);
	while (recordingChunkBuffer.length > 0) {
		const { tabId, data, final } = recordingChunkBuffer.shift();
		ws.send(JSON.stringify({
			method: "recordingData",
			params: {
				tabId,
				final
			}
		}));
		if (data && !final) {
			const buffer = new Uint8Array(data);
			ws.send(buffer);
		}
	}
}
var ConnectionManager = class {
	ws = null;
	connectionPromise = null;
	preserveTabsOnDetach = false;
	async ensureConnection() {
		if (this.ws?.readyState === WebSocket.OPEN) return;
		if (store.getState().connectionState === "extension-replaced") throw new Error("Another Playwriter extension is already connected");
		if (this.connectionPromise) return this.connectionPromise;
		const GLOBAL_TIMEOUT_MS = 15e3;
		this.connectionPromise = Promise.race([this.connect(), new Promise((_, reject) => {
			setTimeout(() => {
				reject(/* @__PURE__ */ new Error("Connection timeout (global)"));
			}, GLOBAL_TIMEOUT_MS);
		})]);
		try {
			await this.connectionPromise;
		} finally {
			this.connectionPromise = null;
		}
	}
	async connect() {
		logger.debug(`Waiting for server at http://${RELAY_HOST}:${RELAY_PORT}...`);
		const maxAttempts = 5;
		for (let attempt = 0; attempt < maxAttempts; attempt++) try {
			await fetch(`http://${RELAY_HOST}:${RELAY_PORT}`, {
				method: "HEAD",
				signal: AbortSignal.timeout(2e3)
			});
			logger.debug("Server is available");
			break;
		} catch {
			if (attempt === maxAttempts - 1) throw new Error("Server not available");
			logger.debug(`Server not available, retrying... (attempt ${attempt + 1}/${maxAttempts})`);
			await sleep(1e3);
		}
		const identity = await getExtensionIdentity();
		const relayUrl = new URL(`ws://${RELAY_HOST}:${RELAY_PORT}/extension`);
		if (identity.browser) relayUrl.searchParams.set("browser", identity.browser);
		if (identity.email) relayUrl.searchParams.set("email", identity.email);
		if (identity.id) relayUrl.searchParams.set("id", identity.id);
		if (identity.installId) relayUrl.searchParams.set("installId", identity.installId);
		relayUrl.searchParams.set("v", "0.7.0");
		logger.debug("Creating WebSocket connection to:", relayUrl);
		const socket = new WebSocket(relayUrl.toString());
		await new Promise((resolve, reject) => {
			let settled = false;
			const timeout = setTimeout(() => {
				if (settled) return;
				settled = true;
				logger.debug("WebSocket connection TIMEOUT after 5 seconds");
				try {
					socket.close();
				} catch {}
				reject(/* @__PURE__ */ new Error("Connection timeout"));
			}, 5e3);
			socket.onopen = () => {
				if (settled) return;
				settled = true;
				logger.debug("WebSocket connected");
				clearTimeout(timeout);
				flushRecordingChunkBuffer(socket);
				resolve();
			};
			socket.onerror = (error) => {
				logger.debug("WebSocket error during connection:", error);
				if (settled) return;
				settled = true;
				clearTimeout(timeout);
				reject(/* @__PURE__ */ new Error("WebSocket connection failed"));
			};
			socket.onclose = (event) => {
				logger.debug("WebSocket closed during connection:", {
					code: event.code,
					reason: event.reason
				});
				if (settled) return;
				settled = true;
				clearTimeout(timeout);
				if (event.code === 4002 || event.reason === "Extension Already In Use") reject(/* @__PURE__ */ new Error("Extension Already In Use"));
				else reject(/* @__PURE__ */ new Error(`WebSocket closed: ${event.reason || event.code}`));
			};
		});
		this.ws = socket;
		this.ws.onmessage = async (event) => {
			let message;
			try {
				message = JSON.parse(event.data);
			} catch (error) {
				logger.debug("Error parsing message:", error);
				sendMessageToSocket(socket, { error: {
					code: -32700,
					message: `Error parsing message: ${error.message}`
				} });
				return;
			}
			if (message.method === "ping") {
				sendMessageToSocket(socket, { method: "pong" });
				return;
			}
			if (message.method === "setRecorderState") {
				setRecorderStateInAllTabs(!!message.params?.recording);
				return;
			}
			if (message.method === "createInitialTab") {
				try {
					logger.debug("Creating initial tab for Playwright client");
					const tab = await createTabInPreferredWindow({
						url: "about:blank",
						active: false
					});
					if (tab.id) {
						setTabConnecting(tab.id);
						const { targetInfo, sessionId } = await attachTab(tab.id, { skipAttachedEvent: true });
						logger.debug("Initial tab created and connected:", tab.id, "sessionId:", sessionId);
						sendMessageToSocket(socket, {
							id: message.id,
							result: {
								success: true,
								tabId: tab.id,
								sessionId,
								targetInfo
							}
						});
					} else throw new Error("Failed to create tab - no tab ID returned");
				} catch (error) {
					logger.debug("Failed to create initial tab:", error);
					sendMessageToSocket(socket, {
						id: message.id,
						error: error.message
					});
				}
				return;
			}
			if (message.method === "startRecording") {
				try {
					const result = await handleStartRecording(message.params);
					sendMessageToSocket(socket, {
						id: message.id,
						result
					});
				} catch (error) {
					logger.error("Failed to start recording:", error);
					sendMessageToSocket(socket, {
						id: message.id,
						result: {
							success: false,
							error: error.message
						}
					});
				}
				return;
			}
			if (message.method === "stopRecording") {
				try {
					const result = await handleStopRecording(message.params);
					sendMessageToSocket(socket, {
						id: message.id,
						result
					});
				} catch (error) {
					logger.error("Failed to stop recording:", error);
					sendMessageToSocket(socket, {
						id: message.id,
						result: {
							success: false,
							error: error.message
						}
					});
				}
				return;
			}
			if (message.method === "isRecording") {
				try {
					const result = await handleIsRecording(message.params);
					sendMessageToSocket(socket, {
						id: message.id,
						result
					});
				} catch (error) {
					logger.error("Failed to check recording status:", error);
					sendMessageToSocket(socket, {
						id: message.id,
						result: { isRecording: false }
					});
				}
				return;
			}
			if (message.method === "cancelRecording") {
				try {
					const result = await handleCancelRecording(message.params);
					sendMessageToSocket(socket, {
						id: message.id,
						result
					});
				} catch (error) {
					logger.error("Failed to cancel recording:", error);
					sendMessageToSocket(socket, {
						id: message.id,
						result: {
							success: false,
							error: error.message
						}
					});
				}
				return;
			}
			if (message.method === "ghost-browser") {
				const params = message.params;
				const result = await handleGhostBrowserCommand(params, chrome);
				if (!result.success) logger.error("Ghost Browser API error:", result.error);
				if (result.success && params.namespace === "ghostPublicAPI" && params.method === "openTab") {
					const tabId = result.result;
					if (tabId) {
						logger.debug("Auto-connecting Ghost Browser tab:", tabId);
						setTabConnecting(tabId);
						await sleep(100);
						await attachTab(tabId);
					}
				}
				sendMessageToSocket(socket, {
					id: message.id,
					result
				});
				return;
			}
			if (message.method === "browserRequest") {
				const params = message.params;
				const result = await managedGroups.handleBrowserRequest(params);
				sendMessageToSocket(socket, {
					id: message.id,
					result
				});
				return;
			}
			const response = { id: message.id };
			try {
				response.result = await handleCommand(message);
			} catch (error) {
				logger.debug("Error handling command:", error);
				response.error = error.message;
			}
			sendMessageToSocket(socket, response);
		};
		socket.onclose = (event) => {
			if (this.ws !== socket) {
				logger.debug("Ignoring close event from a replaced websocket:", event.reason, event.code);
				return;
			}
			this.handleClose(event.reason, event.code);
		};
		socket.onerror = (event) => {
			logger.debug("WebSocket error:", event);
		};
		managedGroups.handleWsConnected();
		logger.debug("Connection established");
	}
	handleClose(reason, code) {
		try {
			const mem = performance.memory;
			if (mem) {
				const formatMB = (b) => (b / 1024 / 1024).toFixed(2) + "MB";
				logger.warn(`DISCONNECT MEMORY: used=${formatMB(mem.usedJSHeapSize)} total=${formatMB(mem.totalJSHeapSize)} limit=${formatMB(mem.jsHeapSizeLimit)}`);
			}
		} catch {}
		logger.warn(`DISCONNECT: WS closed code=${code} reason=${reason || "none"} stack=${getCallStack()}`);
		managedGroups.handleWsDisconnected();
		const isExtensionReplaced = reason === "Extension Replaced" || code === 4001;
		const isExtensionInUse = reason === "Extension Already In Use" || code === 4002;
		this.preserveTabsOnDetach = !(isExtensionReplaced || isExtensionInUse);
		const { tabs } = store.getState();
		for (const [tabId] of tabs) detachDebuggerProgrammatically(tabId);
		childSessions.clear();
		this.ws = null;
		if (isExtensionReplaced) {
			logger.debug("Disconnected: another Playwriter extension connected (this one was idle)");
			store.setState({
				tabs: /* @__PURE__ */ new Map(),
				connectionState: "extension-replaced",
				errorText: "Another Playwriter extension took over the connection"
			});
			return;
		}
		if (isExtensionInUse) {
			logger.debug("Rejected: another Playwriter extension is actively in use");
			store.setState({
				tabs: /* @__PURE__ */ new Map(),
				connectionState: "extension-replaced",
				errorText: "Another Playwriter extension is actively in use"
			});
			return;
		}
		store.setState((state) => {
			const newTabs = new Map(state.tabs);
			for (const [tabId, tab] of newTabs) newTabs.set(tabId, {
				...tab,
				state: "connecting"
			});
			return {
				tabs: newTabs,
				connectionState: "idle",
				errorText: void 0
			};
		});
	}
	async maintainLoop() {
		while (true) {
			if (this.ws?.readyState === WebSocket.OPEN) {
				await sleep(1e3);
				continue;
			}
			if (store.getState().connectionState === "extension-replaced") {
				try {
					const token = await getRuntimeAuthToken();
					const data = await (await fetch(`http://${RELAY_HOST}:${RELAY_PORT}/extension/status`, {
						method: "GET",
						headers: buildRuntimeAuthHeaders(token),
						signal: AbortSignal.timeout(2e3)
					})).json();
					if (!data.connected) {
						store.setState({
							connectionState: "idle",
							errorText: void 0
						});
						logger.debug("Extension slot is free (connected:", data.connected, "activeTargets:", data.activeTargets, "), cleared error state");
					} else logger.debug("Extension slot still taken (activeTargets:", data.activeTargets, "), will retry...");
				} catch {
					logger.debug("Server not available, will retry...");
				}
				await sleep(3e3);
				continue;
			}
			const currentTabs = store.getState().tabs;
			if (Array.from(currentTabs.values()).some((t) => t.state === "connected")) store.setState((state) => {
				const newTabs = new Map(state.tabs);
				for (const [tabId, tab] of newTabs) if (tab.state === "connected") newTabs.set(tabId, {
					...tab,
					state: "connecting"
				});
				return { tabs: newTabs };
			});
			try {
				await this.ensureConnection();
				store.setState({ connectionState: "connected" });
				const tabsToReattach = Array.from(store.getState().tabs.entries()).filter(([tabId, tab]) => tab.state === "connecting" && !managedGroups.isManagedChromeTabId(tabId)).map(([tabId]) => tabId);
				for (const tabId of tabsToReattach) {
					const currentTab = store.getState().tabs.get(tabId);
					if (!currentTab || currentTab.state !== "connecting") {
						logger.debug("Skipping reattach, tab state changed:", tabId, currentTab?.state);
						continue;
					}
					try {
						await chrome.tabs.get(tabId);
						await attachTab(tabId);
						logger.debug("Successfully re-attached tab:", tabId);
					} catch (error) {
						logger.debug("Failed to re-attach tab:", tabId, error.message);
						store.setState((state) => {
							const newTabs = new Map(state.tabs);
							newTabs.delete(tabId);
							return { tabs: newTabs };
						});
					}
				}
				this.preserveTabsOnDetach = false;
			} catch (error) {
				logger.debug("Connection attempt failed:", error.message);
				if (error.message === "Extension Already In Use") store.setState({
					connectionState: "extension-replaced",
					errorText: "Another Playwriter extension is actively in use"
				});
				else store.setState({ connectionState: "idle" });
			}
			await sleep(3e3);
		}
	}
};
var connectionManager = new ConnectionManager();
var store = createStore(() => ({
	tabs: /* @__PURE__ */ new Map(),
	connectionState: "idle",
	currentTabId: void 0,
	preferredWindowId: void 0,
	errorText: void 0
}));
globalThis.toggleExtensionForActiveTab = toggleExtensionForActiveTab;
globalThis.disconnectEverything = disconnectEverything;
globalThis.getExtensionState = () => store.getState();
var MAX_LOG_STRING_LENGTH = 2e3;
function truncateLogString(value) {
	if (value.length <= MAX_LOG_STRING_LENGTH) return value;
	return `${value.slice(0, MAX_LOG_STRING_LENGTH)}…[truncated ${value.length - MAX_LOG_STRING_LENGTH} chars]`;
}
function safeSerialize(arg) {
	if (arg === void 0) return "undefined";
	if (arg === null) return "null";
	if (typeof arg === "function") return `[Function: ${arg.name || "anonymous"}]`;
	if (typeof arg === "symbol") return String(arg);
	if (typeof arg === "string") return truncateLogString(arg);
	if (arg instanceof Error) return truncateLogString(arg.stack || arg.message || String(arg));
	if (typeof arg === "object") try {
		const seen = /* @__PURE__ */ new WeakSet();
		return truncateLogString(JSON.stringify(arg, (key, value) => {
			if (typeof value === "object" && value !== null) {
				if (seen.has(value)) return "[Circular]";
				seen.add(value);
				if (value instanceof Map) return {
					dataType: "Map",
					value: Array.from(value.entries())
				};
				if (value instanceof Set) return {
					dataType: "Set",
					value: Array.from(value.values())
				};
			}
			return value;
		}));
	} catch {
		return truncateLogString(String(arg));
	}
	return truncateLogString(String(arg));
}
function sendLog(level, args) {
	sendMessage({
		method: "log",
		params: {
			level,
			args: args.map(safeSerialize)
		}
	});
}
var logger = {
	log: (...args) => {
		console.log(...args);
		sendLog("log", args);
	},
	debug: (...args) => {
		console.debug(...args);
		sendLog("debug", args);
	},
	info: (...args) => {
		console.info(...args);
		sendLog("info", args);
	},
	warn: (...args) => {
		console.warn(...args);
		sendLog("warn", args);
	},
	error: (...args) => {
		console.error(...args);
		sendLog("error", args);
	}
};
function getCallStack() {
	return ((/* @__PURE__ */ new Error()).stack || "").split("\n").slice(2, 6).join(" <- ").replace(/\s+/g, " ");
}
self.addEventListener("error", (event) => {
	const stack = event.error?.stack || `${event.message} at ${event.filename}:${event.lineno}:${event.colno}`;
	logger.error("Uncaught error:", stack);
});
self.addEventListener("unhandledrejection", (event) => {
	const reason = event.reason;
	const stack = reason?.stack || String(reason);
	logger.error("Unhandled promise rejection:", stack);
});
var messageCount = 0;
function sendMessage(message) {
	if (connectionManager.ws?.readyState === WebSocket.OPEN) try {
		connectionManager.ws.send(JSON.stringify(message));
		if (++messageCount % 100 === 0) checkMemory();
	} catch (error) {
		console.debug("ERROR sending message:", error, "message type:", message.method || "response");
	}
}
/** Sends a response on the socket a request arrived on; drops it when closed. */
function sendMessageToSocket(socket, message) {
	if (!socket || socket.readyState !== WebSocket.OPEN) {
		logger.debug("Dropping response: the request websocket is no longer open");
		return;
	}
	try {
		socket.send(JSON.stringify(message));
	} catch (error) {
		logger.debug("Error sending response on the request socket:", error);
	}
}
async function getPreferredWindowId() {
	const { preferredWindowId, currentTabId } = store.getState();
	if (preferredWindowId !== void 0) try {
		await chrome.windows.get(preferredWindowId);
		return preferredWindowId;
	} catch {
		store.setState({ preferredWindowId: void 0 });
	}
	if (currentTabId !== void 0) try {
		const tab = await chrome.tabs.get(currentTabId);
		if (tab.windowId !== void 0) return tab.windowId;
	} catch {}
	try {
		return (await chrome.windows.getLastFocused({ populate: false })).id;
	} catch {
		return;
	}
}
async function createTabInPreferredWindow(options) {
	const windowId = await getPreferredWindowId();
	const createProperties = {
		url: options.url,
		active: options.active,
		...windowId !== void 0 ? { windowId } : {}
	};
	try {
		return await chrome.tabs.create(createProperties);
	} catch (error) {
		logger.debug("Could not create tab in preferred window, falling back:", error.message);
		return await chrome.tabs.create({
			url: options.url,
			active: options.active
		});
	}
}
async function syncTabGroup() {
	try {
		await managedGroups.initialize();
		const { connectionState } = store.getState();
		const isRelayConnected = connectionState === "connected";
		const managedChromeGroupIds = new Set(managedGroups.getManagedChromeGroupIds());
		const connectedTabIds = Array.from(store.getState().tabs.entries()).filter(([tabId, info]) => {
			if (managedGroups.isManagedChromeTabId(tabId)) return false;
			return info.state === "connected" || info.state === "connecting" && isRelayConnected;
		}).map(([tabId]) => tabId);
		const existingGroups = (await chrome.tabGroups.query({ title: TAB_GROUP_TITLE })).filter((group) => {
			return !managedChromeGroupIds.has(group.id);
		});
		if (connectedTabIds.length === 0) {
			for (const group of existingGroups) {
				const tabIdsToUngroup = (await chrome.tabs.query({ groupId: group.id })).map((t) => t.id).filter(isTruthy);
				if (tabIdsToUngroup.length > 0) await chrome.tabs.ungroup(tabIdsToUngroup);
				logger.debug("Cleared playwriter group:", group.id);
			}
			return;
		}
		let groupId = existingGroups[0]?.id;
		if (existingGroups.length > 1) {
			const [keep, ...duplicates] = existingGroups;
			groupId = keep.id;
			for (const group of duplicates) {
				const tabIdsToUngroup = (await chrome.tabs.query({ groupId: group.id })).map((t) => t.id).filter(isTruthy);
				if (tabIdsToUngroup.length > 0) await chrome.tabs.ungroup(tabIdsToUngroup);
				logger.debug("Removed duplicate playwriter group:", group.id);
			}
		}
		const tabsInGroup = (await chrome.tabs.query({})).filter((t) => t.groupId === groupId && t.id !== void 0);
		const tabIdsInGroup = new Set(tabsInGroup.map((t) => t.id));
		const tabsToAdd = connectedTabIds.filter((id) => !tabIdsInGroup.has(id));
		const tabsToRemove = Array.from(tabIdsInGroup).filter((id) => !connectedTabIds.includes(id));
		if (tabsToRemove.length > 0) try {
			await chrome.tabs.ungroup(tabsToRemove);
			logger.debug("Removed tabs from group:", tabsToRemove);
		} catch (e) {
			logger.debug("Failed to ungroup tabs:", tabsToRemove, e.message);
		}
		if (tabsToAdd.length > 0) if (groupId === void 0) {
			const newGroupId = await chrome.tabs.group({ tabIds: tabsToAdd });
			await chrome.tabGroups.update(newGroupId, {
				title: TAB_GROUP_TITLE,
				color: TAB_GROUP_COLOR
			});
			logger.debug("Created tab group:", newGroupId, "with tabs:", tabsToAdd);
		} else {
			await chrome.tabs.group({
				tabIds: tabsToAdd,
				groupId
			});
			await chrome.tabGroups.update(groupId, {
				title: TAB_GROUP_TITLE,
				color: TAB_GROUP_COLOR
			});
			logger.debug("Added tabs to existing group:", tabsToAdd);
		}
		else if (groupId !== void 0) await chrome.tabGroups.update(groupId, {
			title: TAB_GROUP_TITLE,
			color: TAB_GROUP_COLOR
		});
	} catch (error) {
		logger.debug("Failed to sync tab group:", error.message);
	}
}
function getTabBySessionId(sessionId) {
	for (const [tabId, tab] of store.getState().tabs) if (tab.sessionId === sessionId) return {
		tabId,
		tab
	};
}
function getTabByTargetId(targetId) {
	for (const [tabId, tab] of store.getState().tabs) if (tab.targetId === targetId) return {
		tabId,
		tab
	};
}
function emitChildDetachesForTab(tabId) {
	Array.from(childSessions.entries()).filter(([_, parentTab]) => parentTab.tabId === tabId).forEach(([childSessionId, parentTab]) => {
		sendMessage({
			method: "forwardCDPEvent",
			params: {
				method: "Target.detachedFromTarget",
				params: parentTab.targetId ? {
					sessionId: childSessionId,
					targetId: parentTab.targetId
				} : { sessionId: childSessionId }
			}
		});
		logger.debug("Cleaning up child session:", childSessionId, "for tab:", tabId);
		childSessions.delete(childSessionId);
	});
}
function getTabForCommand(msg) {
	const sessionId = msg.params.sessionId;
	if (sessionId) {
		const found = getTabBySessionId(sessionId);
		if (found) return found;
		const child = childSessions.get(sessionId);
		if (child) {
			const tab = store.getState().tabs.get(child.tabId);
			if (tab) return {
				tabId: child.tabId,
				tab
			};
		}
	}
	const paramsSessionId = msg.params.params && "sessionId" in msg.params.params && typeof msg.params.params.sessionId === "string" ? msg.params.params.sessionId : void 0;
	if (paramsSessionId) {
		const found = getTabBySessionId(paramsSessionId);
		if (found) return found;
		const child = childSessions.get(paramsSessionId);
		if (child) {
			const tab = store.getState().tabs.get(child.tabId);
			if (tab) return {
				tabId: child.tabId,
				tab
			};
		}
	}
	const targetId = msg.params.params && "targetId" in msg.params.params && typeof msg.params.params.targetId === "string" ? msg.params.params.targetId : void 0;
	if (targetId) return getTabByTargetId(targetId);
}
async function handleCommand(msg) {
	if (msg.method !== "forwardCDPCommand") return;
	const resolved = getTabForCommand(msg);
	let targetTabId = resolved?.tabId;
	let targetTab = resolved?.tab;
	const debuggee = targetTabId ? { tabId: targetTabId } : void 0;
	if (msg.params.method === "Target.setAutoAttach" && !msg.params.sessionId) {
		const params = msg.params.params;
		if (!params) return {};
		autoAttachParams = params;
		const connectedTabIds = Array.from(store.getState().tabs.entries()).filter(([_, info]) => info.state === "connected").map(([tabId]) => tabId);
		await Promise.all(connectedTabIds.map(async (tabId) => {
			try {
				await sendCommandWithTimeout({ tabId }, "Target.setAutoAttach", params, 1e4);
			} catch (error) {
				logger.debug("Failed to set auto-attach for tab:", tabId, error);
			}
		}));
		return {};
	}
	switch (msg.params.method) {
		case "Runtime.enable": {
			if (!debuggee) throw new Error(`No debuggee found for Runtime.enable (sessionId: ${msg.params.sessionId})`);
			const runtimeSession = {
				...debuggee,
				sessionId: msg.params.sessionId !== targetTab?.sessionId ? msg.params.sessionId : void 0
			};
			try {
				await sendCommandWithTimeout(runtimeSession, "Runtime.disable", void 0, 1e4);
				await sleep(50);
			} catch (e) {
				logger.debug("Error disabling Runtime (ignoring):", e);
			}
			return await sendCommandWithTimeout(runtimeSession, "Runtime.enable", msg.params.params, 1e4);
		}
		case "Target.createTarget": {
			const url = msg.params.params?.url || "about:blank";
			logger.debug("Creating new tab with URL:", url);
			const tab = await createTabInPreferredWindow({
				url,
				active: false
			});
			if (!tab.id) throw new Error("Failed to create tab");
			setTabConnecting(tab.id);
			logger.debug("Created tab:", tab.id, "waiting for it to load...");
			await sleep(100);
			const { targetInfo } = await attachTab(tab.id);
			return { targetId: targetInfo.targetId };
		}
		case "Target.closeTarget":
			if (!targetTabId) {
				logger.log(`Target not found: ${msg.params.params?.targetId}`);
				return { success: false };
			}
			await chrome.tabs.remove(targetTabId);
			return { success: true };
	}
	if (!debuggee || !targetTab) {
		if (msg.params.method === "Target.detachFromTarget") return {};
		throw new Error(`No tab found for method ${msg.params.method} sessionId: ${msg.params.sessionId} params: ${JSON.stringify(msg.params.params || null)}`);
	}
	logger.debug("CDP command:", msg.params.method, "for tab:", targetTabId);
	const debuggerSession = {
		...debuggee,
		sessionId: msg.params.sessionId !== targetTab.sessionId ? msg.params.sessionId : void 0
	};
	const timeout = FAST_CDP_COMMAND_TIMEOUT_MS.get(msg.params.method);
	if (timeout) return await sendCommandWithTimeout(debuggerSession, msg.params.method, msg.params.params, timeout);
	return await chrome.debugger.sendCommand(debuggerSession, msg.params.method, msg.params.params);
}
var DROPPED_CDP_EVENTS = new Set(["Network.dataReceived", "Network.resourceChangedPriority"]);
function onDebuggerEvent(source, method, params) {
	if (DROPPED_CDP_EVENTS.has(method)) return;
	const tab = source.tabId ? store.getState().tabs.get(source.tabId) : void 0;
	if (!tab) return;
	logger.debug("Forwarding CDP event:", method, "from tab:", source.tabId);
	if (method === "Target.attachedToTarget" && params?.sessionId) {
		const targetUrl = params.targetInfo?.url;
		if (isRestrictedUrl(targetUrl)) {
			logger.debug("Ignoring restricted child target:", targetUrl, "sessionId:", params.sessionId, "for tab:", source.tabId);
			if (source.tabId) chrome.debugger.sendCommand({ tabId: source.tabId }, "Target.detachFromTarget", { sessionId: params.sessionId }).catch((e) => {
				logger.debug("Failed to detach restricted child target (expected):", e);
			});
			return;
		}
		logger.debug("Child target attached:", params.sessionId, "for tab:", source.tabId);
		const targetId = params.targetInfo?.targetId;
		childSessions.set(params.sessionId, {
			tabId: source.tabId,
			targetId
		});
	}
	if (method === "Target.detachedFromTarget" && params?.sessionId) {
		const mainTab = getTabBySessionId(params.sessionId);
		if (mainTab) {
			logger.debug("Main tab detached via CDP event:", mainTab.tabId, "sessionId:", params.sessionId);
			store.setState((state) => {
				const newTabs = new Map(state.tabs);
				newTabs.delete(mainTab.tabId);
				return { tabs: newTabs };
			});
			emitChildDetachesForTab(mainTab.tabId);
		} else {
			logger.debug("Child target detached:", params.sessionId);
			childSessions.delete(params.sessionId);
		}
	}
	sendMessage({
		method: "forwardCDPEvent",
		params: {
			sessionId: source.sessionId || tab.sessionId,
			method,
			params
		}
	});
}
var programmaticDetachUntil = /* @__PURE__ */ new Map();
function detachDebuggerProgrammatically(tabId) {
	programmaticDetachUntil.set(tabId, Date.now() + 3e3);
	chrome.debugger.detach({ tabId }).catch((err) => {
		logger.debug("Error detaching from tab:", tabId, err.message);
	});
}
function consumeProgrammaticDetach(tabId) {
	const until = programmaticDetachUntil.get(tabId);
	if (until === void 0) return false;
	programmaticDetachUntil.delete(tabId);
	return until > Date.now();
}
function onDebuggerDetach(source, reason) {
	const tabId = source.tabId;
	if (!tabId) {
		logger.debug("Ignoring debugger detach event without a tab id:", reason);
		return;
	}
	const detachTabFromPlaywright = (detachedTabId, tab) => {
		sendMessage({
			method: "forwardCDPEvent",
			params: {
				method: "Target.detachedFromTarget",
				params: {
					sessionId: tab.sessionId,
					targetId: tab.targetId
				}
			}
		});
		emitChildDetachesForTab(detachedTabId);
	};
	if (reason === chrome.debugger.DetachReason.CANCELED_BY_USER) {
		programmaticDetachUntil.delete(tabId);
		logger.warn(`DISCONNECT: user canceled automation in Chrome (tabId=${tabId})`);
		managedGroups.handleDebuggerDetached(tabId, reason, { userCanceledAll: true });
		for (const [detachedTabId, tab] of store.getState().tabs.entries()) detachTabFromPlaywright(detachedTabId, tab);
		store.setState({
			tabs: /* @__PURE__ */ new Map(),
			connectionState: "idle",
			errorText: void 0
		});
		return;
	}
	if (consumeProgrammaticDetach(tabId)) {
		logger.debug("Ignoring debugger detach we requested ourselves:", tabId, reason);
		return;
	}
	if (connectionManager.preserveTabsOnDetach) {
		logger.debug("Ignoring debugger detach during relay reconnect:", tabId, reason);
		return;
	}
	if (!store.getState().tabs.has(tabId)) {
		logger.debug("Ignoring debugger detach event for untracked tab:", tabId);
		return;
	}
	managedGroups.handleDebuggerDetached(tabId, reason);
	logger.warn(`DISCONNECT: onDebuggerDetach tabId=${tabId} reason=${reason}`);
	const tab = store.getState().tabs.get(tabId);
	if (tab) detachTabFromPlaywright(tabId, tab);
	store.setState((state) => {
		const newTabs = new Map(state.tabs);
		newTabs.delete(tabId);
		return { tabs: newTabs };
	});
}
async function removeRestrictedIframes(tabId) {
	try {
		const totalRemoved = (await chrome.scripting.executeScript({
			target: {
				tabId,
				allFrames: true
			},
			func: (ownExtId) => {
				const queue = [document];
				const visited = new Set([document]);
				let removed = 0;
				while (queue.length > 0) {
					const root = queue.shift();
					if (!root) continue;
					root.querySelectorAll("iframe").forEach((iframe) => {
						const src = iframe.src || iframe.getAttribute("src") || "";
						if (!src.startsWith("chrome-extension://")) return;
						if (src.replace("chrome-extension://", "").split("/")[0] === ownExtId) return;
						iframe.remove();
						removed++;
					});
					root.querySelectorAll("*").forEach((el) => {
						const shadow = el.shadowRoot;
						if (shadow && !visited.has(shadow)) {
							visited.add(shadow);
							queue.push(shadow);
						}
					});
				}
				return removed;
			},
			args: [chrome.runtime.id]
		})).reduce((sum, r) => sum + (r.result ?? 0), 0);
		if (totalRemoved > 0) logger.debug(`Removed ${totalRemoved} restricted chrome-extension:// iframe(s) from tab:`, tabId);
		return totalRemoved;
	} catch (e) {
		logger.debug("Could not remove restricted iframes (expected on some pages):", e.message);
		return 0;
	}
}
async function attachTab(tabId, { skipAttachedEvent = false } = {}) {
	const debuggee = { tabId };
	let debuggerAttached = false;
	try {
		logger.debug("Attaching debugger to tab:", tabId);
		const maxAttachAttempts = 3;
		for (let attempt = 1; attempt <= maxAttachAttempts; attempt++) try {
			await chrome.debugger.attach(debuggee, "1.3");
			break;
		} catch (attachError) {
			const msg = attachError.message ?? "";
			if (!(msg.includes("chrome-extension://") || msg.includes("different extension")) || attempt === maxAttachAttempts) throw attachError;
			logger.debug(`Debugger attach blocked by chrome-extension:// iframe (attempt ${attempt}/${maxAttachAttempts}), removing and retrying:`, tabId);
			await removeRestrictedIframes(tabId);
			await sleep(50);
		}
		debuggerAttached = true;
		logger.debug("Debugger attached successfully to tab:", tabId);
		await chrome.debugger.sendCommand(debuggee, "Page.enable");
		if (autoAttachParams) try {
			await chrome.debugger.sendCommand(debuggee, "Target.setAutoAttach", autoAttachParams);
		} catch (error) {
			logger.debug("Failed to apply auto-attach for tab:", tabId, error);
		}
		const contextMenuScript = js`
      document.addEventListener('contextmenu', (e) => {
        window.__playwriter_lastRightClicked = e.target;
      }, true);
    `;
		await chrome.debugger.sendCommand(debuggee, "Page.addScriptToEvaluateOnNewDocument", { source: contextMenuScript });
		await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", { expression: contextMenuScript });
		try {
			await chrome.debugger.sendCommand(debuggee, "Page.addScriptToEvaluateOnNewDocument", { source: ghost_cursor_client_default });
			await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", { expression: ghost_cursor_client_default });
		} catch (err) {
			logger.debug("Could not inject ghost cursor (restricted page):", err.message);
		}
		const targetInfo = (await chrome.debugger.sendCommand(debuggee, "Target.getTargetInfo")).targetInfo;
		if (!targetInfo.url || targetInfo.url === "" || targetInfo.url === ":") logger.error("WARNING: Target.attachedToTarget will be sent with empty URL! tabId:", tabId, "targetInfo:", JSON.stringify(targetInfo));
		const attachOrder = nextSessionId;
		const sessionId = `pw-tab-${tabSessionScope}-${nextSessionId++}`;
		store.setState((state) => {
			const newTabs = new Map(state.tabs);
			newTabs.set(tabId, {
				sessionId,
				targetId: targetInfo.targetId,
				state: "connected",
				attachOrder
			});
			return {
				tabs: newTabs,
				connectionState: "connected",
				errorText: void 0
			};
		});
		if (!skipAttachedEvent) sendMessage({
			method: "forwardCDPEvent",
			params: {
				method: "Target.attachedToTarget",
				params: {
					sessionId,
					targetInfo: {
						...targetInfo,
						attached: true
					},
					waitingForDebugger: false
				}
			}
		});
		logger.debug("Tab attached successfully:", tabId, "sessionId:", sessionId, "targetId:", targetInfo.targetId, "url:", targetInfo.url, "skipAttachedEvent:", skipAttachedEvent);
		chrome.scripting.executeScript({
			target: {
				tabId,
				allFrames: false
			},
			world: "MAIN",
			func: initPlaywriterToolbar
		}).then(() => {
			injectRecorderCallbacks(tabId);
		}).catch((err) => {
			logger.debug("Could not inject toolbar (restricted page):", err.message);
		});
		return {
			targetInfo,
			sessionId
		};
	} catch (error) {
		if (debuggerAttached) {
			logger.debug("Cleaning up debugger after partial attach failure:", tabId);
			detachDebuggerProgrammatically(tabId);
		}
		throw error;
	}
}
function detachTab(tabId, shouldDetachDebugger) {
	const tab = store.getState().tabs.get(tabId);
	if (!tab) {
		logger.debug("detachTab: tab not found in map:", tabId);
		return;
	}
	cleanupRecordingForTab(tabId);
	chrome.scripting.executeScript({
		target: { tabId },
		world: "MAIN",
		func: () => {
			window.__playwriterToolbarDestroy?.();
		}
	}).catch(() => {});
	chrome.scripting.executeScript({
		target: { tabId },
		world: "MAIN",
		func: () => {
			globalThis.__playwriterGhostCursor?.disable?.();
		}
	}).catch(() => {});
	logger.warn(`DISCONNECT: detachTab tabId=${tabId} shouldDetach=${shouldDetachDebugger} stack=${getCallStack()}`);
	if (tab.sessionId && tab.targetId) sendMessage({
		method: "forwardCDPEvent",
		params: {
			method: "Target.detachedFromTarget",
			params: {
				sessionId: tab.sessionId,
				targetId: tab.targetId
			}
		}
	});
	store.setState((state) => {
		const newTabs = new Map(state.tabs);
		newTabs.delete(tabId);
		return { tabs: newTabs };
	});
	emitChildDetachesForTab(tabId);
	if (shouldDetachDebugger) detachDebuggerProgrammatically(tabId);
}
var toolbarRecordingId = null;
var toolbarStartInFlight = false;
function injectRecorderCallbacks(tabId) {
	chrome.scripting.executeScript({
		target: {
			tabId,
			allFrames: false
		},
		world: "ISOLATED",
		func: () => {
			if (window.__playwriterRecorderBridge) return;
			window.__playwriterRecorderBridge = true;
			window.addEventListener("message", (event) => {
				if (event.source !== window) return;
				if (event.data?.__playwriter === "recorder_start") chrome.runtime.sendMessage({ action: "actionRecorderStart" });
				if (event.data?.__playwriter === "recorder_stop") chrome.runtime.sendMessage({ action: "actionRecorderStop" });
			});
		}
	}).then(() => {
		return chrome.scripting.executeScript({
			target: {
				tabId,
				allFrames: false
			},
			world: "MAIN",
			func: (recording) => {
				window.__playwriterToolbarStartRecording = () => {
					window.postMessage({ __playwriter: "recorder_start" }, "*");
				};
				window.__playwriterToolbarStopRecording = () => {
					window.postMessage({ __playwriter: "recorder_stop" }, "*");
				};
				window.__playwriterToolbarSetRecording?.(recording);
			},
			args: [toolbarRecordingId !== null]
		});
	}).catch(() => {});
}
function setRecorderStateInTab(tabId, recording) {
	chrome.scripting.executeScript({
		target: {
			tabId,
			allFrames: false
		},
		world: "MAIN",
		func: (rec) => {
			window.__playwriterToolbarSetRecording?.(rec);
		},
		args: [recording]
	}).catch(() => {});
}
function setRecorderStateInAllTabs(recording) {
	const { tabs } = store.getState();
	for (const [tabId, tab] of tabs) {
		if (tab.state !== "connected") continue;
		setRecorderStateInTab(tabId, recording);
	}
}
async function connectTab(tabId) {
	try {
		logger.debug(`Starting connection to tab ${tabId}`);
		setTabConnecting(tabId);
		await connectionManager.ensureConnection();
		await attachTab(tabId);
		logger.debug(`Successfully connected to tab ${tabId}`);
	} catch (error) {
		logger.debug(`Failed to connect to tab ${tabId}:`, error);
		const isExtensionInUse = error.message === "Extension Already In Use" || error.message === "Another Playwriter extension is already connected";
		const isWsError = error.message === "Server not available" || error.message === "Connection timeout" || error.message.startsWith("WebSocket");
		if (isExtensionInUse) {
			logger.debug(`Another extension is in use, entering polling mode`);
			store.setState((state) => {
				const newTabs = new Map(state.tabs);
				newTabs.delete(tabId);
				return {
					tabs: newTabs,
					connectionState: "extension-replaced",
					errorText: "Another Playwriter extension is actively in use"
				};
			});
		} else if (isWsError) logger.debug(`WS connection failed, keeping tab ${tabId} in connecting state for retry`);
		else {
			let tabStillExists = true;
			try {
				await chrome.tabs.get(tabId);
			} catch {
				tabStillExists = false;
			}
			if (!tabStillExists) {
				logger.debug(`Tab ${tabId} was closed during connect, dropping error state`);
				store.setState((state) => {
					const newTabs = new Map(state.tabs);
					newTabs.delete(tabId);
					return { tabs: newTabs };
				});
				return;
			}
			if (!store.getState().tabs.has(tabId)) {
				logger.debug(`Tab ${tabId} was detached during connect, dropping error state`);
				return;
			}
			store.setState((state) => {
				const newTabs = new Map(state.tabs);
				newTabs.set(tabId, {
					state: "error",
					errorText: `Error: ${error.message}`
				});
				return { tabs: newTabs };
			});
		}
	}
}
function setTabConnecting(tabId) {
	store.setState((state) => {
		const newTabs = new Map(state.tabs);
		const existing = newTabs.get(tabId);
		newTabs.set(tabId, {
			...existing,
			state: "connecting"
		});
		return { tabs: newTabs };
	});
}
async function disconnectTab(tabId) {
	logger.debug(`Disconnecting tab ${tabId}`);
	const { tabs } = store.getState();
	if (!tabs.has(tabId)) {
		logger.debug("Tab not in tabs map, ignoring disconnect");
		return;
	}
	detachTab(tabId, true);
}
async function toggleExtensionForActiveTab() {
	const tab = (await chrome.tabs.query({
		active: true,
		currentWindow: true
	}))[0];
	if (!tab?.id) throw new Error("No active tab found");
	await onActionClicked(tab);
	await new Promise((resolve) => {
		const check = () => {
			if (store.getState().tabs.get(tab.id)?.state === "connecting") {
				setTimeout(check, 100);
				return;
			}
			resolve();
		};
		check();
	});
	const state = store.getState();
	return {
		isConnected: state.tabs.has(tab.id) && state.tabs.get(tab.id)?.state === "connected",
		state
	};
}
async function disconnectEverything() {
	tabGroupQueue = tabGroupQueue.then(async () => {
		const { tabs } = store.getState();
		for (const tabId of tabs.keys()) await disconnectTab(tabId);
	});
	await tabGroupQueue;
	await managedGroups.releaseAllChromeTabs("disconnect-everything");
}
async function resetDebugger() {
	let targets = await chrome.debugger.getTargets();
	targets = targets.filter((x) => x.tabId && x.attached);
	logger.log(`found ${targets.length} existing debugger targets. detaching them before background script starts`);
	for (const target of targets) {
		const tabId = target.tabId;
		if (tabId === void 0) continue;
		programmaticDetachUntil.set(tabId, Date.now() + 3e3);
		await chrome.debugger.detach({ tabId });
	}
}
function isRestrictedUrl(url) {
	return isRestrictedExtensionTargetUrl({
		url,
		ownExtensionId: chrome.runtime.id
	});
}
var managedGroups = new ManagedGroups({
	getProfileId: getInstallId,
	attachTab,
	detachManagedTab: (tabId) => {
		detachTab(tabId, true);
	},
	sendMessage,
	logger,
	getPreferredWindowId,
	isRestrictedUrl
});
var icons = {
	connected: {
		path: {
			"16": "/icons/icon-green-16.png",
			"32": "/icons/icon-green-32.png",
			"48": "/icons/icon-green-48.png",
			"128": "/icons/icon-green-128.png"
		},
		title: "Connected - Click to disconnect",
		badgeText: "",
		badgeColor: [
			64,
			64,
			64,
			255
		]
	},
	connecting: {
		path: {
			"16": "/icons/icon-gray-16.png",
			"32": "/icons/icon-gray-32.png",
			"48": "/icons/icon-gray-48.png",
			"128": "/icons/icon-gray-128.png"
		},
		title: "Waiting for MCP WS server...",
		badgeText: "...",
		badgeColor: [
			64,
			64,
			64,
			255
		]
	},
	idle: {
		path: {
			"16": "/icons/icon-black-16.png",
			"32": "/icons/icon-black-32.png",
			"48": "/icons/icon-black-48.png",
			"128": "/icons/icon-black-128.png"
		},
		title: "Click to attach debugger",
		badgeText: "",
		badgeColor: [
			64,
			64,
			64,
			255
		]
	},
	restricted: {
		path: {
			"16": "/icons/icon-gray-16.png",
			"32": "/icons/icon-gray-32.png",
			"48": "/icons/icon-gray-48.png",
			"128": "/icons/icon-gray-128.png"
		},
		title: "Cannot attach to this page",
		badgeText: "",
		badgeColor: [
			64,
			64,
			64,
			255
		]
	},
	extensionReplaced: {
		path: {
			"16": "/icons/icon-gray-16.png",
			"32": "/icons/icon-gray-32.png",
			"48": "/icons/icon-gray-48.png",
			"128": "/icons/icon-gray-128.png"
		},
		title: "Another Playwriter extension connected - Click to retry",
		badgeText: "!",
		badgeColor: [
			220,
			38,
			38,
			255
		]
	},
	tabError: {
		path: {
			"16": "/icons/icon-gray-16.png",
			"32": "/icons/icon-gray-32.png",
			"48": "/icons/icon-gray-48.png",
			"128": "/icons/icon-gray-128.png"
		},
		title: "Error",
		badgeText: "!",
		badgeColor: [
			220,
			38,
			38,
			255
		]
	}
};
async function updateIcons() {
	const { connectionState, tabs, errorText } = store.getState();
	const connectedCount = Array.from(tabs.values()).filter((t) => t.state === "connected").length;
	const allTabs = await chrome.tabs.query({});
	const tabUrlMap = new Map(allTabs.map((tab) => [tab.id, tab.url]));
	const allTabIds = [void 0, ...allTabs.map((tab) => tab.id).filter(isTruthy)];
	for (const tabId of allTabIds) {
		const tabInfo = tabId !== void 0 ? tabs.get(tabId) : void 0;
		const tabUrl = tabId !== void 0 ? tabUrlMap.get(tabId) : void 0;
		const iconConfig = (() => {
			if (connectionState === "extension-replaced") return icons.extensionReplaced;
			if (tabId !== void 0 && isRestrictedUrl(tabUrl)) return icons.restricted;
			if (tabInfo?.state === "error") return icons.tabError;
			if (tabInfo?.state === "connecting") return icons.connecting;
			if (tabInfo?.state === "connected") return icons.connected;
			return icons.idle;
		})();
		const title = (() => {
			if (connectionState === "extension-replaced" && errorText) return errorText;
			if (tabInfo?.errorText) return tabInfo.errorText;
			return iconConfig.title;
		})();
		const badgeText = (() => {
			if (iconConfig === icons.connected || iconConfig === icons.idle || iconConfig === icons.restricted) return connectedCount > 0 ? String(connectedCount) : "";
			return iconConfig.badgeText;
		})();
		chrome.action.setIcon({
			tabId,
			path: iconConfig.path
		});
		chrome.action.setTitle({
			tabId,
			title
		});
		if (iconConfig.badgeColor) chrome.action.setBadgeBackgroundColor({
			tabId,
			color: iconConfig.badgeColor
		});
		chrome.action.setBadgeText({
			tabId,
			text: badgeText
		});
	}
}
async function onTabRemoved(tabId) {
	popupSourceTabMap.delete(tabId);
	managedGroups.handleChromeTabRemoved(tabId);
	const { tabs } = store.getState();
	if (!tabs.has(tabId)) return;
	logger.debug(`Connected tab ${tabId} was closed, disconnecting`);
	await disconnectTab(tabId);
}
async function onTabActivated(activeInfo) {
	store.setState({
		currentTabId: activeInfo.tabId,
		preferredWindowId: activeInfo.windowId
	});
}
var TUTORIAL_PAGE_PATH = "src/tutorial.html";
function shouldOpenTutorialPage() {
	return false;
}
async function openTutorialPage() {
	try {
		const baseUrl = chrome.runtime.getURL(TUTORIAL_PAGE_PATH);
		const existing = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(baseUrl));
		if (existing?.id) {
			await chrome.tabs.update(existing.id, { active: true });
			if (existing.windowId !== void 0) await chrome.windows.update(existing.windowId, { focused: true });
			return;
		}
		await chrome.tabs.create({ url: TUTORIAL_PAGE_PATH });
	} catch (e) {
		logger.debug("Failed to open tutorial page:", e);
	}
}
async function onActionClicked(tab) {
	if (shouldOpenTutorialPage()) openTutorialPage();
	if (!tab.id) {
		logger.debug("No tab ID available");
		return;
	}
	if (tab.windowId !== void 0) store.setState({
		currentTabId: tab.id,
		preferredWindowId: tab.windowId
	});
	await managedGroups.initialize();
	const managedTab = managedGroups.findManagedTabByChromeTabId(tab.id);
	if (managedTab) {
		if (managedTab.state === "ready") {
			logger.debug("Icon click on managed tab, releasing control:", tab.id);
			await managedGroups.releaseChromeTab(tab.id, "icon-click-cancel-control");
			return;
		}
		if (managedTab.state === "disconnected") {
			logger.debug("Icon click on disconnected managed tab, restoring attachment:", tab.id);
			await managedGroups.restoreChromeTab(tab.id);
			return;
		}
		return;
	}
	if (isRestrictedUrl(tab.url)) {
		logger.debug("Cannot attach to restricted URL:", tab.url);
		return;
	}
	const { tabs, connectionState } = store.getState();
	const tabInfo = tabs.get(tab.id);
	if (connectionState === "extension-replaced") {
		logger.debug("Clearing extension-replaced state, attempting to reconnect");
		store.setState({
			connectionState: "idle",
			errorText: void 0
		});
		await connectTab(tab.id);
		return;
	}
	if (tabInfo?.state === "error") {
		logger.debug("Tab has error - disconnecting to clear state");
		await disconnectTab(tab.id);
		return;
	}
	if (tabInfo?.state === "connecting") {
		logger.debug("Tab is already connecting, ignoring click");
		return;
	}
	if (tabInfo?.state === "connected") await disconnectTab(tab.id);
	else await connectTab(tab.id);
}
chrome.debugger.onEvent.addListener(onDebuggerEvent);
chrome.debugger.onDetach.addListener(onDebuggerDetach);
(async () => {
	await resetDebugger();
	await managedGroups.initialize();
	connectionManager.maintainLoop();
})();
chrome.contextMenus.remove("playwriter-pin-element").catch(() => {}).finally(() => {
	chrome.contextMenus?.create({
		id: "playwriter-pin-element",
		title: "Copy Playwriter Element Reference",
		contexts: ["all"],
		visible: false
	});
});
chrome.contextMenus.remove("playwriter-copy-react-source").catch(() => {}).finally(() => {
	chrome.contextMenus?.create({
		id: "playwriter-copy-react-source",
		title: "Copy React Component Source Path",
		contexts: ["all"],
		visible: false
	});
});
function updateContextMenuVisibility() {
	const { currentTabId, tabs } = store.getState();
	const isConnected = currentTabId !== void 0 && tabs.get(currentTabId)?.state === "connected";
	chrome.contextMenus?.update("playwriter-pin-element", { visible: isConnected });
	chrome.contextMenus?.update("playwriter-copy-react-source", { visible: isConnected });
}
function buildPinnedElementInspectionCode(options) {
	return `inspectPinnedElement(${JSON.stringify(options.url).replace(/'/g, "\\u0027")},"globalThis.${options.pinName}")`;
}
chrome.runtime.onInstalled.addListener((details) => {});
function serializeTabs(tabs) {
	return JSON.stringify(Array.from(tabs.entries()));
}
store.subscribe((state, prevState) => {
	logger.log(state);
	updateIcons();
	updateContextMenuVisibility();
	if (serializeTabs(state.tabs) !== serializeTabs(prevState.tabs)) tabGroupQueue = tabGroupQueue.then(syncTabGroup).catch((e) => {
		logger.debug("syncTabGroup error:", e);
	});
});
logger.debug(`Using relay host: ${RELAY_HOST}, port: ${RELAY_PORT}`);
var lastMemoryUsage = 0;
var lastMemoryCheck = Date.now();
var MEMORY_WARNING_THRESHOLD = 50 * 1024 * 1024;
var MEMORY_CRITICAL_THRESHOLD = 100 * 1024 * 1024;
var MEMORY_GROWTH_THRESHOLD = 10 * 1024 * 1024;
function checkMemory() {
	try {
		const memory = performance.memory;
		if (!memory) return;
		const used = memory.usedJSHeapSize;
		const total = memory.totalJSHeapSize;
		const limit = memory.jsHeapSizeLimit;
		const now = Date.now();
		const timeDelta = now - lastMemoryCheck;
		const memoryDelta = used - lastMemoryUsage;
		const formatMB = (bytes) => (bytes / 1024 / 1024).toFixed(2) + "MB";
		const growthRate = timeDelta > 0 ? memoryDelta / timeDelta * 1e3 : 0;
		if (used > MEMORY_CRITICAL_THRESHOLD) logger.error(`MEMORY CRITICAL: used=${formatMB(used)} total=${formatMB(total)} limit=${formatMB(limit)} growth=${formatMB(memoryDelta)} rate=${formatMB(growthRate)}/s`);
		else if (used > MEMORY_WARNING_THRESHOLD) logger.warn(`MEMORY WARNING: used=${formatMB(used)} total=${formatMB(total)} limit=${formatMB(limit)} growth=${formatMB(memoryDelta)} rate=${formatMB(growthRate)}/s`);
		else if (memoryDelta > MEMORY_GROWTH_THRESHOLD && timeDelta < 6e4) logger.warn(`MEMORY SPIKE: grew ${formatMB(memoryDelta)} in ${(timeDelta / 1e3).toFixed(1)}s (used=${formatMB(used)})`);
		lastMemoryUsage = used;
		lastMemoryCheck = now;
	} catch (e) {}
}
setInterval(checkMemory, 5e3);
checkMemory();
chrome.tabs.onRemoved.addListener(onTabRemoved);
chrome.tabs.onActivated.addListener(onTabActivated);
chrome.action.onClicked.addListener(onActionClicked);
chrome.tabGroups.onRemoved.addListener((group) => {
	managedGroups.handleChromeGroupRemoved(group.id);
});
chrome.tabGroups.onUpdated.addListener((group) => {
	managedGroups.handleChromeGroupUpdated({
		chromeGroupId: group.id,
		title: group.title,
		windowId: group.windowId
	});
});
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
	updateIcons();
	if (changeInfo.groupId !== void 0) managedGroups.handleChromeTabUpdatedGroup({
		chromeTabId: tabId,
		chromeGroupId: changeInfo.groupId,
		url: tab.url ?? "",
		title: tab.title ?? ""
	});
	if ((changeInfo.url !== void 0 || changeInfo.title !== void 0) && managedGroups.isManagedChromeTabId(tabId)) managedGroups.noteChromeTabPageInfo(tabId, tab.url ?? "", tab.title ?? "");
	if (changeInfo.groupId !== void 0) tabGroupQueue = tabGroupQueue.then(async () => {
		await managedGroups.initialize();
		if (managedGroups.isManagedChromeTabId(tabId)) return;
		const managedGroupIds = new Set(managedGroups.getManagedChromeGroupIds());
		const groupId = (await chrome.tabGroups.query({ title: TAB_GROUP_TITLE })).filter((group) => {
			return !managedGroupIds.has(group.id);
		})[0]?.id;
		if (groupId === void 0) return;
		const { tabs } = store.getState();
		if (changeInfo.groupId === groupId) {
			if (!tabs.has(tabId) && !isRestrictedUrl(tab.url)) {
				logger.debug("Tab manually added to playwriter group:", tabId);
				await connectTab(tabId);
			}
		} else if (tabs.has(tabId)) {
			if (tabs.get(tabId)?.state === "connecting") {
				logger.debug("Tab removed from group while connecting, ignoring:", tabId);
				return;
			}
			logger.debug("Tab manually removed from playwriter group:", tabId);
			await disconnectTab(tabId);
		}
	}).catch((e) => {
		logger.debug("onTabUpdated handler error:", e);
	});
});
var popupSourceTabMap = /* @__PURE__ */ new Map();
chrome.webNavigation.onCreatedNavigationTarget.addListener((details) => {
	popupSourceTabMap.set(details.tabId, details.sourceTabId);
	setTimeout(() => {
		popupSourceTabMap.delete(details.tabId);
	}, 1e4);
	adoptInheritedTabIfInNormalWindow({
		chromeTabId: details.tabId,
		sourceChromeTabId: details.sourceTabId
	});
});
async function adoptInheritedTabIfInNormalWindow(options) {
	try {
		if (managedGroups.isManagedChromeTabId(options.chromeTabId)) return;
		const tab = await chrome.tabs.get(options.chromeTabId).catch(() => {
			return null;
		});
		if (!tab) return;
		if ((await chrome.windows.get(tab.windowId).catch(() => {
			return null;
		}))?.type !== "normal") return;
		await managedGroups.adoptInheritedTab(options);
	} catch (error) {
		logger.debug("Inherited tab adoption check failed (ignored):", error);
	}
}
chrome.windows.onCreated.addListener(async (popupWindow) => {
	if (popupWindow.type !== "popup" || popupWindow.id === void 0) return;
	try {
		await managedGroups.initialize();
		let popupTabs = [];
		for (let attempt = 0; attempt < 5; attempt++) {
			popupTabs = await chrome.tabs.query({ windowId: popupWindow.id });
			if (popupTabs.length > 0) break;
			await sleep(20);
		}
		const tabIds = popupTabs.map((t) => t.id).filter(isTruthy);
		if (tabIds.length === 0) {
			logger.debug(`Popup window ${popupWindow.id} has no tabs after retry, skipping`);
			return;
		}
		const { tabs: connectedTabs } = store.getState();
		let sourceTabId;
		for (const tabId of tabIds) {
			const candidate = popupSourceTabMap.get(tabId);
			if (candidate !== void 0 && connectedTabs.has(candidate)) {
				sourceTabId = candidate;
				break;
			}
		}
		for (const tabId of tabIds) popupSourceTabMap.delete(tabId);
		if (sourceTabId === void 0) {
			logger.debug(`Popup window ${popupWindow.id} not opened by a Playwriter-connected tab, leaving alone (tabs=${JSON.stringify(tabIds)})`);
			return;
		}
		if (managedGroups.isInPlaceManagedChromeTab(sourceTabId)) {
			for (const tabId of tabIds) await managedGroups.adoptInheritedTab({
				chromeTabId: tabId,
				sourceChromeTabId: sourceTabId
			});
			return;
		}
		let destinationWindowId;
		try {
			const sourceTab = await chrome.tabs.get(sourceTabId);
			if (sourceTab.windowId === void 0) {
				const focused = await chrome.windows.getLastFocused({ populate: false });
				if (focused.id === void 0 || focused.id === popupWindow.id) return;
				destinationWindowId = focused.id;
			} else destinationWindowId = sourceTab.windowId;
		} catch (e) {
			logger.debug(`Source tab ${sourceTabId} no longer exists, skipping relocation:`, e);
			return;
		}
		logger.debug(`Relocating ${tabIds.length} popup tab(s) from window ${popupWindow.id} into source window ${destinationWindowId} (sourceTabId=${sourceTabId})`);
		await chrome.tabs.move(tabIds, {
			windowId: destinationWindowId,
			index: -1
		});
		try {
			await chrome.windows.remove(popupWindow.id);
		} catch {}
		const managedSourceTab = managedGroups.findManagedTabByChromeTabId(sourceTabId);
		for (const tabId of tabIds) {
			if (managedSourceTab) {
				await managedGroups.adoptInheritedTab({
					chromeTabId: tabId,
					sourceChromeTabId: sourceTabId
				});
				continue;
			}
			if (connectedTabs.has(tabId)) continue;
			try {
				await connectTab(tabId);
			} catch (e) {
				logger.warn(`Failed to auto-connect relocated popup tab ${tabId}:`, e);
			}
		}
	} catch (e) {
		logger.warn("Failed to relocate popup window:", e);
	}
});
chrome.contextMenus?.onClicked.addListener(async (info, tab) => {
	if (!tab?.id) return;
	const tabInfo = store.getState().tabs.get(tab.id);
	if (!tabInfo || tabInfo.state !== "connected") {
		logger.debug("Tab not connected, ignoring");
		return;
	}
	const debuggee = { tabId: tab.id };
	if (info.menuItemId === "playwriter-pin-element") try {
		const jsAllocatePin = js`
        (function() {
          window.__playwriterPinCount = (window.__playwriterPinCount || 0) + 1;
          return window.__playwriterPinCount;
        })()
      `;
		const name = `playwriterPinnedElem${(await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
			expression: jsAllocatePin,
			returnByValue: true
		})).result?.value ?? 1}`;
		const jsAssignPin = js`
        if (window.__playwriter_lastRightClicked) {
          window.${name} = window.__playwriter_lastRightClicked;
          '${name}';
        } else {
          throw new Error('No element was right-clicked');
        }
      `;
		const result = await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
			expression: jsAssignPin,
			returnByValue: true
		});
		if (result.exceptionDetails) {
			logger.error("Failed to pin element:", result.exceptionDetails.text);
			return;
		}
		const clipboardText = "playwriter -e '" + buildPinnedElementInspectionCode({
			pinName: name,
			url: tab.url || ""
		}) + "'";
		const jsPinFlashAndCopy = js`
        (() => {
          const el = window.${name};
          if (!el) return;
          const orig = el.getAttribute('style') || '';
          el.setAttribute('style', orig + '; outline: 3px solid #22c55e !important; outline-offset: 2px !important; box-shadow: 0 0 0 3px #22c55e !important;');
          setTimeout(() => el.setAttribute('style', orig), 300);
          return navigator.clipboard.writeText(${JSON.stringify(clipboardText)});
        })()
      `;
		await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
			expression: jsPinFlashAndCopy,
			awaitPromise: true,
			userGesture: true
		});
		logger.debug("Pinned element as:", name);
	} catch (error) {
		logger.error("Failed to pin element:", error.message);
	}
	if (info.menuItemId === "playwriter-copy-react-source") try {
		if (!(await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
			expression: "!!globalThis.__bippy",
			returnByValue: true
		})).result?.value) await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", { expression: bippy_default });
		const jsResolveSource = js`
        (async () => {
          const el = window.__playwriter_lastRightClicked;
          if (!el) return JSON.stringify({ error: 'No element was right-clicked' });

          const bippy = globalThis.__bippy;
          if (!bippy) return JSON.stringify({ error: 'bippy not loaded' });

          // bippy.normalizeFileName strips "/app-pages-browser/" but not the parenthesized
          // form "/(app-pages-browser)/" that Next.js webpack actually uses. This regex
          // strips all Next.js webpack layer prefixes: (app-pages-browser), (ssr), (rsc),
          // (action-browser), (pages-dir-browser), (pages-dir-edge), (pages-dir-node).
          // Also strips leading "./" that often follows the layer prefix.
          const cleanFileName = (name) => {
            let f = bippy.normalizeFileName(name);
            f = f.replace(/^\/?\\([-\\w]+\\)\\//, '');
            f = f.replace(/^\\.[\\/]/, '');
            return f;
          };

          let fiber;
          try { fiber = bippy.getFiberFromHostInstance(el); } catch {}
          if (!fiber) return JSON.stringify({ error: 'No React fiber found. Is this a React app?' });

          // Walk up to find nearest composite fiber with source info
          let current = fiber;
          for (let i = 0; i < 50 && current; i++) {
            try {
              if (bippy.isCompositeFiber(current)) {
                const source = await bippy.getSource(current);
                if (source && source.fileName && bippy.isSourceFile(source.fileName)) {
                  return JSON.stringify({
                    fileName: cleanFileName(source.fileName),
                    lineNumber: source.lineNumber || null,
                    columnNumber: source.columnNumber || null,
                    componentName: source.functionName || bippy.getDisplayName(current.type) || null,
                  });
                }
                // Try owner stack as fallback for this fiber
                const ownerStack = await bippy.getOwnerStack(current);
                for (const frame of ownerStack) {
                  if (frame.fileName && bippy.isSourceFile(frame.fileName)) {
                    return JSON.stringify({
                      fileName: cleanFileName(frame.fileName),
                      lineNumber: frame.lineNumber || null,
                      columnNumber: frame.columnNumber || null,
                      componentName: frame.functionName || bippy.getDisplayName(current.type) || null,
                    });
                  }
                }
              }
            } catch {}
            current = current.return;
          }
          return JSON.stringify({ error: 'No React source location found. Is this a dev build with source maps?' });
        })()
      `;
		const sourceResult = await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
			expression: jsResolveSource,
			returnByValue: true,
			awaitPromise: true
		});
		if (sourceResult.exceptionDetails) {
			logger.error("Failed to get React source:", sourceResult.exceptionDetails.text);
			return;
		}
		const parsed = JSON.parse(sourceResult.result?.value || "{}");
		if (!parsed.fileName && !parsed.error) parsed.error = "React source result missing fileName";
		if (parsed.error) {
			const jsFlashRed = js`
          (() => {
            const el = window.__playwriter_lastRightClicked;
            if (!el) return;
            const orig = el.getAttribute('style') || '';
            el.setAttribute('style', orig + '; outline: 3px solid #ef4444 !important; outline-offset: 2px !important;');
            setTimeout(() => el.setAttribute('style', orig), 600);
          })()
        `;
			await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", { expression: jsFlashRed });
			logger.debug("React source not found:", parsed.error);
			return;
		}
		const clipboardText = (() => {
			if (parsed.lineNumber) return `${parsed.fileName}:${parsed.lineNumber}`;
			return parsed.fileName;
		})();
		const jsFlashGreenAndCopy = js`
        (() => {
          const el = window.__playwriter_lastRightClicked;
          if (!el) return;
          const orig = el.getAttribute('style') || '';
          el.setAttribute('style', orig + '; outline: 3px solid #22c55e !important; outline-offset: 2px !important; box-shadow: 0 0 0 3px #22c55e !important;');
          setTimeout(() => el.setAttribute('style', orig), 300);
          return navigator.clipboard.writeText(${JSON.stringify(clipboardText)});
        })()
      `;
		await chrome.debugger.sendCommand(debuggee, "Runtime.evaluate", {
			expression: jsFlashGreenAndCopy,
			awaitPromise: true,
			userGesture: true
		});
		logger.debug("Copied React source path:", clipboardText, "component:", parsed.componentName);
	} catch (error) {
		logger.error("Failed to copy React source:", error.message);
	}
});
updateIcons();
function toastToolbar(tabId, msg) {
	chrome.scripting.executeScript({
		target: {
			tabId,
			allFrames: false
		},
		world: "MAIN",
		func: (text) => {
			window.__playwriterToolbarShowToast?.(text);
		},
		args: [msg]
	}).catch(() => {});
}
chrome.runtime.onMessage.addListener((message, sender, _sendResponse) => {
	if (message.action === "actionRecorderStart") {
		const senderTabId = sender.tab?.id;
		if (toolbarRecordingId || toolbarStartInFlight) return false;
		toolbarStartInFlight = true;
		getRuntimeAuthToken().then((token) => {
			return fetch(`http://${RELAY_HOST}:${RELAY_PORT}/recorder/start`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...buildRuntimeAuthHeaders(token)
				},
				body: "{}",
				signal: AbortSignal.timeout(2e4)
			});
		}).then(async (response) => {
			const result = await response.json().catch(() => {
				return {};
			});
			if (response.ok && result.recordingId) {
				toolbarRecordingId = result.recordingId;
				if (senderTabId) setRecorderStateInTab(senderTabId, true);
				return;
			}
			logger.error("Action recorder start failed:", result.error || response.status);
			if (!senderTabId) return;
			setRecorderStateInTab(senderTabId, false);
			toastToolbar(senderTabId, result.error || "Failed to start recording");
		}).catch((err) => {
			logger.error("Action recorder start failed:", err);
			if (!senderTabId) return;
			setRecorderStateInTab(senderTabId, false);
			toastToolbar(senderTabId, "Failed to start recording");
		}).finally(() => {
			toolbarStartInFlight = false;
		});
		return false;
	}
	if (message.action === "actionRecorderStop") {
		const senderTabId = sender.tab?.id;
		getRuntimeAuthToken().then((token) => {
			return fetch(`http://${RELAY_HOST}:${RELAY_PORT}/recorder/stop`, {
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					...buildRuntimeAuthHeaders(token)
				},
				body: JSON.stringify(toolbarRecordingId ? { recordingId: toolbarRecordingId } : {}),
				signal: AbortSignal.timeout(3e4)
			});
		}).then(async (r) => {
			const text = await r.text();
			let result;
			try {
				result = JSON.parse(text);
			} catch {
				result = { error: text || `HTTP ${r.status}` };
			}
			return {
				httpOk: r.ok,
				httpStatus: r.status,
				...result
			};
		}).then((result) => {
			if (!result.recordingId) {
				const detail = result.error || "unknown";
				const errorMessage = result.httpOk || detail.startsWith(`HTTP ${result.httpStatus}`) ? detail : `HTTP ${result.httpStatus}: ${detail}`;
				logger.error("Action recorder stop failed:", errorMessage);
				if (senderTabId) toastToolbar(senderTabId, errorMessage);
				return;
			}
			toolbarRecordingId = null;
			if (!senderTabId) return;
			const prompt = [
				"I just recorded a browser workflow (recording " + result.recordingId + ").",
				"Analyze it and create a reusable skill from it.",
				"",
				"First read how Playwriter works (do not skip):",
				"https://playwriter.dev/SKILL.md",
				"",
				"Then run:",
				"playwriter recorder events -r " + result.recordingId
			].join("\n");
			chrome.scripting.executeScript({
				target: {
					tabId: senderTabId,
					allFrames: false
				},
				world: "MAIN",
				func: (text) => {
					navigator.clipboard.writeText(text).catch(() => {
						try {
							const ta = document.createElement("textarea");
							ta.value = text;
							ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
							document.body.appendChild(ta);
							ta.focus();
							ta.select();
							document.execCommand("copy");
							ta.remove();
						} catch {}
					});
					window.__playwriterToolbarSetRecording?.(false);
					window.__playwriterToolbarShowToast?.("Prompt copied to clipboard");
					window.__playwriterToolbarPlaySound?.("success");
				},
				args: [prompt]
			}).catch(() => {});
		}).catch((err) => {
			logger.error("Action recorder stop failed:", err);
			if (senderTabId) toastToolbar(senderTabId, "Failed to stop recording");
		});
		return false;
	}
	if (message.action === "recordingChunk") {
		const { tabId, data, final } = message;
		if (connectionManager.ws?.readyState === WebSocket.OPEN) {
			sendMessage({
				method: "recordingData",
				params: {
					tabId,
					final
				}
			});
			if (data && !final) {
				const buffer = new Uint8Array(data);
				connectionManager.ws.send(buffer);
			}
		} else {
			logger.debug(`Buffering recording chunk for tab ${tabId} (WebSocket not ready)`);
			recordingChunkBuffer.push({
				tabId,
				data,
				final
			});
		}
		return false;
	}
	if (message.action === "recordingCancelled") {
		const { tabId } = message;
		getActiveRecordings().delete(tabId);
		store.setState((state) => {
			const newTabs = new Map(state.tabs);
			const existing = newTabs.get(tabId);
			if (existing) newTabs.set(tabId, {
				...existing,
				isRecording: false
			});
			return { tabs: newTabs };
		});
		if (connectionManager.ws?.readyState === WebSocket.OPEN) sendMessage({
			method: "recordingCancelled",
			params: { tabId }
		});
		return false;
	}
	return false;
});
chrome.webNavigation.onDOMContentLoaded.addListener((details) => {
	if (details.frameId !== 0) return;
	const { tabs } = store.getState();
	const tabInfo = tabs.get(details.tabId);
	if (!tabInfo || tabInfo.state !== "connected") return;
	chrome.scripting.executeScript({
		target: {
			tabId: details.tabId,
			allFrames: false
		},
		world: "MAIN",
		func: initPlaywriterToolbar
	}).then(() => {
		injectRecorderCallbacks(details.tabId);
	}).catch((err) => {
		logger.debug("Could not re-inject toolbar after navigation:", err.message);
	});
});
//#endregion
