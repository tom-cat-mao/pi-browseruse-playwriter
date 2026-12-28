# @tom-cat/pi-browser-use-extension

The Pi package for Pi Browser Use: `browser_*` tools that drive the **user's real
Chrome or Firefox** — their own tabs, cookies and login sessions — through a paired
**managed browser runtime** (`@tom-cat/pi-browser-runtime`). No new browser is
launched and no cloud service is involved.

The package is transport and tooling only — no agent loop, HITL, captcha or confirmation
logic: the tools report facts and the Pi LLM owns every decision. Model-side usage discipline
ships with the tool descriptions and guidelines; the on-demand
[`skills/SKILL.md`](./skills/SKILL.md) index and its topic files carry the backend detail.

The `browser_*` fleet is dormant by default: the model sees one always-resident `browser`
gateway tool and calls it first to activate the rest. `PI_BROWSER_TOOLS=always` in the
environment keeps every tool resident instead. Dormancy needs pi ≥ 0.87, whose
`before_agent_start` event carries the request's `selectedTools`; an older pi simply
keeps the fleet resident — no error. Filtering targets only the 14 tool names registered
by this package (never a `browser_` prefix match), never reopens a tool the user closed,
and `session_shutdown` never clears the runtime cache shared with other sessions.

## Install

There is no npm release yet. Ordinary users should install the prebuilt Pi package
from the `pi-package` branch; only build from source when developing the extension code.

### Prebuilt install via Git (`pi-package` branch, no build tools or npm account needed)

Prerequisite: the `pi-package` branch is built from source and published by the
repository's `Publish Pi package` GitHub Actions workflow. It is available only
after that workflow has published it at least once.

```bash
pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-package
```

To pin a specific release, replace the branch with its release tag, written as
`@pi-v<version>` and created by the workflow on release commits (for example
`git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v0.5.0`).

Updating depends on what you installed:

- Installed from `@pi-package` (rolling branch): update to the latest release
  with `pi update --extensions`.
- Installed from a `@pi-v<version>` tag (pinned): Pi treats the tag as pinned, so
  `pi update --extensions` stays on that version and never moves to a newer tag.
  To upgrade to a newer release, remove the old tag source and install the new one:

  ```bash
  pi remove git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<old-version>
  pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<new-version>
  ```

Do **not** run bare `pi update` for this — bare `pi update` upgrades Pi itself.

Why no build is needed: the root of `pi-package` is already a ready-to-run Pi
package and bundles the compiled runtime under `runtime/`. After Pi clones it,
Pi installs its dependencies and runs it directly — you do not need to clone the
source repository, run pnpm builds, or have an npm account.

