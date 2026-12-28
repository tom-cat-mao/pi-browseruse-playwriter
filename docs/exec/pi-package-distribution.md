# Pi 包 Git 分发维护手册

## 原理

Pi 包不走 npm registry，也不需要 npm 账号。仓库的 `pi-package` 分支根目录就是一个预编译好的完整 Pi 包：包含编译产物、skills 和 `vendor/*.tgz`，并且全部作为普通文件被 git 追踪。用户执行 `pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-package` 时，Pi 只 checkout 该分支并把分支根目录当作包根目录安装依赖，不做 monorepo 编译；升级时 Pi 先 `git clean -fdx` 再重装依赖，因为预编译文件已被 git 追踪，所以不会被清掉。版本化 tag `pi-v<version>` 指向 `pi-package` 分支上的发行 commit，供用户锁定版本。

`pi-release-*` 是触发工作流的**源码 tag**（指向 monorepo 根目录），**不要**把 `pi-release-*` 发给用户安装。

## 首次发布与后续发版

普通 PR 合并到 `dev` **不会**自动改动 `pi-package` 分支。必须由 maintainer 主动触发或推送发版 tag：

1. 确认 `pi/package.json` 版本已 bump（建议走 changesets），且打包脚本和 smoke 脚本已在源码分支中。
2. 任选一种触发方式：
   - 在 GitHub Actions 页面打开 **Publish Pi package** → **Run workflow**：源 ref 默认 `dev`（也可填 `main`、分支、tag 或 SHA）；需要锁定版本时勾选 `create_version_tag`。
   - 在本地或 CI 推送源码 tag：`git tag pi-release-<version> <commit> && git push origin pi-release-<version>`（也接受 `pi-release-v<version>`，但 `<version>` 必须与 `pi/package.json` 的 `version` 完全一致）。
3. 工作流会先构建 runtime、打包 `dist-pi-package` 并在真实临时目录跑 smoke；全部通过后才以普通 fast-forward commit 推到 `pi-package`（首次创建 orphan 根提交，绝不 force push）。
4. 由 `pi-release-*` tag 触发或手动勾选 `create_version_tag` 时，工作流还会创建 `pi-v<version>` 安装 tag 并指向刚发布的 `pi-package` commit。已存在的 `pi-v<version>` 不会被覆盖。

## 用户安装、升级与本地版切换

日常安装最新 `pi-package`：

```bash
pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-package
```

锁定某个已发布版本：

```bash
pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<version>
```

升级方式取决于安装源：

- **`@pi-package`（滚动分支）**：跟随 `pi-package` 分支最新提交，用下面的命令升级：

  ```bash
  pi update --extensions
  ```

- **`@pi-v<version>`（pinned 固定版本 tag）**：锁定在发行 commit，**不会**被 `pi update --extensions` 移动到新 tag。升级固定版本需先移除旧 tag 源，再安装新 tag 源：

  ```bash
  pi remove git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<旧版本>
  pi install git:github.com/tom-cat-mao/pi-browseruse-playwriter@pi-v<新版本>
  ```

如果用户之前通过本地源码路径安装过本扩展，切换前先 `pi remove <已安装的包来源>`，避免同名工具被加载两次。浏览器扩展本身仍从 GitHub Releases 下载 ZIP/XPI 安装，本流程只分发 Pi 侧包（含随包 runtime）。

## 常见问题排查

- **提示找不到 `pi-package` 分支 / `pi install ...@pi-package` 报错**：说明尚未完成首次发布。让 maintainer 按上文手动运行一次 **Publish Pi package**（或推 `pi-release-*` tag），确认 Actions 成功后再安装。
- **报错“版本 tag 已存在”或 tag push 失败**：`pi-v<version>` 一经发布即不可变。先通过 changesets bump `pi/package.json` 的 `version`（若由源码 tag 触发，还需使用匹配的 `pi-release-<新版本>` tag），再重新运行工作流。
- **push `pi-package` 非快进失败**：远端分支在上次 fetch 后又被外部改动，或存在并发绕过。不要 force push；重新运行工作流（已配置 `pi-package-publish` 并发串行且 `cancel-in-progress: false`），让它基于最新 `origin/pi-package` 重建提交。
- **本地复现打包与 smoke**：在仓库根目录（已完成 bootstrap、runtime build 和依赖安装）执行：

  ```bash
  node scripts/build-pi-package-release.mjs --out dist-pi-package
  node scripts/smoke-pi-package-release.mjs --dir dist-pi-package
  ```

  两步任一失败都会返回非零退出码；未通过 smoke 的包不会被工作流发布。
