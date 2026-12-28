---
"@tom-cat/pi-browser-use-extension": patch
---

Git prebuilt packages now declare `typebox` and the other host-provided packages only in `peerDependencies` with `"*"` instead of installing `typebox` into `dependencies`, eliminating duplicate-module and host-package warnings.