The browser extension is still a separate install — it holds the browser
connection, and the Pi package does not install browser extensions for you.
Download the Chrome ZIP or Firefox XPI from
[GitHub Releases](https://github.com/tom-cat-mao/pi-browseruse-playwriter/releases)
(see the [Chrome ZIP guide](../README.md#install-the-chrome-extension)
and [Firefox / Zen guide](../README.md#install-the-firefox--zen-add-on)).
If you set `PI_BROWSER_TOKEN` for the runtime, configure the matching
`piBrowserToken` key in the extension as described under
[Configuration](#configuration).

Switching install methods: do not keep both a local source path and the
`pi-package` git source for this plugin in `settings.json` — Pi would load both
and register duplicate tool names. Switch by removing the old source first, then
installing the new one:

```bash
pi remove <old source>
pi install <new source>
# To switch back to a local checkout:
pi install /abs/path/to/checkout/pi
```

### Install from source checkout

For people modifying this package, build the runtime from a source checkout and
install the local `pi/` directory:

```bash
pnpm bootstrap
pnpm --filter @tom-cat/pi-browser-runtime build
pi install ./pi
```

After `pi install ./pi`, Pi loads the package from that source directory — keep
its absolute path fixed; do not move or delete it while installed.

Once installed, the package registers:

- **`browser`** — the parameter-less gateway tool, always resident: calling it activates
  this session's 14 `browser_*` tools (idempotent).
- **14 `browser_*` tools** — dormant until the gateway activates them: profiles, groups and
  tabs, page reading and actions, screenshots, network/console capture, content extraction,
  an execute escape hatch.
- **`/browser-status`** — an inspect-only command reporting runtime reachability,
  capabilities and connected profiles. It creates nothing.
- **A `session_shutdown` hook** — releases this Pi session's workers when the session
  ends; it never deletes groups or tabs and never stops the shared runtime.

## How the pieces fit

```
Pi session ──browser_* tools──▶ Pi package ──HTTP v1──▶ managed runtime
                                              spawned on demand   127.0.0.1:19989
                                             data in ~/.pi-browser-use ◀┈WebSocket┈
   the user's real tabs ◀── browser extension (Chrome CDP / Firefox DOM)
```

- The Pi package is the only client: it speaks the frozen HTTP v1 contract and, on first
  tool use, launches the runtime once if the loopback port is genuinely free. A slow,
  token-protected (401) or foreign listener is never launched over or replaced.
- The runtime owns the browser connection; the extension connects over a WebSocket and
  drives Chrome via CDP or Firefox via an ordinary WebExtension with a DOM backend
  ([platform differences](../docs/exec/firefox-extension-guide.md)).
- Every call carries the Pi session UUID automatically and is scoped to that session;
  the extension, not a URL or title match, is the source of truth for tab ownership.

## Tools

| Tool | One line |
|---|---|
| `browser` | always resident, parameter-less gateway: activates the 14 dormant `browser_*` tools for this session (idempotent) |
| `browser_profiles` | read-only listing of installed profiles, connection state and backend capabilities (`profileId` comes from here) |
| `browser_groups` | list/create/rename/close this session's named groups; a group is bound to one profile for its lifetime |
| `browser_tabs` | list/create/close/release managed tabs; `discover`/`attach` takes over a tab the user already has open (in place, no reload or move), `activate` focuses one |
| `browser_navigate` | load a URL in a tab, or `action:"back"` through real browser history |
| `browser_snapshot` | read the tab as an accessibility tree with `aria-ref=eN` refs plus a `snapshotId`, optionally scoped to one matching element |
| `browser_click` | click by snapshot ref + `snapshotId`, or by a strict single-match CSS/role selector |
| `browser_fill` | replace an input/textarea/contenteditable value |
| `browser_fill_form` | fill many fields of one form in one deterministic call: every strict selector is resolved first (nothing is filled unless all of them resolve), then one `page.fill` per field, reported field by field |
| `browser_evaluate` | run JS in the tab and return a value; isolated world on Firefox |
| `browser_execute` | escape hatch: a Playwright snippet bound to the tab's `page` in an isolated worker |
| `browser_extract` | export page content as markdown/text/html or an image manifest — windowed reads, optional full extraction and saved images written to artifacts |
| `browser_screenshot` | screenshot a tab inline, optionally saved to a path, `fullPage`, or with element labels |
| `browser_network` | capture/list/stop a tab's network responses; retained entries survive stop |
| `browser_logs` | buffered console/log output for a tab |

There is no PDF tool and no implicit current page: every page tool takes an explicit
`tabId`, and selectors match strictly — zero or multiple matches is an error, never a
silent `.first()`.

## Safety and ownership

- **Capability gating.** Extraction and image saving are served by the target tab's
  browser build: a profile that does not advertise `page.extract` (or the matching
  asset mode) is refused before anything is sent or downloaded.
- **Refs cannot drift.** A ref-based `click`/`fill` must carry the `snapshotId` it came
  from; stale refs fail, and any `evaluate`/`execute` invalidates the latest snapshot.
- **Artifacts vs screenshot paths.** `browser_extract` exports and saved images are
  confined to `$PI_BROWSER_DATA_DIR/artifacts` (`~/.pi-browser-use/artifacts` by
  default): escaping paths are refused. `browser_screenshot`'s `path` accepts any
  writable absolute filesystem path and is not confined to the artifacts directory.
- **Ownership is explicit.** Attach adopts one tab, never the rest of its native group;
  `release` is a tombstone, so a reconnect cannot pull back a tab the user took away;
  nothing is replayed — an interrupted mutation returns `outcome: "unknown"`.

## Configuration

The Pi package reads these from the environment (a manual runtime honors the same names):

| Env | Meaning | Default |
|---|---|---|
| `PI_BROWSER_HOST` | bare host or full URL: a loopback bare host (`127.0.0.0/8`, `localhost`, `::1`) or `http://` loopback URL auto-launches locally; a URL's port wins over the default, and `https://` or non-loopback hosts are treated as external runtimes and never auto-launched | `127.0.0.1` |
| `PI_BROWSER_PORT` | runtime port; rejected with an error if it conflicts with a port in a `PI_BROWSER_HOST` URL | `19989` |
| `PI_BROWSER_TOKEN` | bearer token sent by the Pi HTTP client; the extension pairs via the `piBrowserToken` key in extension `storage.local` (extensions do not read environment variables) | none |
| `PI_BROWSER_DATA_DIR` | runtime data dir (logs, `artifacts/`, `recordings/` and `cloud-sessions.json`) | `~/.pi-browser-use` |
| `PI_BROWSER_RUNTIME_PATH` | runtime CLI entry to launch (`.ts` via resolved `tsx/cli` under `node`, not PATH `tsx`; otherwise `node`) | bundled `runtime/bin-runtime.js` when present, else packaged `pi-browser-runtime` bin |
| `PI_BROWSER_TOOLS` | set to `always` to turn dormancy off and keep every `browser_*` tool resident | unset (dormant until the gateway is called) |
| `PI_BROWSER_AUTOSTART` | set to `false` (or `0`/`off`/`no`) to forbid local auto-launch; an unreachable runtime then errors instead of spawning | enabled |

A `PI_BROWSER_HOST` outside loopback (or using `https://`) is a remote runtime — no local daemon is spawned, and `npx playwriter` is never used.
The managed runtime writes its logs, `artifacts/`, recordings (`recordings/`) and
cloud-session recovery file (`cloud-sessions.json`) under `dataDir`, never into legacy
`~/.playwriter`.

## Development

```bash
pnpm --filter @tom-cat/pi-browser-use-extension test        # vitest, real local HTTP server
pnpm --filter @tom-cat/pi-browser-use-extension typecheck   # tsc --noEmit
pnpm --filter @tom-cat/pi-browser-use-extension load-check  # jiti load + registration assert
```

Tests exercise the wire contract, response validation and output bounds against a real
`node:http` server; none start a browser or a real runtime.

## Read more

- [`skills/SKILL.md`](./skills/SKILL.md) — the on-demand skill index; `extract.md`,
  `firefox.md` and `tabs.md` hold the backend detail the resident prompt leaves out.
- [Repository README](../README.md) — extension install, release status, build commands.
- [Browser runtime contract](../docs/exec/browser-runtime-contract.md) — the HTTP/WS contract all three pieces implement.
- [Firefox guide](../docs/exec/firefox-extension-guide.md) — the DOM backend's supported operations and limits.
