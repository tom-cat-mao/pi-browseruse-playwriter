(function() {
	//#region ../playwriter/src/browser-protocol.ts
	var TAB_CANDIDATE_PREFIX = "pcdt";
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
	function buildFirefoxTabCandidateId(options) {
		return `pfxdt:${options.profileId}:${options.browserEpoch}:${options.browserTabId}`;
	}
	function parseBrowserTabCandidateId(candidateId) {
		const legacy = parseTabCandidateId(candidateId);
		if (legacy) return {
			profileId: legacy.profileId,
			browserEpoch: legacy.browserEpoch,
			browserTabId: legacy.chromeTabId,
			backend: "cdp"
		};
		const parts = candidateId.split(":");
		if (parts.length !== 4 || parts[0] !== "pfxdt" || !parts[1] || !parts[2] || !/^(0|[1-9]\d*)$/.test(parts[3])) return null;
		const browserTabId = Number(parts[3]);
		if (!Number.isSafeInteger(browserTabId)) return null;
		return {
			profileId: parts[1],
			browserEpoch: parts[2],
			browserTabId,
			backend: "webextension"
		};
	}
	//#endregion
	//#region ../playwriter/src/browser-dom-validation.ts
	var MAX_CODE_LENGTH = 1e6;
	var MAX_STRING_LENGTH = 2e4;
	var LOCATOR_ACTIONS = new Set([
		"count",
		"click",
		"dblclick",
		"fill",
		"type",
		"press",
		"check",
		"uncheck",
		"setChecked",
		"selectOption",
		"hover",
		"focus",
		"blur",
		"scrollIntoViewIfNeeded",
		"waitFor",
		"textContent",
		"innerText",
		"innerHTML",
		"inputValue",
		"getAttribute",
		"allTextContents",
		"allInnerTexts",
		"isVisible",
		"isHidden",
		"isEnabled",
		"isDisabled",
		"isEditable",
		"isChecked",
		"boundingBox"
	]);
	var SELECTOR_ENGINES = new Set([
		"css",
		"role",
		"text",
		"label",
		"placeholder",
		"testId",
		"alt",
		"title"
	]);
	function parseBrowserDomCommand(value) {
		if (!isRecord(value) || typeof value.method !== "string" || !boundedJson(value)) return null;
		let valid = false;
		switch (value.method) {
			case "snapshot":
				valid = fields({
					value,
					keys: [
						"method",
						"selector",
						"search",
						"full",
						"interactiveOnly"
					]
				}) && optionalString(value.selector) && optionalString(value.search) && optionalBoolean(value.full) && optionalBoolean(value.interactiveOnly);
				break;
			case "click":
				valid = fields({
					value,
					keys: [
						"method",
						"selector",
						"snapshotId"
					]
				}) && nonemptyString(value.selector) && optionalString(value.snapshotId);
				break;
			case "fill":
				valid = fields({
					value,
					keys: [
						"method",
						"selector",
						"snapshotId",
						"value"
					]
				}) && nonemptyString(value.selector) && optionalString(value.snapshotId) && boundedString(value.value);
				break;
			case "evaluate":
				valid = fields({
					value,
					keys: [
						"method",
						"code",
						"locator"
					]
				}) && typeof value.code === "string" && value.code.length <= MAX_CODE_LENGTH && (value.locator === void 0 || validLocator({
					value: value.locator,
					depth: 0
				}));
				break;
			case "locator":
				valid = fields({
					value,
					keys: [
						"method",
						"locator",
						"action",
						"args",
						"expectedPoint",
						"preparationId"
					]
				}) && typeof value.action === "string" && LOCATOR_ACTIONS.has(value.action) && validLocator({
					value: value.locator,
					depth: 0
				}) && validLocatorArgs({
					action: value.action,
					args: value.args
				}) && (value.expectedPoint === void 0 && value.preparationId === void 0 || validPoint(value.expectedPoint) && identifier(value.preparationId));
				break;
			case "frame.resolve":
				valid = fields({
					value,
					keys: ["method", "locator"]
				}) && validLocator({
					value: value.locator,
					depth: 0
				});
				break;
			case "frame.check":
				valid = fields({
					value,
					keys: [
						"method",
						"locator",
						"point"
					]
				}) && validLocator({
					value: value.locator,
					depth: 0
				}) && validPoint(value.point);
				break;
			case "frame.actionPoint":
				valid = fields({
					value,
					keys: [
						"method",
						"locator",
						"action",
						"args"
					]
				}) && validLocator({
					value: value.locator,
					depth: 0
				}) && typeof value.action === "string" && [
					"click",
					"dblclick",
					"fill",
					"type",
					"press",
					"check",
					"uncheck",
					"setChecked",
					"selectOption",
					"hover",
					"focus",
					"blur",
					"scrollIntoViewIfNeeded"
				].includes(value.action) && validLocatorArgs({
					action: value.action,
					args: value.args
				});
				break;
			case "page":
				valid = fields({
					value,
					keys: [
						"method",
						"action",
						"selector"
					]
				}) && [
					"title",
					"url",
					"content",
					"readyState"
				].includes(String(value.action)) && (value.selector === void 0 || value.action === "content" && nonemptyString(value.selector));
				break;
			case "invalidate":
			case "dispose":
			case "screenshot.cleanup":
				valid = fields({
					value,
					keys: ["method"]
				});
				break;
			case "screenshot.prepare":
				valid = fields({
					value,
					keys: [
						"method",
						"fullPage",
						"labels"
					]
				}) && optionalBoolean(value.fullPage) && optionalBoolean(value.labels);
				break;
			case "logs":
				valid = fields({
					value,
					keys: ["method", "limit"]
				}) && optionalInteger({
					value: value.limit,
					minimum: 0,
					maximum: 500
				});
				break;
			case "operation":
				valid = fields({
					value,
					keys: ["method", "operation"]
				}) && validPageOperation(value.operation);
				break;
		}
		return valid ? value : null;
	}
	function validPoint(value) {
		return isRecord(value) && fields({
			value,
			keys: ["x", "y"]
		}) && typeof value.x === "number" && Number.isFinite(value.x) && value.x >= 0 && value.x <= 1e6 && typeof value.y === "number" && Number.isFinite(value.y) && value.y >= 0 && value.y <= 1e6;
	}
	function parseBrowserDomRequest(value) {
		if (!isRecord(value) || !fields({
			value,
			keys: [
				"requestId",
				"sessionId",
				"tabId",
				"browserEpoch",
				"command",
				"timeoutMs"
			]
		}) || !identifier(value.requestId) || !identifier(value.sessionId) || !identifier(value.tabId) || !identifier(value.browserEpoch) || !optionalInteger({
			value: value.timeoutMs,
			minimum: 1,
			maximum: 12e4
		})) return null;
		const command = parseBrowserDomCommand(value.command);
		if (!command || command.method === "operation" && command.operation.tabId !== value.tabId) return null;
		return {
			requestId: value.requestId,
			sessionId: value.sessionId,
			tabId: value.tabId,
			browserEpoch: value.browserEpoch,
			command,
			...typeof value.timeoutMs === "number" ? { timeoutMs: value.timeoutMs } : {}
		};
	}
	function validPageOperation(value) {
		if (!isRecord(value) || !identifier(value.tabId) || typeof value.kind !== "string") return false;
		const keys = ["kind", "tabId"];
		switch (value.kind) {
			case "page.navigate": return fields({
				value,
				keys: [...keys, "url"]
			}) && nonemptyString(value.url);
			case "page.back": return fields({
				value,
				keys
			});
			case "page.snapshot": return fields({
				value,
				keys: [
					...keys,
					"selector",
					"search",
					"full",
					"interactiveOnly"
				]
			}) && optionalString(value.selector) && optionalString(value.search) && optionalBoolean(value.full) && optionalBoolean(value.interactiveOnly);
			case "page.click": return fields({
				value,
				keys: [
					...keys,
					"selector",
					"snapshotId"
				]
			}) && nonemptyString(value.selector) && optionalString(value.snapshotId);
			case "page.fill": return fields({
				value,
				keys: [
					...keys,
					"selector",
					"value",
					"snapshotId"
				]
			}) && nonemptyString(value.selector) && boundedString(value.value) && optionalString(value.snapshotId);
			case "page.evaluate": return fields({
				value,
				keys: [...keys, "code"]
			}) && typeof value.code === "string" && value.code.length <= MAX_CODE_LENGTH;
			case "page.screenshot": return fields({
				value,
				keys: [
					...keys,
					"path",
					"fullPage",
					"labels"
				]
			}) && optionalString(value.path) && optionalBoolean(value.fullPage) && optionalBoolean(value.labels);
			case "page.network": return fields({
				value,
				keys: [
					...keys,
					"action",
					"filter"
				]
			}) && [
				"start",
				"list",
				"stop"
			].includes(String(value.action)) && optionalString(value.filter);
			case "page.logs": return fields({
				value,
				keys: [...keys, "limit"]
			}) && optionalInteger({
				value: value.limit,
				minimum: 0,
				maximum: 500
			});
			default: return false;
		}
	}
	function validLocator({ value, depth }) {
		if (depth > 8 || !isRecord(value) || !fields({
			value,
			keys: ["steps", "snapshotId"]
		}) || !optionalString(value.snapshotId) || !Array.isArray(value.steps) || value.steps.length === 0 || value.steps.length > 32 || !isRecord(value.steps[0]) || !["selector", "frame"].includes(String(value.steps[0].kind))) return false;
		return value.steps.every((step) => {
			if (!isRecord(step)) return false;
			switch (step.kind) {
				case "selector": return fields({
					value: step,
					keys: [
						"kind",
						"engine",
						"value",
						"name",
						"exact",
						"options"
					]
				}) && typeof step.engine === "string" && SELECTOR_ENGINES.has(step.engine) && boundedString(step.value) && (step.engine !== "css" || step.value.length > 0) && optionalString(step.name) && optionalBoolean(step.exact) && (step.options === void 0 || validRoleOptions(step.options));
				case "nth": return fields({
					value: step,
					keys: ["kind", "index"]
				}) && typeof step.index === "number" && Number.isSafeInteger(step.index) && step.index >= -1 && step.index <= 1e5;
				case "filter": return fields({
					value: step,
					keys: [
						"kind",
						"hasText",
						"hasNotText",
						"has",
						"hasNot"
					]
				}) && optionalString(step.hasText) && optionalString(step.hasNotText) && (step.has === void 0 || validLocator({
					value: step.has,
					depth: depth + 1
				})) && (step.hasNot === void 0 || validLocator({
					value: step.hasNot,
					depth: depth + 1
				}));
				case "frame": return fields({
					value: step,
					keys: ["kind", "selector"]
				}) && nonemptyString(step.selector);
				default: return false;
			}
		});
	}
	function validLocatorArgs({ action, args }) {
		if (typeof action !== "string" || args !== void 0 && !Array.isArray(args)) return false;
		const values = args ?? [];
		if ([
			"count",
			"allTextContents",
			"allInnerTexts"
		].includes(action)) return values.length === 0;
		const hasValue = [
			"fill",
			"type",
			"press",
			"setChecked",
			"selectOption",
			"getAttribute"
		].includes(action);
		const optionIndex = hasValue ? 1 : 0;
		if (values.length > optionIndex + 1 || hasValue && values.length === 0) return false;
		if ([
			"fill",
			"type",
			"press",
			"getAttribute"
		].includes(action) && !boundedString(values[0])) return false;
		if (action === "setChecked" && typeof values[0] !== "boolean") return false;
		if (action === "selectOption" && !validSelectOptions(values[0])) return false;
		const options = values[optionIndex];
		if (options === void 0) return true;
		if (!isRecord(options)) return false;
		if (action === "waitFor") return fields({
			value: options,
			keys: ["state", "timeout"]
		}) && (options.state === void 0 || [
			"attached",
			"detached",
			"visible",
			"hidden"
		].includes(String(options.state))) && optionalInteger({
			value: options.timeout,
			minimum: 0,
			maximum: 12e4
		});
		if (!fields({
			value: options,
			keys: [
				"timeout",
				"delay",
				"force",
				"trial",
				"noWaitAfter",
				"button",
				"clickCount",
				"position",
				"modifiers"
			]
		}) || !optionalInteger({
			value: options.timeout,
			minimum: 0,
			maximum: 12e4
		}) || !optionalInteger({
			value: options.delay,
			minimum: 0,
			maximum: 5e3
		}) || !optionalBoolean(options.force) || !optionalBoolean(options.trial) || !optionalBoolean(options.noWaitAfter) || !optionalInteger({
			value: options.clickCount,
			minimum: 1,
			maximum: 3
		}) || options.button !== void 0 && ![
			"left",
			"right",
			"middle"
		].includes(String(options.button))) return false;
		if (options.position !== void 0 && (!isRecord(options.position) || !fields({
			value: options.position,
			keys: ["x", "y"]
		}) || typeof options.position.x !== "number" || !Number.isFinite(options.position.x) || options.position.x < 0 || typeof options.position.y !== "number" || !Number.isFinite(options.position.y) || options.position.y < 0)) return false;
		return options.modifiers === void 0 || Array.isArray(options.modifiers) && options.modifiers.length <= 5 && options.modifiers.every((modifier) => {
			return [
				"Alt",
				"Control",
				"ControlOrMeta",
				"Meta",
				"Shift"
			].includes(String(modifier));
		});
	}
	function validSelectOptions(value) {
		const values = Array.isArray(value) ? value : [value];
		if (values.length > 1e3) return false;
		return values.every((option) => {
			if (option === null || boundedString(option)) return true;
			return isRecord(option) && fields({
				value: option,
				keys: [
					"value",
					"label",
					"index"
				]
			}) && Object.keys(option).length > 0 && optionalString(option.value) && optionalString(option.label) && optionalInteger({
				value: option.index,
				minimum: 0,
				maximum: 1e5
			});
		});
	}
	function validRoleOptions(value) {
		const booleanKeys = [
			"checked",
			"disabled",
			"expanded",
			"selected",
			"pressed",
			"includeHidden"
		];
		if (!isRecord(value) || !fields({
			value,
			keys: [...booleanKeys, "level"]
		})) return false;
		return booleanKeys.every((key) => {
			return optionalBoolean(value[key]);
		}) && optionalInteger({
			value: value.level,
			minimum: 1,
			maximum: 100
		});
	}
	function boundedJson(value) {
		let count = 0;
		let stringLength = 0;
		const seen = /* @__PURE__ */ new Set();
		const visit = (options) => {
			count += 1;
			if (count > 2e4 || options.depth > 32) return false;
			const entry = options.value;
			if (entry === null || entry === void 0 || typeof entry === "boolean") return true;
			if (typeof entry === "number") return Number.isFinite(entry);
			if (typeof entry === "string") {
				stringLength += entry.length;
				return stringLength <= 2e6;
			}
			if (typeof entry !== "object" || seen.has(entry)) return false;
			seen.add(entry);
			return (Array.isArray(entry) ? entry : Object.entries(entry).flatMap(([key, property]) => {
				return [key, property];
			})).every((property) => {
				return visit({
					value: property,
					depth: options.depth + 1
				});
			});
		};
		return visit({
			value,
			depth: 0
		});
	}
	function isRecord(value) {
		return typeof value === "object" && value !== null && !Array.isArray(value);
	}
	function fields({ value, keys }) {
		return Object.keys(value).every((key) => {
			return keys.includes(key);
		});
	}
	function identifier(value) {
		return typeof value === "string" && value.length > 0 && value.length <= 2048;
	}
	function boundedString(value) {
		return typeof value === "string" && value.length <= MAX_STRING_LENGTH;
	}
	function nonemptyString(value) {
		return boundedString(value) && value.length > 0;
	}
	function optionalString(value) {
		return value === void 0 || boundedString(value);
	}
	function optionalBoolean(value) {
		return value === void 0 || typeof value === "boolean";
	}
	function optionalInteger({ value, minimum, maximum }) {
		return value === void 0 || typeof value === "number" && Number.isSafeInteger(value) && value >= minimum && value <= maximum;
	}
	//#endregion
	//#region ../playwriter/src/firefox-executor-protocol.ts
	/** Largest single image the channel carries, before base64 expansion. */
	var MAX_FIREFOX_ASSET_BYTES = 16 * 1024 * 1024;
	/** Largest total of image bytes one extraction may carry. */
	var MAX_FIREFOX_ASSET_TOTAL_BYTES = 64 * 1024 * 1024;
	/** One batch deadline inside the extension; a hanging image cannot hold the extraction open. */
	var FIREFOX_ASSET_FETCH_TIMEOUT_MS = 2e4;
	base64Length(MAX_FIREFOX_ASSET_BYTES);
	base64Length(MAX_FIREFOX_ASSET_TOTAL_BYTES);
	var MAX_FIREFOX_ASSET_REASON_LENGTH = 1e3;
	function base64Length(bytes) {
		return Math.ceil(bytes / 3) * 4;
	}
	//#endregion
	//#region src/firefox-api.ts
	function getFirefoxApi() {
		return browser;
	}
	//#endregion
	//#region src/firefox-asset-fetch.ts
	/**
	* Image bytes for `page.extract` images:'save' are read here, in the extension
	* background, because this is the only place a Firefox image can be fetched
	* with the browser's cookies and without CORS: the extension holds <all_urls>
	* host permissions, so an authenticated or third-party image loads exactly as
	* the page would load it.
	*
	* Byte bounds and the batch deadline are the shared channel bounds from
	* firefox-executor-protocol.ts; a failed image is reported per image and never
	* fails its siblings or the extraction. The byte bound also keeps one answer
	* inside the channel's 96 MiB frame budget — 64 MiB of image bytes is 85.4 MiB
	* of base64 — which is itself inside the relay's 100 MiB websocket default, so
	* a full batch is never cut. The same image types the artifact store can name
	* are accepted, in the same order of preference the Chrome backend uses, so a
	* saved image always has a file the store can write.
	*/
	var BASE64_CHUNK_BYTES = 32768;
	/** Types the runtime's artifact store can name a file with. */
	var SAVED_ASSET_MIME_TYPES = new Set([
		"image/png",
		"image/jpeg",
		"image/jpg",
		"image/webp",
		"image/gif",
		"image/svg+xml"
	]);
	/** Fallback for responses that do not declare an image content type. */
	var ASSET_MIME_TYPE_EXTENSIONS = {
		png: "image/png",
		jpg: "image/jpeg",
		jpeg: "image/jpeg",
		webp: "image/webp",
		gif: "image/gif",
		svg: "image/svg+xml"
	};
	async function fetchFirefoxAssets({ request, fetchImpl = fetch }) {
		const controller = new AbortController();
		const timer = setTimeout(() => {
			controller.abort(/* @__PURE__ */ new Error(`image fetch exceeded ${FIREFOX_ASSET_FETCH_TIMEOUT_MS} ms`));
		}, FIREFOX_ASSET_FETCH_TIMEOUT_MS);
		const assets = [];
		let usedBytes = 0;
		try {
			for (const target of request.targets) {
				const remaining = MAX_FIREFOX_ASSET_TOTAL_BYTES - usedBytes;
				if (remaining <= 0) {
					assets.push({
						src: target.src,
						ok: false,
						reason: "image byte budget exhausted: 64 MiB per extraction"
					});
					continue;
				}
				try {
					const image = await fetchAsset({
						src: target.src,
						signal: controller.signal,
						byteLimit: Math.min(MAX_FIREFOX_ASSET_BYTES, remaining),
						fetchImpl
					});
					usedBytes += image.bytes;
					assets.push({
						src: target.src,
						ok: true,
						base64: image.base64,
						mimeType: image.mimeType
					});
				} catch (error) {
					assets.push({
						src: target.src,
						ok: false,
						reason: reasonOf(error)
					});
				}
			}
		} finally {
			clearTimeout(timer);
		}
		return {
			requestId: request.requestId,
			assets
		};
	}
	async function fetchAsset({ src, signal, byteLimit, fetchImpl }) {
		const response = await fetchImpl(src, {
			credentials: "include",
			redirect: "follow",
			signal
		});
		if (!response.ok) throw new Error(`image request failed with HTTP ${response.status}`);
		const mimeType = resolveAssetMimeType({
			declared: response.headers.get("content-type"),
			url: src
		});
		if (!SAVED_ASSET_MIME_TYPES.has(mimeType)) throw new Error(`unsupported image type ${mimeType}`);
		const bytes = await readBoundedBody({
			response,
			byteLimit
		});
		return {
			base64: toBase64(bytes),
			mimeType,
			bytes: bytes.byteLength
		};
	}
	/**
	* The body is read in chunks and cancelled the moment it passes the limit, so a
	* hostile or mislabelled image cannot make the background buffer it whole.
	*/
	async function readBoundedBody({ response, byteLimit }) {
		const declared = Number(response.headers.get("content-length"));
		if (Number.isFinite(declared) && declared > byteLimit) throw new Error(`image is ${declared} bytes, over the ${byteLimit}-byte limit`);
		const body = response.body;
		if (!body) {
			const buffer = new Uint8Array(await response.arrayBuffer());
			if (buffer.byteLength > byteLimit) throw new Error(`image is ${buffer.byteLength} bytes, over the ${byteLimit}-byte limit`);
			return buffer;
		}
		const reader = body.getReader();
		const chunks = [];
		let total = 0;
		try {
			for (;;) {
				const chunk = await reader.read();
				if (chunk.done) break;
				if (!chunk.value?.byteLength) continue;
				total += chunk.value.byteLength;
				if (total > byteLimit) throw new Error(`image is over the ${byteLimit}-byte limit`);
				chunks.push(chunk.value);
			}
		} finally {
			await reader.cancel().catch(() => {});
		}
		const bytes = new Uint8Array(total);
		let offset = 0;
		for (const chunk of chunks) {
			bytes.set(chunk, offset);
			offset += chunk.byteLength;
		}
		return bytes;
	}
	/**
	* Prefer a type the store knows; otherwise fall back to the file name, because
	* a CDN that serves `application/octet-stream` still names the image in its URL.
	* Anything else is reported as an unsupported image type by the caller.
	*/
	function resolveAssetMimeType({ declared, url }) {
		const normalized = (declared ?? "").split(";")[0].trim().toLowerCase();
		if (SAVED_ASSET_MIME_TYPES.has(normalized)) return normalized;
		const pathname = url.split(/[?#]/)[0];
		const lastSegment = pathname.slice(pathname.lastIndexOf("/") + 1);
		const dot = lastSegment.lastIndexOf(".");
		return ASSET_MIME_TYPE_EXTENSIONS[dot === -1 ? "" : lastSegment.slice(dot + 1).toLowerCase()] ?? normalized;
	}
	function toBase64(bytes) {
		let binary = "";
		for (let offset = 0; offset < bytes.byteLength; offset += BASE64_CHUNK_BYTES) binary += String.fromCharCode(...bytes.subarray(offset, offset + BASE64_CHUNK_BYTES));
		return btoa(binary);
	}
	function reasonOf(error) {
		return ((error instanceof Error ? error.message : String(error)) || "image fetch failed").slice(0, MAX_FIREFOX_ASSET_REASON_LENGTH);
	}
	//#endregion
	//#region src/firefox-keepalive.ts
	async function keepFirefoxBackgroundActive(api) {
		try {
			await api.runtime.getBrowserInfo();
		} catch (error) {
			console.debug("Firefox background keepalive failed:", error instanceof Error ? error.message : String(error));
		}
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
	//#region src/firefox-navigation.ts
	var FirefoxNavigationState = class {
		tabId;
		armed = false;
		stopped = false;
		started = false;
		committed;
		latestTime = -Infinity;
		targetUrl;
		supersededDocuments = /* @__PURE__ */ new Set();
		supersededUrls = /* @__PURE__ */ new Set();
		pendingAbort;
		confirmation;
		result;
		constructor(tabId) {
			this.tabId = tabId;
		}
		arm(timeStamp) {
			if (this.stopped) return;
			this.latestTime = timeStamp;
			this.armed = true;
		}
		observe(options) {
			const { signal, details } = options;
			if (!this.armed || this.result?.status === "failed" || details.tabId !== this.tabId || details.frameId !== 0) return;
			if (details.timeStamp < this.latestTime) return;
			if (signal === "before" || signal === "committed") {
				if (this.pendingAbort) {
					if (details.url !== this.pendingAbort.url || details.documentId !== void 0 && this.pendingAbort.documentId !== void 0 && details.documentId !== this.pendingAbort.documentId) this.pendingAbort = void 0;
				}
				this.result = void 0;
				this.confirmation = void 0;
			}
			if (signal === "before") {
				if (this.committed?.documentId) this.supersededDocuments.add(this.committed.documentId);
				if (this.committed) this.supersededUrls.add(this.committed.url);
				if (this.targetUrl) this.supersededUrls.add(this.targetUrl);
				this.targetUrl = details.url;
				this.started = true;
				this.committed = void 0;
				this.latestTime = details.timeStamp;
				return;
			}
			if (signal === "committed") {
				this.started = true;
				this.committed = details;
				this.latestTime = details.timeStamp;
				return;
			}
			if (signal === "history" || signal === "fragment") {
				if (!this.started) {
					this.latestTime = details.timeStamp;
					this.result = {
						status: "complete",
						details
					};
				} else if (this.committed) {
					if (details.documentId !== void 0 && this.committed.documentId !== void 0 && details.documentId !== this.committed.documentId) return;
					if (this.committed.documentId === void 0 && details.documentId !== void 0 && this.supersededDocuments.has(details.documentId)) return;
					this.committed = {
						...this.committed,
						url: details.url
					};
					if (this.result?.status === "complete") this.result = {
						status: "complete",
						details
					};
					this.latestTime = details.timeStamp;
				}
				return;
			}
			if (signal === "error" && this.started) {
				if (this.committed?.documentId !== void 0 && details.documentId !== void 0) {
					if (this.committed.documentId !== details.documentId) return;
				} else {
					if (details.documentId !== void 0 && this.supersededDocuments.has(details.documentId)) return;
					if (details.url !== (this.committed?.url ?? this.targetUrl) || this.supersededUrls.has(details.url)) return;
				}
				if (details.error === "Error code 2152398850") {
					this.pendingAbort = details;
					this.result = void 0;
					this.confirmation = void 0;
					this.latestTime = details.timeStamp;
					return;
				}
				this.result = {
					status: "failed",
					message: details.error ?? "Firefox navigation failed"
				};
				return;
			}
			if (signal !== "completed" || !this.committed) return;
			if (this.committed.documentId === void 0 && details.documentId !== void 0 && this.supersededDocuments.has(details.documentId)) return;
			if (this.committed.documentId !== void 0 && details.documentId !== void 0 && this.committed.documentId !== details.documentId) return;
			if ((this.committed.documentId === void 0 || details.documentId === void 0) && this.committed.url !== details.url) return;
			this.latestTime = details.timeStamp;
			this.result = {
				status: "complete",
				details: {
					...details,
					url: this.committed.url
				}
			};
		}
		stop() {
			this.stopped = true;
			this.armed = false;
			this.confirmation = void 0;
			this.result = void 0;
		}
		confirm(options) {
			const { candidate, frame, tab, timeStamp } = options;
			if (this.stopped || this.pendingAbort || !candidate || candidate !== this.result || candidate.status !== "complete" || !frame || frame.errorOccurred || tab.id !== this.tabId || tab.status !== "complete" || frame.url !== candidate.details.url || tab.url !== candidate.details.url || candidate.details.documentId !== void 0 && frame.documentId !== void 0 && candidate.details.documentId !== frame.documentId) {
				this.confirmation = void 0;
				return false;
			}
			if (this.confirmation?.candidate !== candidate || this.confirmation.documentId !== frame.documentId) {
				this.confirmation = {
					candidate,
					documentId: frame.documentId,
					timeStamp
				};
				return false;
			}
			return timeStamp - this.confirmation.timeStamp >= 25;
		}
	};
	//#endregion
	//#region src/firefox-network-budget.ts
	var FirefoxNetworkBudget = class {
		usedBytes = 0;
		limit;
		constructor(limit) {
			this.limit = limit;
		}
		createBody(limit) {
			return new FirefoxNetworkBody({
				budget: this,
				limit
			});
		}
	};
	var FirefoxNetworkBody = class {
		budget;
		limit;
		chunks = [];
		bytes = 0;
		ended = false;
		truncated = false;
		constructor(options) {
			this.budget = options.budget;
			this.limit = options.limit;
		}
		append(data) {
			if (this.ended || this.truncated) return;
			const room = Math.min(this.limit - this.bytes, this.budget.limit - this.budget.usedBytes);
			const part = data.slice(0, room);
			if (part.byteLength) {
				this.chunks.push(part);
				this.bytes += part.byteLength;
				this.budget.usedBytes += part.byteLength;
			}
			if (part.byteLength < data.byteLength) this.truncated = true;
		}
		retainText(text) {
			if (this.ended) return "";
			this.releaseBytes();
			this.ended = true;
			const room = Math.min(this.limit, this.budget.limit - this.budget.usedBytes);
			let end = 0;
			for (const character of text) {
				const point = character.codePointAt(0);
				const size = point <= 127 ? 1 : point <= 2047 ? 2 : point <= 65535 ? 3 : 4;
				if (this.bytes + size > room) break;
				this.bytes += size;
				end += character.length;
			}
			this.budget.usedBytes += this.bytes;
			if (end < text.length) this.truncated = true;
			return text.slice(0, end);
		}
		finish() {
			if (this.ended) return "";
			const bytes = new Uint8Array(this.bytes);
			let offset = 0;
			for (const chunk of this.chunks) {
				bytes.set(chunk, offset);
				offset += chunk.byteLength;
			}
			return this.retainText(new TextDecoder().decode(bytes));
		}
		release() {
			this.ended = true;
			this.releaseBytes();
		}
		releaseBytes() {
			this.budget.usedBytes -= this.bytes;
			this.bytes = 0;
			this.chunks = [];
		}
	};
	var FIREFOX_CAPABILITIES = {
		protocolVersion: 1,
		managedGroups: true,
		persistentOwnership: true,
		explicitTabs: true,
		isolatedExecution: true,
		existingTabControl: true,
		backend: "webextension",
		inputMode: "dom",
		snapshotMode: "dom-aria",
		executeMode: "dom-compatible",
		evaluateWorld: "isolated",
		supportedOperations: [...[
			"page.navigate",
			"page.back",
			"page.snapshot",
			"page.click",
			"page.fill",
			"page.evaluate",
			"page.screenshot",
			"page.network",
			"page.logs",
			"page.execute",
			"page.extract"
		]],
		/**
		* Image bytes are fetched by this extension's background, so `page.extract`
		* with images:'save' is advertised here: an extension that predates the
		* channel advertises nothing and the runtime refuses the mode instead of
		* sending a request it cannot answer.
		*/
		features: { assets: ["urls", "save"] },
		limitations: [
			"Firefox uses DOM interaction; input events are not browser-native trusted input.",
			"Snapshots use DOM/ARIA instead of the browser accessibility tree.",
			"Evaluate runs in an isolated content-script world; page globals are not ordinary globals.",
			"Execute supports the documented page/locator subset; CDP and browser/context control are unavailable.",
			"Network capture starts on request and retains bounded text bodies; console capture begins after attachment.",
			"CSS matching is native within each document or shadow root; use chained locators or role/label/text across open shadow hosts, not a single cross-shadow compound CSS selector.",
			"Without getBoxQuads, frame actions require untransformed, unambiguous content-box geometry; uncertain fractional dimensions or transforms are refused.",
			"Firefox may block popup or target=_blank effects of synthetic clicks; browser popup settings are not bypassed.",
			"Navigation completion uses browser events; already-loading tabs are refused before dispatch, and same-URL/no-op navigation without a confirming event times out without replay."
		]
	};
	var FirefoxResourceError = class extends Error {
		code;
		outcome;
		constructor(options) {
			super(options.message);
			this.code = options.code;
			this.outcome = options.outcome ?? "not-started";
		}
	};
	function assertFirefoxInjectionResult(options) {
		const result = options.results.find((entry) => {
			return entry.frameId === options.frameId;
		});
		if (!result) throw new Error("Firefox did not return the requested frame injection result; the document may have navigated");
		if (result.error) throw new Error(result.error.message);
	}
	function firefoxId(prefix) {
		return `${prefix}-${crypto.randomUUID()}`;
	}
	function firefoxScreenshotCleanupRequest(request) {
		return {
			...request,
			requestId: firefoxId("screenshot-cleanup"),
			timeoutMs: 5e3,
			command: { method: "screenshot.cleanup" }
		};
	}
	function isFirefoxRecord(value) {
		return value !== null && typeof value === "object" && !Array.isArray(value);
	}
	function firefoxPageSupported(raw) {
		if (!raw) return false;
		try {
			const url = new URL(raw);
			if (url.protocol !== "http:" && url.protocol !== "https:") return false;
			return ![
				"accounts-static.cdn.mozilla.net",
				"accounts.firefox.com",
				"addons.cdn.mozilla.net",
				"addons.mozilla.org",
				"api.accounts.firefox.com",
				"content.cdn.mozilla.net",
				"discovery.addons.mozilla.org",
				"oauth.accounts.firefox.com",
				"profile.accounts.firefox.com",
				"support.mozilla.org",
				"sync.services.mozilla.com"
			].includes(url.hostname);
		} catch {
			return false;
		}
	}
	function emptyFirefoxRegistry(options) {
		return {
			protocolVersion: 1,
			...options,
			revision: 0,
			backend: "webextension",
			capabilities: FIREFOX_CAPABILITIES,
			groups: [],
			tabs: [],
			ledger: []
		};
	}
	function validIdentity(record) {
		return [
			"sessionId",
			"profileId",
			"browserEpoch"
		].every((key) => {
			return typeof record[key] === "string" && record[key].length > 0 && record[key].length <= 256;
		}) && typeof record.revision === "number" && Number.isSafeInteger(record.revision) && record.revision >= 0 && [
			"ready",
			"released",
			"disconnected",
			"needs-rebind"
		].includes(String(record.state));
	}
	function parseFirefoxRegistry(raw) {
		if (!isFirefoxRecord(raw) || raw.protocolVersion !== 1 || raw.backend !== "webextension") return null;
		if (typeof raw.profileId !== "string" || !raw.profileId || typeof raw.browserEpoch !== "string" || !raw.browserEpoch || !Number.isSafeInteger(raw.revision) || Number(raw.revision) < 0) return null;
		if (!Array.isArray(raw.groups) || !Array.isArray(raw.tabs) || !Array.isArray(raw.ledger)) return null;
		for (const group of raw.groups) {
			if (!isFirefoxRecord(group) || !validIdentity(group) || typeof group.groupId !== "string" || !group.groupId || typeof group.name !== "string" || !group.name || group.profileId !== raw.profileId || Number(group.revision) > Number(raw.revision)) return null;
			if (group.chromeGroupId !== void 0 || group.browserGroupId !== void 0 && (!Number.isSafeInteger(group.browserGroupId) || Number(group.browserGroupId) < 0)) return null;
		}
		for (const tab of raw.tabs) {
			if (!isFirefoxRecord(tab) || !validIdentity(tab) || typeof tab.tabId !== "string" || !tab.tabId || typeof tab.groupId !== "string" || typeof tab.url !== "string" || typeof tab.title !== "string" || tab.profileId !== raw.profileId || Number(tab.revision) > Number(raw.revision)) return null;
			if (tab.chromeTabId !== -1 || !Number.isSafeInteger(tab.browserTabId) || Number(tab.browserTabId) < 0 || tab.targetId !== void 0 || tab.cdpSessionId !== void 0) return null;
			if (!raw.groups.find((candidate) => {
				return isFirefoxRecord(candidate) && candidate.groupId === tab.groupId && candidate.sessionId === tab.sessionId;
			})) return null;
		}
		const groupIds = new Set(raw.groups.map((group) => {
			return group.groupId;
		}));
		const tabIds = new Set(raw.tabs.map((tab) => {
			return tab.tabId;
		}));
		if (groupIds.size !== raw.groups.length || tabIds.size !== raw.tabs.length) return null;
		const physicalIds = /* @__PURE__ */ new Set();
		for (const tab of raw.tabs) {
			if (tab.state !== "ready" && tab.state !== "disconnected") continue;
			if (tab.browserEpoch !== raw.browserEpoch || physicalIds.has(tab.browserTabId)) return null;
			physicalIds.add(tab.browserTabId);
		}
		for (const entry of raw.ledger) {
			if (!isFirefoxRecord(entry) || typeof entry.sessionId !== "string" || typeof entry.requestId !== "string" || typeof entry.fingerprint !== "string" || !Number.isFinite(entry.createdAt) || entry.phase !== "pending" && entry.phase !== "completed") return null;
			if (entry.response !== void 0 && (!isFirefoxRecord(entry.response) || entry.response.requestId !== entry.requestId || typeof entry.response.ok !== "boolean")) return null;
		}
		return {
			...raw,
			capabilities: FIREFOX_CAPABILITIES
		};
	}
	function firefoxInventory(registry) {
		const { ledger: _ledger, ...inventory } = registry;
		return inventory;
	}
	function reconcileFirefoxRegistry(options) {
		const { registry, browserEpoch } = options;
		const revision = registry.revision + 1;
		if (registry.browserEpoch !== browserEpoch) return {
			...registry,
			browserEpoch,
			revision,
			groups: registry.groups.map((group) => {
				if (group.state === "released") return group;
				const { browserGroupId: _groupId, windowId: _windowId, ...rest } = group;
				return {
					...rest,
					state: "needs-rebind",
					revision
				};
			}),
			tabs: registry.tabs.map((tab) => {
				return tab.state === "released" ? tab : {
					...tab,
					state: "needs-rebind",
					revision
				};
			})
		};
		const observed = new Map(options.observedTabs.map((tab) => {
			return [tab.id, tab];
		}));
		const tabs = registry.tabs.map((tab) => {
			if (tab.state === "released" || tab.state === "needs-rebind") return tab;
			const actual = observed.get(tab.browserTabId);
			const group = registry.groups.find((candidate) => {
				return candidate.groupId === tab.groupId;
			});
			if (!actual || !group || group.state !== "ready" || group.browserGroupId !== void 0 && actual.groupId !== group.browserGroupId) return {
				...tab,
				state: "released",
				revision
			};
			return {
				...tab,
				url: actual.url ?? "",
				title: actual.title ?? "",
				state: "ready",
				revision
			};
		});
		return releaseFirefoxTabs({
			registry: {
				...registry,
				tabs
			},
			tabIds: []
		});
	}
	function ownedFirefoxTab(options) {
		const { registry } = options;
		const tab = registry.tabs.find((candidate) => {
			return candidate.tabId === options.tabId;
		});
		if (!tab) throw new FirefoxResourceError({
			code: "resource-not-found",
			message: `Unknown tab ${options.tabId}`
		});
		if (tab.sessionId !== options.sessionId) throw new FirefoxResourceError({
			code: "ownership-mismatch",
			message: "This tab belongs to another Pi session"
		});
		if (tab.state === "released") throw new FirefoxResourceError({
			code: "resource-released",
			message: "This tab was released; discover and explicitly attach it again"
		});
		if (tab.state === "needs-rebind" || tab.browserEpoch !== registry.browserEpoch) throw new FirefoxResourceError({
			code: "needs-rebind",
			message: "Firefox restarted; discover and attach the current tab again"
		});
		if (options.browserEpoch !== void 0 && options.browserEpoch !== registry.browserEpoch) throw new FirefoxResourceError({
			code: "needs-rebind",
			message: "The request belongs to an earlier Firefox run"
		});
		const group = registry.groups.find((candidate) => {
			return candidate.groupId === tab.groupId;
		});
		if (!group || group.sessionId !== options.sessionId || group.state !== "ready") throw new FirefoxResourceError({
			code: "resource-released",
			message: "The owning group is no longer ready"
		});
		if (tab.state !== "ready" || tab.browserTabId === void 0) throw new FirefoxResourceError({
			code: "profile-disconnected",
			message: "Firefox tab is not ready"
		});
		return tab;
	}
	function activeFirefoxTab(options) {
		return options.registry.tabs.find((tab) => {
			return tab.browserTabId === options.browserTabId && tab.browserEpoch === options.registry.browserEpoch && (tab.state === "ready" || tab.state === "disconnected");
		});
	}
	function releaseFirefoxTabs(options) {
		const revision = options.registry.revision + 1;
		const tabs = options.registry.tabs.map((tab) => {
			return options.tabIds.includes(tab.tabId) ? {
				...tab,
				state: "released",
				revision
			} : tab;
		});
		return {
			...options.registry,
			revision,
			tabs,
			groups: options.registry.groups.map((group) => {
				if (options.groupIds?.includes(group.groupId)) return {
					...group,
					state: "released",
					revision
				};
				if (group.browserGroupId !== void 0 && !tabs.some((tab) => {
					return tab.groupId === group.groupId && tab.state === "ready";
				})) {
					const { browserGroupId: _binding, windowId: _windowId, ...logical } = group;
					return {
						...logical,
						revision
					};
				}
				return group;
			})
		};
	}
	function firefoxRequestFingerprint(request) {
		const canonical = (value) => {
			if (Array.isArray(value)) return value.map(canonical);
			if (!isFirefoxRecord(value)) return value;
			return Object.fromEntries(Object.keys(value).sort().map((key) => {
				return [key, canonical(value[key])];
			}));
		};
		return JSON.stringify(canonical("operation" in request ? request.operation : {
			command: request.command,
			tabId: request.tabId,
			browserEpoch: request.browserEpoch
		}));
	}
	function firefoxFailure(options) {
		const error = options.error;
		return {
			requestId: options.requestId,
			ok: false,
			error: {
				code: error instanceof FirefoxResourceError ? error.code : "execution-failed",
				message: error instanceof Error ? error.message : String(error),
				outcome: error instanceof FirefoxResourceError ? error.outcome : options.outcome ?? "not-started"
			}
		};
	}
	//#endregion
	//#region src/firefox-network.ts
	var MAX_REQUESTS = 200;
	var MAX_BODY_BYTES = 64 * 1024;
	var MAX_CAPTURE_BYTES = 2 * 1024 * 1024;
	var BODY_NOTE = "Capture includes requests observed after start. Body accounting is limited to 64 KiB per body and 2 MiB per capture, including in-flight bytes and UTF-8 bytes of retained text (not an OS memory limit); binary, cached, service-worker and privileged responses may be unavailable.";
	var FirefoxNetwork = class {
		api;
		lookup;
		captures = /* @__PURE__ */ new Map();
		bodies = /* @__PURE__ */ new WeakMap();
		pending = /* @__PURE__ */ new Map();
		constructor(options) {
			this.api = options.api;
			this.lookup = options.lookup;
			const filter = { urls: ["<all_urls>"] };
			this.api.webRequest.onBeforeRequest.addListener((details) => {
				this.begin(details);
			}, filter, ["requestBody", "blocking"]);
			this.api.webRequest.onHeadersReceived.addListener((details) => {
				this.headers(details);
			}, filter, ["responseHeaders"]);
			this.api.webRequest.onCompleted.addListener((details) => {
				this.complete(details);
			}, filter);
			this.api.webRequest.onErrorOccurred.addListener((details) => {
				this.complete(details);
			}, filter);
		}
		current(browserTabId) {
			const tab = this.lookup(browserTabId);
			if (!tab) return void 0;
			const capture = this.captures.get(tab.tabId);
			return capture?.status === "active" && capture.sessionId === tab.sessionId && capture.browserTabId === browserTabId ? capture : void 0;
		}
		begin(details) {
			const browserTabId = details.tabId;
			const capture = this.current(browserTabId);
			const previous = this.pending.get(details.requestId);
			if (previous) {
				if (previous.stream) previous.row.bodyUnavailable ??= "Request redirected or its identifier was reused before the body completed";
				this.detach(previous);
			}
			if (!capture || capture.filter && !details.url.includes(capture.filter)) return;
			while (capture.rows.length >= MAX_REQUESTS) {
				const dropped = capture.rows.shift();
				if (!dropped) break;
				capture.droppedCount += 1;
				const bodies = this.bodies.get(dropped);
				bodies?.request.release();
				bodies?.response.release();
				const pending = this.pending.get(dropped.requestId);
				if (pending?.row === dropped) this.detach(pending);
			}
			const row = {
				requestId: details.requestId,
				url: details.url.slice(0, 8192),
				method: details.method,
				type: details.type,
				startedAt: details.timeStamp
			};
			const requestBody = capture.budget.createBody(MAX_BODY_BYTES);
			const responseBody = capture.budget.createBody(MAX_BODY_BYTES);
			this.bodies.set(row, {
				request: requestBody,
				response: responseBody
			});
			if (details.requestBody?.formData) row.requestBody = requestBody.retainText(JSON.stringify(details.requestBody.formData));
			else if (details.requestBody?.raw) {
				for (const part of details.requestBody.raw) if (part.bytes) requestBody.append(new Uint8Array(part.bytes));
				row.requestBody = requestBody.finish();
			}
			if (requestBody.truncated) row.bodyTruncated = true;
			capture.rows.push(row);
			const pending = {
				capture,
				row,
				body: responseBody,
				completed: false
			};
			this.pending.set(details.requestId, pending);
			if (!this.api.webRequest.filterResponseData) {
				row.bodyUnavailable = "Firefox response filtering API is unavailable";
				return;
			}
			try {
				const stream = this.api.webRequest.filterResponseData(details.requestId);
				pending.stream = stream;
				stream.ondata = (event) => {
					try {
						stream.write(event.data);
					} catch {
						row.bodyUnavailable = "Firefox ended the response stream during capture";
						this.detach(pending);
						return;
					}
					if (this.current(browserTabId) !== capture) {
						this.detach(pending);
						return;
					}
					if (pending.stream !== stream) return;
					pending.body.append(new Uint8Array(event.data));
					if (pending.body.truncated) row.bodyTruncated = true;
				};
				stream.onstop = () => {
					if (pending.stream !== stream) return;
					try {
						if (this.current(browserTabId) === capture && (!row.contentType || /^(text\/|application\/(?:[\w.+-]*json|[\w.+-]*xml|javascript|x-www-form-urlencoded))/i.test(row.contentType))) {
							row.responseBody = pending.body.finish();
							if (pending.body.truncated) row.bodyTruncated = true;
						} else {
							row.bodyUnavailable = "Non-text response or capture ended before the response body completed";
							pending.body.release();
						}
					} finally {
						pending.stream = void 0;
						if (pending.completed) this.forget(pending);
						stream.close();
					}
				};
				stream.onerror = () => {
					if (pending.stream !== stream) return;
					row.bodyUnavailable = "Firefox could not provide the response stream (for example cached or privileged content)";
					pending.body.release();
					pending.stream = void 0;
					if (pending.completed) this.forget(pending);
				};
			} catch {
				row.bodyUnavailable = "Firefox did not allow capturing this response body";
			}
		}
		headers(details) {
			const pending = this.pending.get(details.requestId);
			if (!pending || details.timeStamp < pending.row.startedAt || details.url.slice(0, 8192) !== pending.row.url || this.current(details.tabId) !== pending.capture) return;
			pending.row.status = details.statusCode;
			pending.row.contentType = details.responseHeaders?.find((header) => {
				return header.name.toLowerCase() === "content-type";
			})?.value;
		}
		complete(details) {
			const pending = this.pending.get(details.requestId);
			if (!pending || details.tabId !== pending.capture.browserTabId || details.timeStamp < pending.row.startedAt || details.url.slice(0, 8192) !== pending.row.url) return;
			if (this.current(details.tabId) === pending.capture) {
				pending.row.status = details.statusCode ?? pending.row.status;
				pending.row.error = details.error;
				pending.row.durationMs = Math.max(0, details.timeStamp - pending.row.startedAt);
			}
			pending.completed = true;
			if (details.error) this.detach(pending);
			else if (!pending.stream) this.forget(pending);
		}
		forget(pending) {
			if (this.pending.get(pending.row.requestId) === pending) this.pending.delete(pending.row.requestId);
		}
		detach(pending) {
			const stream = pending.stream;
			pending.stream = void 0;
			if (stream) pending.body.release();
			this.forget(pending);
			try {
				if (stream) {
					stream.ondata = null;
					stream.onstop = null;
					stream.onerror = null;
					stream.disconnect();
				}
			} catch {}
		}
		stopTab(options) {
			const capture = this.captures.get(options.tabId);
			if (!capture) return;
			capture.status = options.reason ? "interrupted" : "stopped";
			capture.reason = options.reason;
			for (const pending of this.pending.values()) {
				if (pending.capture !== capture) continue;
				if (pending.stream) pending.row.bodyUnavailable ??= "Capture stopped before the response completed";
				this.detach(pending);
			}
			if (options.release) {
				for (const row of capture.rows) {
					const bodies = this.bodies.get(row);
					bodies?.request.release();
					bodies?.response.release();
				}
				this.captures.delete(options.tabId);
			}
		}
		interrupt() {
			for (const capture of this.captures.values()) if (capture.status === "active") this.stopTab({
				tabId: capture.tabId,
				reason: "The runtime connection was lost; start capture again to resume"
			});
		}
		handle(options) {
			const { tab, action } = options;
			let capture = this.captures.get(tab.tabId);
			if (capture && capture.sessionId !== tab.sessionId) throw new Error("Network capture ownership mismatch");
			if (action === "start") {
				this.stopTab({
					tabId: tab.tabId,
					release: true
				});
				capture = {
					tabId: tab.tabId,
					sessionId: tab.sessionId,
					browserTabId: tab.browserTabId,
					captureId: firefoxId("capture"),
					status: "active",
					rows: [],
					budget: new FirefoxNetworkBudget(MAX_CAPTURE_BYTES),
					droppedCount: 0,
					filter: options.filter
				};
				this.captures.set(tab.tabId, capture);
			}
			if (action === "stop") this.stopTab({ tabId: tab.tabId });
			const metadata = capture ? {
				status: capture.status,
				captureId: capture.captureId,
				retainedCount: capture.rows.length,
				droppedCount: capture.droppedCount,
				...capture.reason ? { reason: capture.reason } : {}
			} : {
				status: "not-started",
				retainedCount: 0,
				droppedCount: 0
			};
			const rows = capture?.rows.filter((row) => {
				return !options.filter || row.url.includes(options.filter);
			}) ?? [];
			return {
				text: BODY_NOTE,
				value: JSON.parse(JSON.stringify(rows)),
				networkCapture: metadata
			};
		}
	};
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
	//#region src/runtime-endpoint.ts
	function stripRuntimeHostBrackets(host) {
		const normalized = host.trim().toLowerCase();
		if (normalized.startsWith("[") || normalized.endsWith("]")) {
			if (!normalized.startsWith("[") || !normalized.endsWith("]")) return void 0;
			return normalized.slice(1, -1);
		}
		return normalized;
	}
	function normalizeLoopbackRuntimeHost(host) {
		const normalized = stripRuntimeHostBrackets(host);
		if (normalized === void 0 || normalized.includes("://") || normalized.includes("/")) return;
		if (normalized === "localhost" || normalized === "::1") return normalized;
		if (normalized === "0:0:0:0:0:0:0:1") return "::1";
		const parts = normalized.split(".");
		if (parts.length !== 4 || parts[0] !== "127") return void 0;
		if (!parts.every((part) => {
			return /^\d{1,3}$/.test(part) && Number(part) <= 255;
		})) return void 0;
		return parts.map((part) => String(Number(part))).join(".");
	}
	function isLoopbackRuntimeHost(host) {
		return normalizeLoopbackRuntimeHost(host) !== void 0;
	}
	function formatRuntimeHostForUrl(host) {
		const loopbackHost = normalizeLoopbackRuntimeHost(host);
		if (loopbackHost) return loopbackHost.includes(":") ? `[${loopbackHost}]` : loopbackHost;
		let fallback = host.trim();
		if (fallback.startsWith("[") && fallback.endsWith("]")) fallback = fallback.slice(1, -1);
		return fallback.includes(":") ? `[${fallback}]` : fallback;
	}
	//#endregion
	//#region src/firefox-request-validation.ts
	/** Exported so the capability advertisement can be pinned to the operations this validator accepts. */
	var FIELDS = {
		"profiles.list": [],
		"groups.list": ["profileId"],
		"groups.create": ["profileId", "name"],
		"groups.rename": ["groupId", "name"],
		"groups.close": ["groupId"],
		"tabs.list": ["groupId", "sourceTabId"],
		"tabs.create": ["groupId", "url"],
		"tabs.discover": [
			"profileId",
			"windowId",
			"query",
			"includeManaged"
		],
		"tabs.attach": ["candidateId"],
		"tabs.activate": ["tabId"],
		"tabs.close": ["tabId"],
		"tabs.release": ["tabId"],
		"tab.resolve": ["tabId"],
		"session.release": [],
		"request.cancel": ["targetRequestId"],
		"page.navigate": ["tabId", "url"],
		"page.back": ["tabId"],
		"page.snapshot": [
			"tabId",
			"selector",
			"search",
			"full",
			"interactiveOnly"
		],
		"page.click": [
			"tabId",
			"selector",
			"snapshotId"
		],
		"page.fill": [
			"tabId",
			"selector",
			"value",
			"snapshotId"
		],
		"page.evaluate": ["tabId", "code"],
		"page.execute": ["tabId", "code"],
		"page.screenshot": [
			"tabId",
			"path",
			"fullPage",
			"labels"
		],
		"page.network": [
			"tabId",
			"action",
			"filter"
		],
		"page.logs": ["tabId", "limit"],
		"page.extract": [
			"tabId",
			"format",
			"selector",
			"search",
			"offset",
			"limit",
			"path",
			"images"
		]
	};
	function parseFirefoxBrowserRequest(raw) {
		if (!isFirefoxRecord(raw) || Object.keys(raw).some((key) => {
			return ![
				"requestId",
				"sessionId",
				"operation",
				"cwd",
				"timeoutMs"
			].includes(key);
		})) return null;
		for (const key of ["requestId", "sessionId"]) if (typeof raw[key] !== "string" || !raw[key].trim() || raw[key].length > 256) return null;
		if (raw.cwd !== void 0 && (typeof raw.cwd !== "string" || raw.cwd.length > 8192)) return null;
		if (raw.timeoutMs !== void 0 && (!Number.isSafeInteger(raw.timeoutMs) || Number(raw.timeoutMs) < 1 || Number(raw.timeoutMs) > 3e5)) return null;
		const op = raw.operation;
		if (!isFirefoxRecord(op) || typeof op.kind !== "string" || !Object.hasOwn(FIELDS, op.kind)) return null;
		const kind = op.kind;
		const fields = FIELDS[kind];
		if (Object.keys(op).some((key) => {
			return key !== "kind" && !fields.includes(key);
		})) return null;
		const booleans = [
			"includeManaged",
			"full",
			"fullPage",
			"interactiveOnly",
			"labels"
		];
		const numbers = ["windowId", "limit"];
		for (const key of fields) {
			const value = op[key];
			if (value === void 0) continue;
			if (booleans.includes(key)) {
				if (typeof value !== "boolean") return null;
			} else if (numbers.includes(key)) {
				if (!Number.isSafeInteger(value) || Number(value) < (key === "limit" ? 1 : 0) || Number(value) > (key === "limit" ? 1e3 : 2147483647)) return null;
			} else {
				const max = key === "code" ? 262144 : key === "value" ? 1048576 : key === "name" ? 200 : key.endsWith("Id") ? 256 : 8192;
				if (typeof value !== "string" || value.length > max) return null;
				if (key !== "value" && !value.trim()) return null;
			}
		}
		const required = [];
		if (kind.startsWith("page.") || [
			"tabs.activate",
			"tabs.close",
			"tabs.release",
			"tab.resolve"
		].includes(kind)) required.push("tabId");
		if ([
			"groups.rename",
			"groups.close",
			"tabs.create"
		].includes(kind)) required.push("groupId");
		if (kind === "groups.create") required.push("profileId", "name");
		if (kind === "groups.rename") required.push("name");
		if (kind === "tabs.attach") required.push("candidateId");
		if (kind === "request.cancel") required.push("targetRequestId");
		if (kind === "page.click" || kind === "page.fill") required.push("selector");
		if (kind === "page.fill") required.push("value");
		if (kind === "tabs.create" || kind === "page.navigate") required.push("url");
		if (kind === "page.evaluate" || kind === "page.execute") required.push("code");
		if (kind === "page.network" && ![
			"start",
			"list",
			"stop"
		].includes(String(op.action))) return null;
		if (required.some((key) => {
			return op[key] === void 0;
		})) return null;
		return raw;
	}
	var ASSET_REQUEST_FIELDS = [
		"requestId",
		"sessionId",
		"tabId",
		"browserEpoch",
		"targets"
	];
	var ASSET_TARGET_FIELDS = ["src", "alt"];
	var MAX_ASSET_IDENTITY_LENGTH = 256;
	/**
	* `browserAssetRequest`: the page.extract 'save' byte channel. Image bytes come
	* from this extension because only a background fetch carries the browser's
	* cookies and host permissions, so the request names the tab whose images are
	* being saved and is bounded exactly like every other Firefox request.
	*/
	function parseFirefoxAssetRequest(raw) {
		if (!isFirefoxRecord(raw) || Object.keys(raw).some((key) => !ASSET_REQUEST_FIELDS.includes(key))) return null;
		for (const key of [
			"requestId",
			"sessionId",
			"tabId",
			"browserEpoch"
		]) {
			const value = raw[key];
			if (typeof value !== "string" || !value.trim() || value.length > MAX_ASSET_IDENTITY_LENGTH) return null;
		}
		const targets = raw.targets;
		if (!Array.isArray(targets) || targets.length === 0 || targets.length > 20) return null;
		const parsed = [];
		for (const target of targets) {
			if (!isFirefoxRecord(target) || Object.keys(target).some((key) => !ASSET_TARGET_FIELDS.includes(key))) return null;
			if (!imageAssetUrl(target.src)) return null;
			if (target.alt !== void 0 && (typeof target.alt !== "string" || target.alt.length > 1e3)) return null;
			parsed.push({
				src: target.src,
				...target.alt !== void 0 ? { alt: target.alt } : {}
			});
		}
		return {
			requestId: raw.requestId,
			sessionId: raw.sessionId,
			tabId: raw.tabId,
			browserEpoch: raw.browserEpoch,
			targets: parsed
		};
	}
	/** Only web images may leave through this channel: never file:, data: or a browser-internal scheme. */
	function imageAssetUrl(value) {
		if (typeof value !== "string" || value.length === 0 || value.length > 8192) return false;
		try {
			const url = new URL(value);
			return url.protocol === "http:" || url.protocol === "https:";
		} catch {
			return false;
		}
	}
	//#endregion
	//#region src/firefox-background.ts
	var STORAGE_KEY = "piFirefoxRegistry";
	var PROFILE_KEY = "piFirefoxProfileId";
	var EPOCH_KEY = "piFirefoxBrowserEpoch";
	var LEDGER_LIMIT = 200;
	var MAX_RESPONSE_BYTES = 65536;
	var HOST = formatRuntimeHostForUrl("127.0.0.1");
	var PORT = 19989;
	var REQUEST_TIMEOUT = 3e4;
	var DOM_TIMEOUT = 5e3;
	var RECONNECT_ALARM = "pi-firefox-runtime-reconnect";
	var FRAME_ACTIONS = new Set([
		"click",
		"dblclick",
		"fill",
		"type",
		"press",
		"check",
		"uncheck",
		"setChecked",
		"selectOption",
		"hover"
	]);
	var FirefoxBackground = class {
		api;
		registry;
		queue = new KeyedSerialQueue();
		active = /* @__PURE__ */ new Map();
		revoked = /* @__PURE__ */ new Set();
		network;
		initialized;
		socket = null;
		unavailable;
		reconnectTimer;
		connecting = false;
		capabilities = FIREFOX_CAPABILITIES;
		browserName = "Firefox";
		token;
		constructor(api) {
			this.api = api;
			this.network = new FirefoxNetwork({
				api,
				lookup: (browserTabId) => {
					return this.registry && !this.revoked.has(browserTabId) ? activeFirefoxTab({
						registry: this.registry,
						browserTabId
					}) : void 0;
				}
			});
			this.bindEvents();
			this.initialized = this.initialize();
		}
		async initialize() {
			if (!isLoopbackRuntimeHost(HOST) || !Number.isSafeInteger(PORT) || PORT < 1 || PORT > 65535) throw new Error("Firefox runtime endpoint must be a valid loopback host and port");
			const profileStored = await this.api.storage.local.get(PROFILE_KEY);
			const profileId = typeof profileStored[PROFILE_KEY] === "string" && profileStored[PROFILE_KEY] ? String(profileStored[PROFILE_KEY]) : firefoxId("profile");
			await this.api.storage.local.set({ [PROFILE_KEY]: profileId });
			const epochStored = await this.api.storage.session.get(EPOCH_KEY);
			const browserEpoch = typeof epochStored[EPOCH_KEY] === "string" && epochStored[EPOCH_KEY] ? String(epochStored[EPOCH_KEY]) : firefoxId("epoch");
			await this.api.storage.session.set({ [EPOCH_KEY]: browserEpoch });
			const stored = await this.api.storage.local.get(STORAGE_KEY);
			const registry = stored[STORAGE_KEY] === void 0 ? emptyFirefoxRegistry({
				profileId,
				browserEpoch
			}) : parseFirefoxRegistry(stored[STORAGE_KEY]);
			if (!registry || registry.profileId !== profileId) throw new Error("Persisted Firefox ownership is malformed; refusing to overwrite it");
			this.registry = registry;
			await this.commit(reconcileFirefoxRegistry({
				registry,
				browserEpoch,
				observedTabs: await this.api.tabs.query({})
			}));
			const tokenStored = await this.api.storage.local.get(RUNTIME_TOKEN_STORAGE_KEY);
			this.token = normalizeRuntimeToken(tokenStored[RUNTIME_TOKEN_STORAGE_KEY]);
			this.browserName = (await this.api.runtime.getBrowserInfo()).name || "Firefox";
			await this.updateCapabilities();
			if (!await this.api.alarms.get(RECONNECT_ALARM)) await this.api.alarms.create(RECONNECT_ALARM, {
				delayInMinutes: 1,
				periodInMinutes: 1
			});
		}
		async start() {
			await this.initialized;
			await this.connect();
			for (const tab of this.registry.tabs) {
				if (tab.state !== "ready") continue;
				this.event(async () => {
					const current = activeFirefoxTab({
						registry: this.registry,
						browserTabId: tab.browserTabId
					});
					if (!current || this.revoked.has(tab.browserTabId)) return;
					await this.badge({
						tab: current,
						controlled: true
					});
				});
			}
		}
		bindEvents() {
			this.api.permissions.onAdded.addListener(() => {
				this.event(() => {
					return this.updateCapabilities();
				});
			});
			this.api.permissions.onRemoved.addListener(() => {
				this.event(() => {
					return this.updateCapabilities();
				});
			});
			this.api.runtime.onMessage.addListener((message, sender) => {
				if (sender.id !== this.api.runtime.id || sender.url !== this.api.runtime.getURL("firefox-popup.html") || !isFirefoxRecord(message) || message.type !== "piFirefoxReleaseTab" || !Number.isSafeInteger(message.browserTabId) || Number(message.browserTabId) < 0) return;
				const browserTabId = Number(message.browserTabId);
				this.revoked.add(browserTabId);
				for (const active of this.active.values()) active.context.checkNavigation?.();
				return this.queue.run("resources", async () => {
					try {
						await this.initialized;
						const tab = activeFirefoxTab({
							registry: this.registry,
							browserTabId
						});
						if (!tab) {
							this.revoked.delete(browserTabId);
							return {
								ok: true,
								released: false
							};
						}
						await this.release({ tabs: [tab] });
						return {
							ok: true,
							released: true
						};
					} catch (error) {
						return {
							ok: false,
							error: error instanceof Error ? error.message : String(error)
						};
					}
				});
			});
			this.api.tabs.onCreated.addListener((tab) => {
				this.event(() => {
					return this.inheritTab(tab);
				});
			});
			this.api.tabs.onUpdated.addListener((id, change, tab) => {
				if (this.registry) {
					const owned = activeFirefoxTab({
						registry: this.registry,
						browserTabId: id
					});
					const group = this.registry.groups.find((candidate) => {
						return candidate.groupId === owned?.groupId;
					});
					if (change.groupId !== void 0 && group?.browserGroupId !== void 0 && change.groupId !== group.browserGroupId) this.revoked.add(id);
				}
				this.event(async () => {
					const current = activeFirefoxTab({
						registry: this.registry,
						browserTabId: id
					});
					if (!current) return;
					const group = this.registry.groups.find((candidate) => {
						return candidate.groupId === current.groupId;
					});
					if (change.groupId !== void 0 && group?.browserGroupId !== void 0 && change.groupId !== group.browserGroupId) this.revoked.add(id);
					if (this.revoked.has(id)) {
						await this.release({ tabs: [current] });
						return;
					}
					const revision = this.registry.revision + 1;
					await this.commit({
						...this.registry,
						revision,
						tabs: this.registry.tabs.map((candidate) => {
							return candidate.tabId === current.tabId ? {
								...candidate,
								url: tab.url ?? "",
								title: tab.title ?? "",
								revision
							} : candidate;
						})
					});
					if (change.status === "complete" && firefoxPageSupported(tab.url)) await this.inject({ tab: current }).catch((error) => {
						console.warn("Firefox page instrumentation failed:", String(error));
					});
				});
			});
			this.api.tabs.onRemoved.addListener((id) => {
				this.revoked.add(id);
				this.event(async () => {
					const tab = activeFirefoxTab({
						registry: this.registry,
						browserTabId: id
					});
					if (tab) await this.release({ tabs: [tab] });
				});
			});
			this.api.action.onClicked.addListener((tab) => {
				const browserTabId = tab.id;
				if (browserTabId === void 0) return;
				if (this.registry && activeFirefoxTab({
					registry: this.registry,
					browserTabId
				})) this.revoked.add(browserTabId);
				this.event(async () => {
					const owned = activeFirefoxTab({
						registry: this.registry,
						browserTabId
					});
					if (!owned) {
						await this.connect();
						return;
					}
					this.revoked.add(browserTabId);
					await this.release({ tabs: [owned] });
				});
			});
			this.api.runtime.onStartup.addListener(() => {
				this.wakeConnection();
			});
			this.api.alarms.onAlarm.addListener((alarm) => {
				if (alarm.name === RECONNECT_ALARM) this.wakeConnection();
			});
		}
		wakeConnection() {
			this.initialized.then(() => {
				return this.connect();
			}).catch((error) => {
				console.error("Firefox runtime wakeup failed:", error instanceof Error ? error.message : String(error));
			});
		}
		event(task) {
			this.queue.run("resources", async () => {
				await this.initialized;
				await task();
			}).catch((error) => {
				console.error("Firefox resource event failed:", String(error));
			});
		}
		async commit(next) {
			try {
				await this.api.storage.local.set({ [STORAGE_KEY]: next });
			} catch (error) {
				this.unavailable = `Firefox ownership persistence failed: ${String(error)}`;
				this.disconnect();
				throw new FirefoxResourceError({
					code: "internal-error",
					message: this.unavailable,
					outcome: "unknown"
				});
			}
			this.registry = next;
			this.publish();
		}
		publish() {
			if (this.socket?.readyState === WebSocket.OPEN && !this.unavailable) this.socket.send(JSON.stringify({
				method: "browserInventory",
				params: {
					...firefoxInventory(this.registry),
					capabilities: this.capabilities
				}
			}));
		}
		disconnect() {
			for (const active of this.active.values()) {
				active.context.cancelled = true;
				this.cancelDom(active.context);
			}
			this.network.interrupt();
			const socket = this.socket;
			this.socket = null;
			socket?.close();
		}
		async connect() {
			if (this.unavailable || this.socket || this.connecting) return;
			this.connecting = true;
			if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
			try {
				const tokenStored = await this.api.storage.local.get(RUNTIME_TOKEN_STORAGE_KEY);
				this.token = normalizeRuntimeToken(tokenStored[RUNTIME_TOKEN_STORAGE_KEY]);
				const headers = {
					"Content-Type": "application/json",
					...buildRuntimeAuthHeaders(this.token)
				};
				const handshake = await fetch(`http://${HOST}:${PORT}/extension/firefox-handshake`, {
					method: "POST",
					headers,
					body: JSON.stringify({ installId: this.registry.profileId }),
					signal: AbortSignal.timeout(5e3)
				});
				if (!handshake.ok) throw new Error(`Firefox handshake failed (${handshake.status}); check the runtime and piBrowserToken when authentication is configured`);
				const result = await handshake.json();
				if (!isFirefoxRecord(result) || typeof result.ticket !== "string" || !result.ticket || result.ticket.length > 4096) throw new Error("Firefox handshake returned an invalid ticket");
				const url = new URL(`ws://${HOST}:${PORT}/extension`);
				url.searchParams.set("backend", "webextension");
				url.searchParams.set("ticket", result.ticket);
				url.searchParams.set("installId", this.registry.profileId);
				url.searchParams.set("browser", this.browserName);
				url.searchParams.set("v", this.api.runtime.getManifest().version);
				const socket = new WebSocket(url);
				this.socket = socket;
				const connectTimer = setTimeout(() => {
					if (socket.readyState !== WebSocket.OPEN) socket.close();
				}, 5e3);
				socket.onopen = () => {
					clearTimeout(connectTimer);
					if (this.socket !== socket) return;
					this.publish();
				};
				socket.onmessage = (event) => {
					this.receive({
						socket,
						data: event.data
					});
				};
				socket.onclose = () => {
					clearTimeout(connectTimer);
					if (this.socket !== socket) return;
					this.disconnect();
					this.reconnectTimer = setTimeout(() => {
						this.connect();
					}, 3e3);
				};
				socket.onerror = () => {
					socket.close();
				};
			} catch (error) {
				console.debug("Firefox runtime connection unavailable:", error instanceof Error ? error.message : String(error));
				this.reconnectTimer = setTimeout(() => {
					this.connect();
				}, 3e3);
			} finally {
				this.connecting = false;
			}
		}
		async updateCapabilities() {
			let available = false;
			try {
				available = await this.api.permissions.contains({ permissions: ["userScripts"] }) && typeof this.api.userScripts?.execute === "function";
			} catch {}
			this.capabilities = {
				...FIREFOX_CAPABILITIES,
				limitations: [...FIREFOX_CAPABILITIES.limitations ?? [], available ? "Evaluate uses a USER_SCRIPT sandbox without extension APIs." : "Evaluate requires Firefox 153+ and optional userScripts permission from the extension popup; other tools are available."]
			};
			this.publish();
		}
		async receive(options) {
			if (options.socket !== this.socket || typeof options.data !== "string" || options.data.length > 2 * 1024 * 1024) return;
			let message;
			try {
				message = JSON.parse(options.data);
			} catch {
				return;
			}
			if (!isFirefoxRecord(message)) return;
			if (message.method === "ping") {
				keepFirefoxBackgroundActive(this.api);
				if (options.socket === this.socket && options.socket.readyState === WebSocket.OPEN) options.socket.send(JSON.stringify({ method: "pong" }));
				return;
			}
			if (!Number.isSafeInteger(message.id) || Number(message.id) < 0) return;
			let response;
			if (message.method === "browserRequest") {
				const request = parseFirefoxBrowserRequest(message.params);
				response = request ? await this.handle(request) : firefoxFailure({
					requestId: this.rawRequestId(message.params),
					error: new FirefoxResourceError({
						code: "invalid-request",
						message: "Malformed Firefox browser request"
					})
				});
			} else if (message.method === "browserDomRequest") {
				const request = parseBrowserDomRequest(message.params);
				response = request ? await this.handleDom(request) : firefoxFailure({
					requestId: this.rawRequestId(message.params),
					error: new FirefoxResourceError({
						code: "invalid-request",
						message: "Malformed Firefox DOM request"
					})
				});
			} else if (message.method === "browserAssetRequest") {
				const request = parseFirefoxAssetRequest(message.params);
				response = request ? await this.assets(request) : {
					requestId: this.rawRequestId(message.params),
					assets: [],
					error: "Malformed Firefox asset request"
				};
			} else {
				options.socket.send(JSON.stringify({
					id: message.id,
					error: "Firefox ordinary extension does not implement CDP commands"
				}));
				return;
			}
			if (this.socket === options.socket && options.socket.readyState === WebSocket.OPEN) options.socket.send(JSON.stringify({
				id: message.id,
				result: response
			}));
		}
		/**
		* Fetches image bytes for the tab that asked for them. The channel is bound to
		* an owned, ready tab so a session can only save images from a page it holds,
		* and a failure is reported for the whole batch instead of throwing.
		*/
		async assets(request) {
			try {
				ownedFirefoxTab({
					registry: this.registry,
					sessionId: request.sessionId,
					tabId: request.tabId,
					browserEpoch: request.browserEpoch
				});
				return await fetchFirefoxAssets({ request });
			} catch (error) {
				const message = error instanceof Error ? error.message : String(error);
				return {
					requestId: request.requestId,
					assets: [],
					error: (message || "image fetch failed").slice(0, MAX_FIREFOX_ASSET_REASON_LENGTH)
				};
			}
		}
		rawRequestId(raw) {
			return isFirefoxRecord(raw) && typeof raw.requestId === "string" ? raw.requestId.slice(0, 256) : "invalid-request";
		}
		key(options) {
			return `${options.sessionId}\0${options.requestId}`;
		}
		assertContinue(context) {
			if (this.unavailable) throw new FirefoxResourceError({
				code: "internal-error",
				message: this.unavailable
			});
			if (context.cancelled) throw new FirefoxResourceError({
				code: context.timedOut ? "timeout" : "cancelled",
				message: context.timedOut ? "Firefox operation timed out" : "Firefox operation was cancelled",
				outcome: context.started ? "unknown" : "not-started"
			});
			if (context.browserTabId !== void 0 && this.revoked.has(context.browserTabId)) throw new FirefoxResourceError({
				code: "resource-released",
				message: "The user released or closed this tab",
				outcome: context.started ? "unknown" : "not-started"
			});
		}
		cancelDom(context) {
			context.checkNavigation?.();
			if (context.browserTabId === void 0) return;
			this.api.scripting.executeScript({
				target: {
					tabId: context.browserTabId,
					frameIds: [context.frameId ?? 0]
				},
				func: (requestId) => {
					globalThis.__piFirefoxDom?.cancel(requestId);
				},
				args: [context.requestId],
				injectImmediately: true
			}).catch(() => {});
			try {
				if (context.tabId && this.api.userScripts?.execute) this.api.userScripts.execute({
					target: {
						tabId: context.browserTabId,
						frameIds: [context.frameId ?? 0]
					},
					world: "USER_SCRIPT",
					worldId: `pi-browser-evaluate-${context.tabId}`,
					injectImmediately: true,
					js: [{ code: `globalThis.__piFirefoxDom?.cancel(${JSON.stringify(context.requestId)})` }]
				}).catch(() => {});
			} catch {}
		}
		runTracked(options) {
			const { request } = options;
			const fingerprint = firefoxRequestFingerprint(request);
			const key = this.key(request);
			const active = this.active.get(key);
			if (active) return active.fingerprint === fingerprint ? active.promise : Promise.resolve(firefoxFailure({
				requestId: request.requestId,
				error: new FirefoxResourceError({
					code: "invalid-request",
					message: "requestId was reused with a different payload"
				})
			}));
			const context = {
				requestId: request.requestId,
				sessionId: request.sessionId,
				cancelled: false,
				timedOut: false,
				started: false
			};
			const timeout = setTimeout(() => {
				context.cancelled = true;
				context.timedOut = true;
				this.cancelDom(context);
			}, Math.min(request.timeoutMs ?? REQUEST_TIMEOUT, 3e5));
			const promise = this.queue.run("resources", async () => {
				let response;
				let recorded = false;
				try {
					this.assertContinue(context);
					const entry = this.registry.ledger.find((candidate) => {
						return candidate.requestId === request.requestId && candidate.sessionId === request.sessionId;
					});
					if (entry) {
						if (entry.fingerprint !== fingerprint) throw new FirefoxResourceError({
							code: "invalid-request",
							message: "requestId was reused with a different payload"
						});
						if (entry.response) return entry.response;
						throw new FirefoxResourceError({
							code: "outcome-unknown",
							message: "This request was already started; it will not be replayed",
							outcome: "unknown"
						});
					}
					const ledger = this.registry.ledger.slice(-(LEDGER_LIMIT - 1));
					ledger.push({
						requestId: request.requestId,
						sessionId: request.sessionId,
						fingerprint,
						phase: "pending",
						createdAt: Date.now()
					});
					await this.commit({
						...this.registry,
						ledger
					});
					recorded = true;
					this.assertContinue(context);
					const data = await options.action(context);
					this.assertContinue(context);
					response = {
						requestId: request.requestId,
						ok: true,
						data
					};
				} catch (error) {
					if (error instanceof FirefoxResourceError && error.code === "timeout") {
						context.cancelled = true;
						context.timedOut = true;
						this.cancelDom(context);
					}
					response = firefoxFailure({
						requestId: request.requestId,
						error,
						outcome: context.started ? "unknown" : "not-started"
					});
				}
				if (!this.unavailable && recorded) {
					const retained = JSON.stringify(response).length <= MAX_RESPONSE_BYTES ? response : firefoxFailure({
						requestId: request.requestId,
						error: new FirefoxResourceError({
							code: "outcome-unknown",
							message: "Request already completed; its large result was not retained and the action will not be replayed",
							outcome: "unknown"
						})
					});
					await this.commit({
						...this.registry,
						ledger: this.registry.ledger.map((entry) => {
							return entry.requestId === request.requestId && entry.sessionId === request.sessionId ? {
								...entry,
								phase: "completed",
								response: retained
							} : entry;
						})
					}).catch((error) => {
						response = firefoxFailure({
							requestId: request.requestId,
							error,
							outcome: "unknown"
						});
					});
				}
				return response;
			}).finally(() => {
				clearTimeout(timeout);
				this.active.delete(key);
			});
			this.active.set(key, {
				context,
				fingerprint,
				promise
			});
			return promise;
		}
		handle(request) {
			if (request.operation.kind === "request.cancel") {
				const active = this.active.get(this.key({
					sessionId: request.sessionId,
					requestId: request.operation.targetRequestId
				}));
				if (active) {
					active.context.cancelled = true;
					this.cancelDom(active.context);
				}
				return Promise.resolve({
					requestId: request.requestId,
					ok: true,
					data: { value: {
						cancelled: Boolean(active),
						outcome: active?.context.started ? "unknown" : "not-started"
					} }
				});
			}
			if (request.operation.kind === "session.release") {
				for (const active of this.active.values()) if (active.context.sessionId === request.sessionId) {
					active.context.cancelled = true;
					this.cancelDom(active.context);
				}
			}
			return this.runTracked({
				request,
				action: (context) => {
					return this.operation({
						request,
						context
					});
				}
			});
		}
		handleDom(request) {
			return this.runTracked({
				request,
				action: async (context) => {
					if (request.command.method === "operation") {
						if (request.command.operation.tabId !== request.tabId) throw new FirefoxResourceError({
							code: "ownership-mismatch",
							message: "Nested operation tabId does not match its execution lease"
						});
						await this.resolve({
							sessionId: request.sessionId,
							tabId: request.tabId,
							browserEpoch: request.browserEpoch,
							context
						});
						return this.operation({
							request: {
								requestId: request.requestId,
								sessionId: request.sessionId,
								operation: request.command.operation,
								timeoutMs: request.timeoutMs
							},
							context
						});
					}
					const tab = await this.resolve({
						sessionId: request.sessionId,
						tabId: request.tabId,
						browserEpoch: request.browserEpoch,
						context
					});
					return this.dom({
						request,
						tab,
						context
					});
				}
			});
		}
		group(options) {
			const group = this.registry.groups.find((candidate) => {
				return candidate.groupId === options.groupId;
			});
			if (!group) throw new FirefoxResourceError({
				code: "resource-not-found",
				message: `Unknown group ${options.groupId}`
			});
			if (group.sessionId !== options.sessionId) throw new FirefoxResourceError({
				code: "ownership-mismatch",
				message: "This group belongs to another Pi session"
			});
			if (group.state === "released") throw new FirefoxResourceError({
				code: "resource-released",
				message: "This group was released"
			});
			if (!options.allowInactive && (group.state !== "ready" || group.browserEpoch !== this.registry.browserEpoch)) throw new FirefoxResourceError({
				code: "needs-rebind",
				message: "This group belongs to an earlier Firefox run; create a new group"
			});
			return group;
		}
		async resolve(options) {
			this.assertContinue(options.context);
			let tab = ownedFirefoxTab({
				registry: this.registry,
				...options
			});
			options.context.browserTabId = tab.browserTabId;
			options.context.tabId = tab.tabId;
			this.assertContinue(options.context);
			const actual = await this.api.tabs.get(tab.browserTabId).catch(() => {
				return null;
			});
			this.assertContinue(options.context);
			tab = ownedFirefoxTab({
				registry: this.registry,
				...options
			});
			const group = this.group({
				sessionId: options.sessionId,
				groupId: tab.groupId
			});
			if (!actual || group.browserGroupId !== void 0 && actual.groupId !== group.browserGroupId) {
				await this.release({ tabs: [tab] });
				throw new FirefoxResourceError({
					code: "resource-released",
					message: "The Firefox tab was closed or moved out of its managed group"
				});
			}
			if (tab.url !== (actual.url ?? "") || tab.title !== (actual.title ?? "")) {
				const revision = this.registry.revision + 1;
				tab = {
					...tab,
					url: actual.url ?? "",
					title: actual.title ?? "",
					revision
				};
				const updated = tab;
				await this.commit({
					...this.registry,
					revision,
					tabs: this.registry.tabs.map((candidate) => {
						return candidate.tabId === updated.tabId ? updated : candidate;
					})
				});
			}
			this.assertContinue(options.context);
			return tab;
		}
		async operation(options) {
			const { request, context } = options;
			const op = request.operation;
			switch (op.kind) {
				case "profiles.list": return { profiles: [{
					profileId: this.registry.profileId,
					browser: this.browserName,
					label: this.browserName,
					connected: true,
					browserEpoch: this.registry.browserEpoch,
					capabilities: this.capabilities
				}] };
				case "groups.list": return { groups: this.registry.groups.filter((group) => {
					return group.sessionId === request.sessionId && group.state !== "released" && (!op.profileId || op.profileId === group.profileId);
				}) };
				case "groups.create": {
					if (op.profileId !== this.registry.profileId) throw new FirefoxResourceError({
						code: "ownership-mismatch",
						message: "This Firefox profile does not match profileId"
					});
					context.started = true;
					const group = this.makeGroup({
						sessionId: request.sessionId,
						name: op.name.trim(),
						origin: "task"
					});
					await this.commit({
						...this.registry,
						revision: group.revision,
						groups: [...this.registry.groups, group]
					});
					return { group };
				}
				case "groups.rename": {
					const group = this.group({
						sessionId: request.sessionId,
						groupId: op.groupId
					});
					context.started = true;
					if (group.browserGroupId !== void 0 && this.api.tabGroups) await this.api.tabGroups.update(group.browserGroupId, { title: op.name.trim() });
					this.assertContinue(context);
					const renamed = {
						...group,
						name: op.name.trim(),
						revision: this.registry.revision + 1
					};
					await this.commit({
						...this.registry,
						revision: renamed.revision,
						groups: this.registry.groups.map((candidate) => {
							return candidate.groupId === group.groupId ? renamed : candidate;
						})
					});
					return { group: renamed };
				}
				case "groups.close": {
					const group = this.group({
						sessionId: request.sessionId,
						groupId: op.groupId,
						allowInactive: true
					});
					const tabs = this.registry.tabs.filter((tab) => {
						return tab.groupId === group.groupId && tab.state !== "released";
					});
					context.started = true;
					const physical = tabs.filter((tab) => {
						return tab.state === "ready" && tab.browserEpoch === this.registry.browserEpoch && !this.revoked.has(tab.browserTabId);
					});
					for (const tab of physical) {
						this.assertContinue(context);
						const live = await this.resolve({
							sessionId: request.sessionId,
							tabId: tab.tabId,
							context
						});
						await this.api.tabs.remove(live.browserTabId);
						context.browserTabId = void 0;
					}
					await this.release({
						tabs,
						groupIds: [group.groupId]
					});
					return {
						text: "Group closed",
						group: this.registry.groups.find((candidate) => {
							return candidate.groupId === group.groupId;
						})
					};
				}
				case "tabs.list":
					if (op.groupId) this.group({
						sessionId: request.sessionId,
						groupId: op.groupId,
						allowInactive: true
					});
					if (op.sourceTabId) {
						const source = this.registry.tabs.find((tab) => {
							return tab.tabId === op.sourceTabId;
						});
						if (!source || source.sessionId !== request.sessionId) throw new FirefoxResourceError({
							code: "ownership-mismatch",
							message: "sourceTabId does not belong to this session"
						});
					}
					return { tabs: this.registry.tabs.filter((tab) => {
						return tab.sessionId === request.sessionId && tab.state !== "released" && (!op.groupId || tab.groupId === op.groupId) && (!op.sourceTabId || tab.sourceTabId === op.sourceTabId);
					}) };
				case "tabs.discover": return this.discover({
					request,
					operation: op
				});
				case "tabs.attach": return this.attach({
					request,
					candidateId: op.candidateId,
					context
				});
				case "tabs.create": {
					const group = this.group({
						sessionId: request.sessionId,
						groupId: op.groupId
					});
					this.requirePage(op.url);
					context.started = true;
					const actual = await this.api.tabs.create({
						url: op.url,
						active: false,
						...group.windowId !== void 0 ? { windowId: group.windowId } : {}
					});
					if (actual.id === void 0) throw new Error("Firefox did not return the created tab ID");
					let tab = this.makeTab({
						actual,
						group,
						origin: "task"
					});
					await this.commit({
						...this.registry,
						revision: tab.revision,
						tabs: [...this.registry.tabs, tab]
					});
					context.browserTabId = tab.browserTabId;
					context.tabId = tab.tabId;
					this.assertContinue(context);
					tab = await this.bindTaskGroup({
						tab,
						group,
						context
					});
					await this.badge({
						tab,
						controlled: true
					});
					if (actual.status === "complete" && firefoxPageSupported(actual.url)) await this.inject({ tab }).catch((error) => {
						console.warn("Firefox page instrumentation failed:", String(error));
					});
					return { tab };
				}
				case "session.release": {
					const tabs = this.registry.tabs.filter((tab) => {
						return tab.sessionId === request.sessionId && tab.state === "ready";
					});
					for (const tab of tabs) {
						this.network.stopTab({
							tabId: tab.tabId,
							reason: "Pi session execution was released"
						});
						await this.invalidate(tab);
					}
					return { text: "Firefox execution state released; owned groups and tabs remain available" };
				}
				case "request.cancel": return { text: "No active request" };
				default: break;
			}
			if (op.kind === "tabs.release" || op.kind === "tabs.close") {
				const tab = this.registry.tabs.find((candidate) => {
					return candidate.tabId === op.tabId;
				});
				if (!tab) throw new FirefoxResourceError({
					code: "resource-not-found",
					message: "Unknown tab"
				});
				if (tab.sessionId !== request.sessionId) throw new FirefoxResourceError({
					code: "ownership-mismatch",
					message: "This tab belongs to another session"
				});
				if (tab.state === "released") return { tab };
				context.started = true;
				if (op.kind === "tabs.close" && tab.state === "ready" && tab.browserEpoch === this.registry.browserEpoch && !this.revoked.has(tab.browserTabId)) {
					const live = await this.resolve({
						sessionId: request.sessionId,
						tabId: tab.tabId,
						context
					});
					await this.api.tabs.remove(live.browserTabId);
					context.browserTabId = void 0;
				}
				await this.release({ tabs: [tab] });
				return { tab: this.registry.tabs.find((candidate) => {
					return candidate.tabId === tab.tabId;
				}) };
			}
			if (!("tabId" in op)) throw new FirefoxResourceError({
				code: "invalid-request",
				message: "A page operation requires an explicit tabId"
			});
			const tab = await this.resolve({
				sessionId: request.sessionId,
				tabId: op.tabId,
				context
			});
			if (op.kind === "tab.resolve") return { tab };
			if (op.kind === "tabs.activate") {
				context.started = true;
				const actual = await this.api.tabs.update(tab.browserTabId, { active: true });
				this.assertContinue(context);
				await this.api.windows.update(actual.windowId, { focused: true });
				return {
					tab,
					pageInfo: {
						tabId: tab.tabId,
						url: actual.url ?? tab.url,
						title: actual.title
					}
				};
			}
			if (op.kind === "page.navigate" || op.kind === "page.back") {
				if (op.kind === "page.navigate") this.requirePage(op.url);
				else this.requirePage(tab.url);
				context.started = true;
				await this.invalidate(tab);
				this.assertContinue(context);
				const actual = await this.waitNavigation({
					tab,
					context,
					operation: op
				});
				return {
					text: op.kind === "page.navigate" ? "Navigated" : "Went back in Firefox history",
					pageInfo: {
						tabId: tab.tabId,
						url: actual.url ?? "",
						title: actual.title
					}
				};
			}
			if (op.kind === "page.network") {
				if (op.action !== "list") context.started = true;
				return {
					...this.network.handle({
						tab,
						action: op.action,
						filter: op.filter
					}),
					pageInfo: {
						tabId: tab.tabId,
						url: tab.url,
						title: tab.title
					}
				};
			}
			if (op.kind === "page.screenshot") return this.screenshot({
				request,
				tab,
				context,
				fullPage: op.fullPage,
				labels: op.labels
			});
			if (op.kind === "page.execute") throw new FirefoxResourceError({
				code: "unsupported-capability",
				message: "Firefox execute must run in the isolated local runtime worker"
			});
			this.requirePage(tab.url);
			let command;
			switch (op.kind) {
				case "page.snapshot":
					command = {
						method: "snapshot",
						selector: op.selector,
						search: op.search,
						full: op.full,
						interactiveOnly: op.interactiveOnly
					};
					break;
				case "page.click":
					command = {
						method: "click",
						selector: op.selector,
						snapshotId: op.snapshotId
					};
					break;
				case "page.fill":
					command = {
						method: "fill",
						selector: op.selector,
						snapshotId: op.snapshotId,
						value: op.value
					};
					break;
				case "page.evaluate":
					command = {
						method: "evaluate",
						code: op.code
					};
					break;
				case "page.logs":
					command = {
						method: "logs",
						limit: op.limit
					};
					break;
				default: throw new FirefoxResourceError({
					code: "unsupported-capability",
					message: "This Firefox operation is unavailable"
				});
			}
			return this.dom({
				request: {
					requestId: request.requestId,
					sessionId: request.sessionId,
					tabId: tab.tabId,
					browserEpoch: this.registry.browserEpoch,
					command,
					timeoutMs: request.timeoutMs
				},
				tab,
				context
			});
		}
		makeGroup(options) {
			return {
				groupId: firefoxId("group"),
				sessionId: options.sessionId,
				profileId: this.registry.profileId,
				name: options.name.slice(0, 200) || "Existing tab",
				state: "ready",
				browserEpoch: this.registry.browserEpoch,
				revision: this.registry.revision + 1,
				origin: options.origin
			};
		}
		makeTab(options) {
			if (options.actual.id === void 0) throw new Error("Firefox tab ID is missing");
			return {
				tabId: firefoxId("tab"),
				groupId: options.group.groupId,
				sessionId: options.group.sessionId,
				profileId: this.registry.profileId,
				url: options.actual.url ?? "",
				title: options.actual.title ?? "",
				state: "ready",
				browserEpoch: this.registry.browserEpoch,
				revision: this.registry.revision + 1,
				chromeTabId: -1,
				browserTabId: options.actual.id,
				origin: options.origin,
				...options.sourceTabId ? { sourceTabId: options.sourceTabId } : {}
			};
		}
		requirePage(url) {
			if (!firefoxPageSupported(url)) throw new FirefoxResourceError({
				code: "unsupported-capability",
				message: "Firefox extensions cannot control this URL. Use an HTTP(S) page outside privileged browser/Mozilla pages; Firefox may restrict additional domains."
			});
		}
		async discover(options) {
			const op = options.operation;
			if (op.profileId && op.profileId !== this.registry.profileId) return { candidates: [] };
			const actualTabs = await this.api.tabs.query(op.windowId === void 0 ? {} : { windowId: op.windowId });
			const windows = new Map((await this.api.windows.getAll()).map((window) => {
				return [window.id, window];
			}));
			const candidates = [];
			for (const actual of actualTabs) {
				if (actual.id === void 0) continue;
				const owner = activeFirefoxTab({
					registry: this.registry,
					browserTabId: actual.id
				});
				if (op.includeManaged === false && owner) continue;
				if (op.query && !`${actual.title ?? ""}\n${actual.url ?? ""}`.toLowerCase().includes(op.query.toLowerCase())) continue;
				const supported = firefoxPageSupported(actual.url);
				const ours = owner?.sessionId === options.request.sessionId;
				candidates.push({
					candidateId: buildFirefoxTabCandidateId({
						profileId: this.registry.profileId,
						browserEpoch: this.registry.browserEpoch,
						browserTabId: actual.id
					}),
					profileId: this.registry.profileId,
					profileLabel: this.browserName,
					browser: this.browserName,
					browserEpoch: this.registry.browserEpoch,
					windowId: actual.windowId,
					active: actual.active,
					windowFocused: windows.get(actual.windowId)?.focused ?? false,
					chromeTabId: -1,
					browserTabId: actual.id,
					backend: "webextension",
					url: actual.url ?? "",
					title: actual.title ?? "",
					managed: Boolean(owner),
					ownedByThisSession: ours,
					...ours ? { tabId: owner.tabId } : {},
					attachable: supported && (!owner || ours),
					...!supported ? { reason: "restricted-url" } : owner && !ours ? { reason: "owned-by-other-session" } : {}
				});
			}
			return { candidates };
		}
		async attach(options) {
			const candidate = parseBrowserTabCandidateId(options.candidateId);
			if (!candidate || candidate.backend !== "webextension") throw new FirefoxResourceError({
				code: "invalid-request",
				message: "Run tabs.discover to obtain a Firefox candidateId"
			});
			if (candidate.profileId !== this.registry.profileId) throw new FirefoxResourceError({
				code: "ownership-mismatch",
				message: "This candidate belongs to another Firefox profile"
			});
			if (candidate.browserEpoch !== this.registry.browserEpoch) throw new FirefoxResourceError({
				code: "needs-rebind",
				message: "This candidate is from an earlier Firefox run; discover again"
			});
			this.assertContinue(options.context);
			const actual = await this.api.tabs.get(candidate.browserTabId);
			this.requirePage(actual.url ?? "");
			const owner = activeFirefoxTab({
				registry: this.registry,
				browserTabId: candidate.browserTabId
			});
			if (owner) {
				if (owner.sessionId !== options.request.sessionId) throw new FirefoxResourceError({
					code: "ownership-mismatch",
					message: "This Firefox tab is controlled by another Pi session"
				});
				return { tab: await this.resolve({
					sessionId: options.request.sessionId,
					tabId: owner.tabId,
					context: options.context
				}) };
			}
			this.assertContinue(options.context);
			options.context.started = true;
			assertFirefoxInjectionResult({
				results: await this.browserDeadline(this.api.scripting.executeScript({
					target: { tabId: candidate.browserTabId },
					files: ["firefox-dom.js"],
					injectImmediately: true
				})),
				frameId: 0
			});
			this.assertContinue(options.context);
			const group = this.makeGroup({
				sessionId: options.request.sessionId,
				name: actual.title || "Existing Firefox tab",
				origin: "existing"
			});
			const tab = this.makeTab({
				actual,
				group,
				origin: "existing"
			});
			this.revoked.delete(candidate.browserTabId);
			await this.commit({
				...this.registry,
				revision: tab.revision,
				groups: [...this.registry.groups, group],
				tabs: [...this.registry.tabs, tab]
			});
			await this.badge({
				tab,
				controlled: true
			});
			return {
				group,
				tab,
				pageInfo: {
					tabId: tab.tabId,
					url: tab.url,
					title: tab.title
				}
			};
		}
		async bindTaskGroup(options) {
			const { tab, group } = options;
			if (!this.api.tabs.group || !this.api.tabGroups || group.origin === "existing") return tab;
			if (options.context) this.assertContinue(options.context);
			const browserGroupId = await this.api.tabs.group({
				tabIds: [tab.browserTabId],
				...group.browserGroupId !== void 0 ? { groupId: group.browserGroupId } : {}
			});
			const actual = await this.api.tabs.get(tab.browserTabId);
			const revision = this.registry.revision + 1;
			await this.commit({
				...this.registry,
				revision,
				groups: this.registry.groups.map((candidate) => {
					return candidate.groupId === group.groupId ? {
						...candidate,
						browserGroupId,
						windowId: actual.windowId,
						revision
					} : candidate;
				})
			});
			if (options.context) this.assertContinue(options.context);
			await this.api.tabGroups.update(browserGroupId, { title: group.name });
			return tab;
		}
		async inheritTab(actual) {
			if (actual.id === void 0 || actual.openerTabId === void 0 || this.revoked.has(actual.openerTabId)) return;
			const source = activeFirefoxTab({
				registry: this.registry,
				browserTabId: actual.openerTabId
			});
			if (!source || source.state !== "ready" || activeFirefoxTab({
				registry: this.registry,
				browserTabId: actual.id
			})) return;
			if (this.registry.tabs.some((tab) => {
				return tab.browserTabId === actual.id && tab.browserEpoch === this.registry.browserEpoch && tab.state === "released";
			})) return;
			const group = this.group({
				sessionId: source.sessionId,
				groupId: source.groupId
			});
			const tab = this.makeTab({
				actual,
				group,
				origin: source.origin ?? "task",
				sourceTabId: source.tabId
			});
			await this.commit({
				...this.registry,
				revision: tab.revision,
				tabs: [...this.registry.tabs, tab]
			});
			await this.bindTaskGroup({
				tab,
				group
			});
			await this.badge({
				tab,
				controlled: true
			});
			if (firefoxPageSupported(actual.url)) await this.inject({ tab });
		}
		async badge(options) {
			if (options.tab.browserTabId === void 0) return;
			await Promise.allSettled([this.api.action.setBadgeText({
				tabId: options.tab.browserTabId,
				text: options.controlled ? "Pi" : ""
			}), this.api.action.setTitle({
				tabId: options.tab.browserTabId,
				title: options.controlled ? "Pi Browser Use: click to release this tab" : "Pi Browser Use for Firefox"
			})]);
		}
		async release(options) {
			for (const tab of options.tabs) if (tab.browserEpoch === this.registry.browserEpoch && tab.browserTabId !== void 0) this.revoked.add(tab.browserTabId);
			await this.commit(releaseFirefoxTabs({
				registry: this.registry,
				tabIds: options.tabs.map((tab) => {
					return tab.tabId;
				}),
				groupIds: options.groupIds
			}));
			for (const tab of options.tabs) {
				this.network.stopTab({
					tabId: tab.tabId,
					release: true
				});
				if (tab.browserEpoch !== this.registry.browserEpoch || tab.state === "needs-rebind") continue;
				for (const active of this.active.values()) if (active.context.browserTabId === tab.browserTabId) this.cancelDom(active.context);
				await this.script({
					browserTabId: tab.browserTabId,
					allFrames: true,
					request: {
						requestId: firefoxId("dispose"),
						sessionId: tab.sessionId,
						tabId: tab.tabId,
						browserEpoch: this.registry.browserEpoch,
						command: { method: "dispose" }
					}
				}).catch(() => {});
				try {
					if (this.api.userScripts?.execute) await this.browserDeadline(this.api.userScripts.execute({
						target: {
							tabId: tab.browserTabId,
							allFrames: true
						},
						world: "USER_SCRIPT",
						worldId: `pi-browser-evaluate-${tab.tabId}`,
						injectImmediately: true,
						js: [{ code: `globalThis.__piFirefoxDom?.run(${JSON.stringify({
							requestId: firefoxId("dispose"),
							sessionId: tab.sessionId,
							tabId: tab.tabId,
							browserEpoch: this.registry.browserEpoch,
							command: { method: "dispose" }
						})})` }]
					})).catch(() => {});
				} catch {}
				await this.badge({
					tab,
					controlled: false
				});
			}
		}
		async inject(options) {
			assertFirefoxInjectionResult({
				results: await this.browserDeadline(this.api.scripting.executeScript({
					target: {
						tabId: options.tab.browserTabId,
						frameIds: [options.frameId ?? 0]
					},
					files: ["firefox-dom.js"],
					injectImmediately: true
				})),
				frameId: options.frameId ?? 0
			});
		}
		async invalidate(tab) {
			await this.script({
				browserTabId: tab.browserTabId,
				allFrames: true,
				request: {
					requestId: firefoxId("invalidate"),
					sessionId: tab.sessionId,
					tabId: tab.tabId,
					browserEpoch: this.registry.browserEpoch,
					command: { method: "invalidate" }
				}
			}).catch(() => {});
		}
		async dom(options) {
			const { request, context } = options;
			const tab = await this.resolve({
				sessionId: request.sessionId,
				tabId: request.tabId,
				browserEpoch: request.browserEpoch,
				context
			});
			this.requirePage(tab.url);
			await this.inject({ tab });
			this.assertContinue(context);
			const routed = await this.routeFrame({
				request,
				tab,
				context
			});
			this.assertContinue(context);
			let command = routed.request.command;
			if (routed.ancestors.length > 0 && command.method === "locator" && FRAME_ACTIONS.has(command.action)) command = await this.prepareFrameAction({
				...routed,
				command,
				tab,
				context
			});
			context.frameId = routed.frameId;
			if (![
				"snapshot",
				"page",
				"logs",
				"screenshot.prepare",
				"screenshot.cleanup",
				"invalidate",
				"dispose"
			].includes(command.method) && !(command.method === "locator" && [
				"count",
				"textContent",
				"innerText",
				"innerHTML",
				"inputValue",
				"getAttribute",
				"allTextContents",
				"allInnerTexts",
				"isVisible",
				"isHidden",
				"isEnabled",
				"isDisabled",
				"isEditable",
				"isChecked",
				"boundingBox",
				"waitFor"
			].includes(command.action))) context.started = true;
			const boundedRequest = {
				...routed.request,
				command,
				timeoutMs: Math.min(request.timeoutMs ?? DOM_TIMEOUT, DOM_TIMEOUT)
			};
			const values = await this.bounded({
				context,
				timeoutMs: boundedRequest.timeoutMs,
				promise: command.method === "evaluate" ? this.evaluate({
					tab,
					request: boundedRequest,
					context,
					frameId: routed.frameId
				}) : this.script({
					browserTabId: tab.browserTabId,
					request: boundedRequest,
					frameId: routed.frameId
				})
			});
			this.assertContinue(context);
			ownedFirefoxTab({
				registry: this.registry,
				sessionId: request.sessionId,
				tabId: request.tabId,
				browserEpoch: request.browserEpoch
			});
			const result = values[0];
			if (!isFirefoxRecord(result) || result.requestId !== request.requestId || typeof result.ok !== "boolean") throw new Error("Firefox content script returned an invalid result");
			if (!result.ok) {
				const response = result;
				if (!response.error || typeof response.error.message !== "string") throw new Error("Firefox content script returned an invalid error");
				throw new FirefoxResourceError(response.error);
			}
			if (!isFirefoxRecord(result.data)) throw new Error("Firefox content script result has no data");
			const data = result.data;
			const current = await this.resolve({
				sessionId: request.sessionId,
				tabId: request.tabId,
				browserEpoch: request.browserEpoch,
				context
			});
			return {
				...data,
				pageInfo: {
					tabId: current.tabId,
					url: current.url,
					title: current.title
				}
			};
		}
		async routeFrame(options) {
			const ancestors = [];
			const command = options.request.command;
			let locator = command.method === "locator" || command.method === "evaluate" ? command.locator : void 0;
			let frameId = 0;
			while (locator) {
				const index = locator.steps.findIndex((step) => {
					return step.kind === "frame";
				});
				if (index < 0) break;
				const frame = locator.steps[index];
				if (frame.kind !== "frame") throw new Error("Invalid frame locator");
				const prefix = {
					...locator,
					steps: [...locator.steps.slice(0, index), {
						kind: "selector",
						engine: "css",
						value: frame.selector
					}]
				};
				options.context.frameId = frameId;
				const values = await this.bounded({
					context: options.context,
					timeoutMs: DOM_TIMEOUT,
					promise: this.script({
						browserTabId: options.tab.browserTabId,
						frameId,
						request: {
							...options.request,
							command: {
								method: "frame.resolve",
								locator: prefix
							},
							timeoutMs: DOM_TIMEOUT
						}
					})
				});
				this.assertContinue(options.context);
				const response = values[0];
				if (!isFirefoxRecord(response) || response.ok !== true || !isFirefoxRecord(response.data) || !isFirefoxRecord(response.data.value) || !Number.isSafeInteger(response.data.value.frameId) || Number(response.data.value.frameId) <= 0) {
					if (isFirefoxRecord(response) && response.ok === false && isFirefoxRecord(response.error) && typeof response.error.message === "string") throw new FirefoxResourceError({
						code: "execution-failed",
						message: response.error.message
					});
					throw new FirefoxResourceError({
						code: "execution-failed",
						message: "Firefox could not resolve a unique live child frame"
					});
				}
				const childFrameId = Number(response.data.value.frameId);
				const actual = await this.api.webNavigation.getFrame({
					tabId: options.tab.browserTabId,
					frameId: childFrameId
				});
				this.assertContinue(options.context);
				ownedFirefoxTab({
					registry: this.registry,
					sessionId: options.request.sessionId,
					tabId: options.request.tabId,
					browserEpoch: options.request.browserEpoch
				});
				if (!actual || actual.parentFrameId !== frameId || actual.errorOccurred) throw new FirefoxResourceError({
					code: "resource-not-found",
					message: "The selected iframe changed or is no longer part of this tab"
				});
				ancestors.push({
					parentFrameId: frameId,
					childFrameId,
					locator: prefix
				});
				frameId = childFrameId;
				options.context.frameId = frameId;
				await this.inject({
					tab: options.tab,
					frameId
				});
				locator = { steps: locator.steps.slice(index + 1) };
			}
			if (!locator || command.method !== "locator" && command.method !== "evaluate") return {
				request: options.request,
				frameId,
				ancestors
			};
			return {
				request: {
					...options.request,
					command: {
						...command,
						locator
					}
				},
				frameId,
				ancestors
			};
		}
		async frameCommand(options) {
			const tab = ownedFirefoxTab({
				registry: this.registry,
				sessionId: options.request.sessionId,
				tabId: options.request.tabId,
				browserEpoch: options.request.browserEpoch
			});
			options.context.frameId = options.frameId;
			this.assertContinue(options.context);
			const request = {
				...options.request,
				command: options.command,
				timeoutMs: DOM_TIMEOUT
			};
			const values = await this.bounded({
				context: options.context,
				timeoutMs: DOM_TIMEOUT,
				promise: this.script({
					browserTabId: tab.browserTabId,
					frameId: options.frameId,
					request
				})
			});
			this.assertContinue(options.context);
			const response = values[0];
			if (!isFirefoxRecord(response) || response.requestId !== request.requestId || typeof response.ok !== "boolean") throw new Error("Firefox frame command returned an invalid response");
			if (!response.ok) {
				const failed = response;
				if (!failed.error || typeof failed.error.message !== "string") throw new Error("Firefox frame command returned an invalid error");
				throw new FirefoxResourceError(failed.error);
			}
			if (!isFirefoxRecord(response.data)) throw new Error("Firefox frame command returned no data");
			return response.data;
		}
		async prepareFrameAction(options) {
			options.context.started = true;
			const value = (await this.frameCommand({
				...options,
				command: {
					method: "frame.actionPoint",
					locator: options.command.locator,
					action: options.command.action,
					args: options.command.args
				}
			})).value;
			if (!isFirefoxRecord(value) || !isFirefoxRecord(value.point) || !Number.isFinite(value.point.x) || !Number.isFinite(value.point.y) || typeof value.preparationId !== "string" || !value.preparationId) throw new Error("Firefox could not prepare a stable action point in this child frame");
			const originalPoint = {
				x: Number(value.point.x),
				y: Number(value.point.y)
			};
			let point = originalPoint;
			options.context.started = true;
			try {
				for (let index = options.ancestors.length - 1; index >= 0; index -= 1) {
					const ancestor = options.ancestors[index];
					const mapped = (await this.frameCommand({
						...options,
						frameId: ancestor.parentFrameId,
						command: {
							method: "frame.check",
							locator: ancestor.locator,
							point
						}
					})).value;
					if (!isFirefoxRecord(mapped) || mapped.frameId !== ancestor.childFrameId || !Number.isFinite(mapped.x) || !Number.isFinite(mapped.y)) throw new FirefoxResourceError({
						code: "resource-not-found",
						message: "The ancestor iframe changed during actionability checks"
					});
					const actual = await this.api.webNavigation.getFrame({
						tabId: options.tab.browserTabId,
						frameId: ancestor.childFrameId
					});
					this.assertContinue(options.context);
					if (!actual || actual.parentFrameId !== ancestor.parentFrameId || actual.errorOccurred) throw new FirefoxResourceError({
						code: "resource-not-found",
						message: "The action target is no longer inside the verified ancestor frame"
					});
					point = {
						x: Number(mapped.x),
						y: Number(mapped.y)
					};
				}
			} catch (error) {
				if (error instanceof FirefoxResourceError) throw new FirefoxResourceError({
					code: error.code,
					message: error.message,
					outcome: "unknown"
				});
				throw error;
			}
			options.context.frameId = options.frameId;
			this.assertContinue(options.context);
			return {
				...options.command,
				expectedPoint: originalPoint,
				preparationId: value.preparationId
			};
		}
		async script(options) {
			return (await this.browserDeadline(this.api.scripting.executeScript({
				target: {
					tabId: options.browserTabId,
					...options.allFrames ? { allFrames: true } : { frameIds: [options.frameId ?? 0] }
				},
				injectImmediately: true,
				func: (request) => {
					return globalThis.__piFirefoxDom?.run(request, void 0, (element) => {
						return globalThis.browser.runtime.getFrameId(element);
					});
				},
				args: [options.request]
			}))).map((result) => {
				if (result.error) throw new Error(result.error.message);
				return result.result;
			});
		}
		async evaluate(options) {
			const { request, tab } = options;
			if (request.command.method !== "evaluate") throw new Error("Expected evaluate command");
			if (!await this.api.permissions.contains({ permissions: ["userScripts"] }) || !this.api.userScripts?.execute) throw new FirefoxResourceError({
				code: "unsupported-capability",
				message: "Evaluate requires Firefox 153+ and the optional userScripts permission. Enable it from the Pi Browser Use extension popup; other browser tools remain available."
			});
			await this.invalidate(tab);
			this.assertContinue(options.context);
			options.context.started = true;
			try {
				return (await this.api.userScripts.execute({
					target: {
						tabId: tab.browserTabId,
						frameIds: [options.frameId]
					},
					injectImmediately: true,
					world: "USER_SCRIPT",
					worldId: `pi-browser-evaluate-${tab.tabId}`,
					js: [{ file: "firefox-dom.js" }, { code: `globalThis.__piFirefoxDom.run(${JSON.stringify(request)}, async function(element) {${request.command.code}\n}).then((response) => { return JSON.stringify(response) })` }]
				})).map((result) => {
					if (result.error) throw new Error(result.error);
					if (typeof result.result !== "string") throw new Error("Firefox user-script evaluation did not return serialized JSON");
					return JSON.parse(result.result);
				});
			} finally {
				await this.invalidate(tab);
			}
		}
		async browserDeadline(promise) {
			let timer;
			try {
				return await Promise.race([promise, new Promise((_, reject) => {
					timer = setTimeout(() => {
						reject(new FirefoxResourceError({
							code: "timeout",
							message: "Firefox did not respond to content-script injection; the tab may be busy",
							outcome: "unknown"
						}));
					}, DOM_TIMEOUT);
				})]);
			} finally {
				if (timer) clearTimeout(timer);
			}
		}
		async bounded(options) {
			let timer;
			try {
				return await Promise.race([options.promise, new Promise((_, reject) => {
					timer = setTimeout(() => {
						options.context.cancelled = true;
						options.context.timedOut = true;
						this.cancelDom(options.context);
						reject(new FirefoxResourceError({
							code: "timeout",
							message: "Firefox did not finish this operation before its deadline",
							outcome: options.context.started ? "unknown" : "not-started"
						}));
					}, options.timeoutMs);
				})]);
			} finally {
				if (timer) clearTimeout(timer);
			}
		}
		async waitNavigation(options) {
			const { tab, context, operation } = options;
			const browserTabId = tab.browserTabId;
			const state = new FirefoxNavigationState(browserTabId);
			const cleanups = [];
			let rejectNavigation = () => {};
			const interrupted = new Promise((_, reject) => {
				rejectNavigation = reject;
			});
			interrupted.catch(() => {});
			let waiting = true;
			const assertWaiting = () => {
				this.assertContinue(context);
				if (!waiting) throw new FirefoxResourceError({
					code: "cancelled",
					message: "Firefox navigation observation ended",
					outcome: "unknown"
				});
			};
			const check = () => {
				try {
					this.assertContinue(context);
				} catch (error) {
					rejectNavigation(error);
				}
			};
			const signals = {
				before: this.api.webNavigation.onBeforeNavigate,
				committed: this.api.webNavigation.onCommitted,
				completed: this.api.webNavigation.onCompleted,
				history: this.api.webNavigation.onHistoryStateUpdated,
				fragment: this.api.webNavigation.onReferenceFragmentUpdated,
				error: this.api.webNavigation.onErrorOccurred
			};
			let timer;
			try {
				for (const signal of Object.keys(signals)) {
					const event = signals[signal];
					const listener = (details) => {
						check();
						state.observe({
							signal,
							details
						});
						if (state.result?.status === "failed") rejectNavigation(new FirefoxResourceError({
							code: "execution-failed",
							message: state.result.message,
							outcome: "unknown"
						}));
					};
					event.addListener(listener);
					cleanups.push(() => {
						event.removeListener(listener);
					});
				}
				const checkTab = (id) => {
					if (id === browserTabId) check();
				};
				this.api.tabs.onUpdated.addListener(checkTab);
				cleanups.push(() => {
					this.api.tabs.onUpdated.removeListener(checkTab);
				});
				this.api.tabs.onRemoved.addListener(checkTab);
				cleanups.push(() => {
					this.api.tabs.onRemoved.removeListener(checkTab);
				});
				context.checkNavigation = check;
				this.assertContinue(context);
				timer = setTimeout(() => {
					rejectNavigation(new FirefoxResourceError({
						code: "timeout",
						message: "Firefox did not confirm navigation completion. Same-URL history or a no-op without navigation events cannot be confirmed; the action will not be replayed.",
						outcome: "unknown"
					}));
				}, DOM_TIMEOUT);
				const work = async () => {
					const initial = await this.api.tabs.get(browserTabId);
					assertWaiting();
					if (initial.status === "loading") throw new FirefoxResourceError({
						code: "execution-failed",
						message: "Firefox is already loading this tab. This navigation was not dispatched; wait for the existing navigation to settle."
					});
					state.arm(Date.now());
					const action = operation.kind === "page.navigate" ? this.api.tabs.update(browserTabId, { url: operation.url }) : this.api.tabs.goBack(browserTabId);
					await Promise.race([action, interrupted]);
					while (true) {
						assertWaiting();
						const candidate = state.result;
						if (candidate?.status === "complete") {
							const frame = await Promise.race([this.api.webNavigation.getFrame({
								tabId: browserTabId,
								frameId: 0
							}), interrupted]);
							assertWaiting();
							const actual = await Promise.race([this.api.tabs.get(browserTabId), interrupted]);
							assertWaiting();
							ownedFirefoxTab({
								registry: this.registry,
								sessionId: context.sessionId,
								tabId: tab.tabId
							});
							if (state.confirm({
								candidate,
								frame,
								tab: actual,
								timeStamp: performance.now()
							})) return actual;
						}
						let recheck;
						try {
							await Promise.race([new Promise((resolve) => {
								recheck = setTimeout(resolve, 25);
							}), interrupted]);
						} finally {
							if (recheck) clearTimeout(recheck);
						}
					}
				};
				return await Promise.race([work(), interrupted]);
			} finally {
				if (timer) clearTimeout(timer);
				waiting = false;
				state.stop();
				context.checkNavigation = void 0;
				for (const cleanup of cleanups) cleanup();
			}
		}
		async screenshot(options) {
			const request = {
				requestId: options.request.requestId,
				sessionId: options.request.sessionId,
				tabId: options.tab.tabId,
				browserEpoch: this.registry.browserEpoch,
				timeoutMs: options.request.timeoutMs,
				command: {
					method: "screenshot.prepare",
					fullPage: options.fullPage,
					labels: options.labels
				}
			};
			this.requirePage(options.tab.url);
			try {
				const prepared = await this.dom({
					request,
					tab: options.tab,
					context: options.context
				});
				const metrics = prepared.value;
				if (!isFirefoxRecord(metrics)) throw new Error("Firefox screenshot metrics are missing");
				const width = Number(metrics.width);
				const height = Number(metrics.height);
				if (options.fullPage && (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || width > 32767 || height > 32767 || width * height > 1e8)) throw new FirefoxResourceError({
					code: "unsupported-capability",
					message: "Full-page screenshot exceeds the supported image dimensions; request a viewport screenshot"
				});
				this.assertContinue(options.context);
				ownedFirefoxTab({
					registry: this.registry,
					sessionId: request.sessionId,
					tabId: request.tabId,
					browserEpoch: request.browserEpoch
				});
				const dataUrl = await this.bounded({
					context: options.context,
					timeoutMs: DOM_TIMEOUT,
					promise: this.api.tabs.captureTab(options.tab.browserTabId, {
						format: "png",
						...options.fullPage ? {
							rect: {
								x: 0,
								y: 0,
								width: Math.ceil(width),
								height: Math.ceil(height)
							},
							scale: 1
						} : {}
					})
				});
				this.assertContinue(options.context);
				if (!dataUrl.startsWith("data:image/png;base64,")) throw new Error("Firefox did not return a PNG screenshot");
				return {
					text: prepared.text ?? "Firefox screenshot captured",
					snapshotId: prepared.snapshotId,
					images: [{
						mimeType: "image/png",
						data: dataUrl.slice(22)
					}],
					pageInfo: prepared.pageInfo
				};
			} finally {
				const cleanup = firefoxScreenshotCleanupRequest(request);
				await this.script({
					browserTabId: options.tab.browserTabId,
					request: cleanup
				}).catch(() => {});
			}
		}
	};
	new FirefoxBackground(getFirefoxApi()).start().catch((error) => {
		console.error("Pi Browser Use for Firefox failed to initialize:", error instanceof Error ? error.message : String(error));
	});
	//#endregion
})();
