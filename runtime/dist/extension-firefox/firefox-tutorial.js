(function() {
	//#region src/firefox-tutorial.ts
	var copyResetDelayMs = 2400;
	var writeToClipboard = async (text) => {
		await navigator.clipboard.writeText(text);
	};
	var copyWithSelection = (text) => {
		const textarea = document.createElement("textarea");
		textarea.value = text;
		textarea.readOnly = true;
		textarea.setAttribute("aria-hidden", "true");
		textarea.setAttribute("tabindex", "-1");
		textarea.className = "copy-fallback";
		document.body.append(textarea);
		textarea.select();
		try {
			return document.execCommand("copy");
		} catch {
			return false;
		} finally {
			textarea.remove();
		}
	};
	var setCopyStatus = ({ control, message, failed }) => {
		control.status.textContent = message;
		control.status.classList.toggle("is-error", failed);
	};
	var scheduleCopyReset = ({ control }) => {
		if (control.resetTimerId !== void 0) window.clearTimeout(control.resetTimerId);
		control.resetTimerId = window.setTimeout(() => {
			control.resetTimerId = void 0;
			control.button.textContent = "复制";
			setCopyStatus({
				control,
				message: "",
				failed: false
			});
		}, copyResetDelayMs);
	};
	var copyCode = async ({ control, text }) => {
		control.button.disabled = true;
		try {
			try {
				await writeToClipboard(text);
			} catch {
				if (!copyWithSelection(text)) throw new Error("浏览器拒绝了剪贴板写入");
			}
			control.button.textContent = "已复制";
			setCopyStatus({
				control,
				message: "已复制到剪贴板。",
				failed: false
			});
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			control.button.textContent = "复制失败";
			setCopyStatus({
				control,
				message: `复制失败：${detail}。请手动选中上方代码。`,
				failed: true
			});
		} finally {
			control.button.disabled = false;
			scheduleCopyReset({ control });
		}
	};
	var enhanceCodeBlocks = () => {
		for (const pre of Array.from(document.querySelectorAll("pre"))) {
			const text = (pre.textContent ?? "").trimEnd();
			if (text === "") continue;
			const wrapper = document.createElement("div");
			wrapper.className = "code-block";
			const toolbar = document.createElement("div");
			toolbar.className = "code-toolbar";
			const button = document.createElement("button");
			button.type = "button";
			button.className = "copy-button";
			button.textContent = "复制";
			button.setAttribute("aria-label", "复制这段代码");
			const status = document.createElement("span");
			status.className = "copy-status";
			status.setAttribute("role", "status");
			status.setAttribute("aria-live", "polite");
			toolbar.append(button, status);
			pre.replaceWith(wrapper);
			wrapper.append(toolbar, pre);
			const control = {
				button,
				status,
				resetTimerId: void 0
			};
			button.addEventListener("click", () => {
				copyCode({
					control,
					text
				});
			});
		}
	};
	enhanceCodeBlocks();
	//#endregion
})();
