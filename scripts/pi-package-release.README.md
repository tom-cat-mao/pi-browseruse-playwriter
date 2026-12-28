# Pi Browser Use (prebuilt Pi package)

This is the **prebuilt Pi package** for
[Pi Browser Use](https://github.com/tom-cat-mao/pi-browseruse-playwriter), published
from the `pi-package` branch of the repository. It bundles the `browser` gateway
tool, the 14 `browser_*` tools, their skills, and a precompiled copy of the managed
runtime (`runtime/bin-runtime.js`, version `__PI_VERSION__`).

You do **not** need an npm account, pnpm, or a local build step. The browser
extension itself is a separate download (see below).

## Install

Install the rolling `pi-package` branch:

```bash
pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-package
```

Or pin a specific release tag (`pi-v<version>`, for example `pi-v__PI_VERSION__`):

```bash
pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v__PI_VERSION__
```

Update a rolling `pi-package` branch install to the latest published commit with:

```bash
pi update --extensions
```

A tag install (`@pi-v<version>`) is pinned to that tag and does not move when you run
`pi update --extensions`. To upgrade a pinned tag install, remove the old tag and
install the new tag:

```bash
pi remove git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<old-version>
pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<new-version>
```

If you previously installed this package from a local checkout or a different git
ref, remove the old source with `pi remove <old-source>` first so the tools are not
loaded twice. On first tool use Pi automatically starts the bundled runtime at
`127.0.0.1:19989`; `/browser-status` shows reachability and connected profiles.

## Environment variables

| Variable                | Default              | Description                                                                                                            |
| ----------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `PI_BROWSER_HOST`       | `127.0.0.1`          | Runtime bind host (bare host or `http://` URL). Non-loopback hosts are treated as an external runtime and never spawned locally. |
| `PI_BROWSER_PORT`       | `19989`              | Runtime TCP port (ignored in favor of a port inside `PI_BROWSER_HOST` when given as a URL).                             |
| `PI_BROWSER_TOKEN`      | (unset)              | Optional shared auth token; the browser extension must use the same value in `storage.local` (`piBrowserToken`).       |
| `PI_BROWSER_DATA_DIR`   | `~/.pi-browser-use`  | Directory for runtime state, logs, and artifacts.                                                                       |
| `PI_BROWSER_AUTOSTART`  | enabled              | Set to `false`, `0`, `off`, or `no` to stop Pi from auto-starting the local runtime on first tool use.                  |

Official browser extension ZIP/XPI packages from GitHub Releases are compiled for
the default `127.0.0.1:19989`. If you change the endpoint, rebuild/load a matching
extension with the same `PI_BROWSER_*` values.

## Browser extension (required separately)

Pi tools talk to the browser through the companion browser extension, which is
**not** installed by `pi install`. Download the Chrome ZIP or the Mozilla-signed
Firefox XPI from GitHub Releases and follow the load instructions in the main README:

- Releases: <https://github.com/tom-cat-mao/pi-browseruse-playwriter/releases>
- Installation guide: <https://github.com/tom-cat-mao/pi-browseruse-playwriter#install-the-chrome-extension>

## License

MIT — maintained fork of [remorses/playwriter](https://github.com/remorses/playwriter).
