# Chrome Web Store Submission Justifications

## Single Purpose Description

Connects browser tabs to local Playwright automation scripts via Chrome DevTools Protocol, allowing users to automate and control their browser for testing and development without launching a separate Chrome instance.

## Permission Justifications

### activeTab

Required to attach the Chrome debugger to the current tab when the user clicks the extension icon. Allows the extension to access only the tab that the user explicitly activates.

### debugger

Essential for core functionality. This permission allows the extension to attach Chrome DevTools Protocol (CDP) to tabs selected by the user (via clicking the extension icon). CDP access enables the extension to relay automation commands from local Playwright scripts to the browser, allowing actions like page navigation, element interaction, and JavaScript execution for testing and development purposes.

### tabs

Included in all builds (`manifest.json` already declares `tabs`; `vite.config.mts` only ensures it is present in TESTING builds and never removes it from production). Production features use it to:

- Query and read tab metadata (`url`, `title`, `windowId`, `groupId`, `openerTabId`) for existing-tab discovery, explicit tab attachment, group/tab reconciliation, badge/restricted-page state, and locating popups opened by controlled tabs
- Create, navigate (`tabs.update` with `url`), activate, close, and move tabs (including relocating popups into the source tab's window and opening/focusing the tutorial page)
- Create and update Chrome tab groups (`tabs.group` / `tabs.ungroup` together with `tabGroups`) to organize explicitly managed groups
- Observe `chrome.tabs.onCreated` / `onRemoved` / `onActivated` / `onUpdated` with tab URLs and group changes so managed-tab ownership and UI state stay synchronized

### webNavigation

Required to detect when one tab opens a new tab/window via `window.open`, `target="_blank"`, or similar navigation-triggered tab creation. The extension listens for `chrome.webNavigation.onCreatedNavigationTarget` to build a `new tab id → source tab id` mapping. When a Chrome popup window is created by a Playwriter-connected tab, the extension uses this mapping to know whether to relocate the popup into the source tab's main window so Playwright automation can control it. No URL or page content is collected — only tab-ID correlations.

### scripting (updated use)

The `scripting` permission was originally added for iframe cleanup before debugger attachment. It is now also used to:

1. **Inject the in-page toolbar** (`initPlaywriterToolbar`) into the MAIN world of every tab the user connects Playwriter to. The toolbar is a closed Shadow DOM element that floats in the top-right corner and provides quick AI-integration tools (e.g. pin-element copy mode).
2. **Re-inject the toolbar** after page navigations via `chrome.webNavigation.onDOMContentLoaded`.
3. **Destroy the toolbar** when the user disconnects Playwriter from a tab, so no extension UI is left behind on pages the user is actively browsing.

Business script injections (the toolbar, recorder bridge/callbacks/state updates, toolbar toasts, and the recorder-summary clipboard script) target connected tabs and use only the top-level frame (`allFrames: false`).

The separate pre-attach cleanup of third-party extension `<iframe>` elements (`removeRestrictedIframes`) uses `allFrames: true` so it also scans frames Chrome can inject into for nested `chrome-extension://` iframes that would otherwise block `chrome.debugger.attach`. It removes only iframes belonging to other extensions and preserves this extension's own iframe; it does not inject toolbar scripts into subframes.

### host_permissions (<all_urls>)

Required to attach the debugger to tabs on any domain the user chooses to automate. This permission does not allow the extension to modify page content or inject scripts - it only enables CDP debugger attachment for automation. Users need this flexibility to test and automate workflows across all websites.

## Remote Code Justification

**This extension does NOT download, load, or execute any remote code.**

All extension code (JavaScript, HTML, CSS) is fully bundled within the extension package and statically reviewed.

**WebSocket Connection (localhost only):**
The extension establishes a WebSocket connection to `ws://127.0.0.1:19989/extension` by default - a local loopback server running on the user's own machine. Connecting to a custom loopback port requires rebuilding the extension with that port configured. This connection is used exclusively for **message passing** (sending and receiving JSON data), NOT code execution.

**What the WebSocket is used for:**

- Receiving CDP (Chrome DevTools Protocol) command messages in JSON format from local Playwright scripts
- Forwarding these command messages to attached browser tabs via the `chrome.debugger` API
- Sending CDP event messages back to the local Playwright scripts

**What it is NOT used for:**

- Downloading or executing JavaScript, WebAssembly, or any other executable code
- Connecting to external/remote servers (strictly localhost only)
- Loading remote configurations that modify extension behavior

This is functionally similar to Native Messaging but uses WebSockets for cross-platform compatibility with existing Playwright tooling. The WebSocket serves as a local IPC (inter-process communication) channel, not a remote code delivery mechanism.

## Data Collection & Privacy

- No data is collected or transmitted to external servers
- All browser control happens locally through Chrome DevTools Protocol
- WebSocket connection is loopback-only by default (`ws://127.0.0.1:19989/extension`); custom loopback ports require a corresponding build
- Extension operates entirely on the user's machine
- No analytics, tracking, or telemetry

## Screenshots Required

Need to provide at least one screenshot showing:

- Extension icon in toolbar (gray when disconnected, green when connected)
- Extension attached to a tab with Chrome's "debugging this browser" banner visible
- Welcome page or usage demonstration
