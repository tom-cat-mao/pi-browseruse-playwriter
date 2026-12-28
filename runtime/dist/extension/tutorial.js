import "./assets/modulepreload-polyfill-DGGoYxkd.js";
//#region src/chrome-tutorial.ts
var COPY_LABEL = "复制";
var COPIED_LABEL = "已复制";
var FAILED_LABEL = "复制失败，请手动选中后按 Ctrl/Cmd+C";
var COPIED_RESET_MS = 1600;
var FAILED_RESET_MS = 6e3;
function selectElementText(element) {
	const selection = window.getSelection();
	if (!selection) return false;
	const range = document.createRange();
	range.selectNodeContents(element);
	selection.removeAllRanges();
	selection.addRange(range);
	return selection.toString().length > 0;
}
async function writeClipboard({ text, fallbackElement }) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {}
	if (!selectElementText(fallbackElement)) return false;
	try {
		return document.execCommand("copy");
	} catch {
		return false;
	}
}
function setUpCopyButton({ button, code }) {
	let resetTimer;
	button.hidden = false;
	button.textContent = COPY_LABEL;
	button.addEventListener("click", () => {
		writeClipboard({
			text: code.textContent ?? "",
			fallbackElement: code
		}).then((copied) => {
			button.textContent = copied ? COPIED_LABEL : FAILED_LABEL;
			button.dataset.state = copied ? "copied" : "failed";
			if (resetTimer !== void 0) window.clearTimeout(resetTimer);
			resetTimer = window.setTimeout(() => {
				button.textContent = COPY_LABEL;
				delete button.dataset.state;
			}, copied ? COPIED_RESET_MS : FAILED_RESET_MS);
		});
	});
}
function initCopyButtons() {
	document.querySelectorAll(".copy-button[data-copy-target]").forEach((button) => {
		const targetId = button.dataset.copyTarget;
		if (!targetId) return;
		const code = document.getElementById(targetId);
		if (!code) return;
		setUpCopyButton({
			button,
			code
		});
	});
}
initCopyButtons();
//#endregion
