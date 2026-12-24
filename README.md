# dsh-khazix-skills（卡兹技能箱 · dsh-go 原生插件）

[![CI](https://github.com/ksmord/khazix-skills-dsh-go/actions/workflows/ci.yml/badge.svg)](https://github.com/ksmord/khazix-skills-dsh-go/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ksmord/khazix-skills-dsh-go?include_prereleases)](https://github.com/ksmord/khazix-skills-dsh-go/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

把 [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills) 的 **7 个实用 Skill** 原封不动地带进 **dsh-go（DeepSeek Harness 手机 App）**，做成一个真正的原生插件：

- **模型能用**：通过 DSH 官方 `ctx.skills.registerProvider` 把 7 个技能注册进技能目录，模型可用 `skill` 工具自动加载，用户在 `/` 菜单的「技能」组和 App「技能」页也能直接调用。每个技能的 `SKILL.md` 和参考文件、脚本**逐字节保持上游原样**（连 `aihot` 官方镜像都不动一个字节），靠 `resourceBase` 指向包内真实目录解析 `references/`、`scripts/`。
- **手机原生界面能用**：2 个输入框胶囊、2 个长按消息菜单、1 条状态条、2 个加号工具、2 个会话信息操作、4 个原生面板（视图全部通过官方 `@dsh-go/plugin-kit` 检查器与测试宿主验证）。
- **两条上游自动跟随**：
  - 每天定时检查 `KKKKhazix/khazix-skills` 的新提交/新版本，自动同步技能、升级版本、跑测试并发 Release；
  - 自动跟踪 `ccch1mneyyy/dsh-Go` 的 `sdk/plugin-kit` 子树（因为官方 SDK 不发布到 npm），用 **Git tree SHA + blob SHA** 校验后升级 vendored SDK，跑回归测试通过后发布。

## 一键安装（已装 dsh-go）

在能访问目标主机的终端里执行（手机本机引擎的 profile 名是 `web`）：

```sh
# 方式 A：安装最新 Release 打包产物（推荐，带固定文件名）
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/latest/download/dsh-khazix-skills.tgz

# 方式 B：直接从 GitHub 仓库源码安装
dsh plugin --profile web add github:ksmord/khazix-skills-dsh-go
```

装完即生效（Cordis bundle 层自动组合），也可以把本仓库克隆到本机后目录安装：

```sh
git clone https://github.com/ksmord/khazix-skills-dsh-go.git
dsh plugin --profile web add ./khazix-skills-dsh-go
dsh --profile web --dump-config   # 可确认 bundle 已挂载
```

更新到新版（上游同步发布新版后）：

```sh
# 重装 latest 固定地址（加 --force 强制刷新缓存）
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/latest/download/dsh-khazix-skills.tgz --force
# 或指定版本号，永不走缓存：
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/download/v1.4.3/dsh-khazix-skills-1.4.3.tgz
```

> 改了 `lib/` 代码后的更新：原生清单会自动重读；Cordis 宿主侧 `lib/` 代码在下次引擎重启时加载。技能目录在重启前已通过热加载进入技能列表。

卸载：

```sh
dsh plugin --profile web remove dsh-khazix-skills
```

## 原生界面里都有什么

| 位置 | 名称 | 干什么 | 对应上游技能 |
|---|---|---|---|
| 输入框上方胶囊 | **卡兹技能** | 打开「卡兹技能」总览面板 | 全部 7 个 |
| 输入框上方胶囊 | **想法变目标** | 读取输入框草稿，套 `leader` 流程拆成 `/goal` 任务书 | `leader` |
| 长按消息菜单 | **卡兹克润色** | 把该条消息交给 `khazix-writer` 文风润色 | `khazix-writer` |
| 长按消息菜单 | **多模型审稿** | 用 `agent-cast` 请其他模型独立审这份回答 | `agent-cast` |
| 状态条 | **卡兹技能 N 项** | 一眼看到插件状态，点开总览面板 | 全部 |
| 加号工具（较新 App） | **AI 日报 / 空间扫描** | 直接打开对应面板 | `aihot` / `storage-analyzer` |
| 会话信息菜单 | **收尾对齐 / 空间分析** | 触发 `neat-freak` 收尾 / 打开存储面板 | `neat-freak` / `storage-analyzer` |
| 面板 1：**卡兹技能** | 技能箱 Hub | 显示上游版本与开启数；点任意技能行把触发提示词填进输入框；「开关技能」模式可逐技能启停（用 `ctx.dshGo.storage` 持久化，并调用 `control.invalidate()` 实时刷新注册表） | 全部 7 个（上游以后新增技能也会自动出现在列表里） |
| 面板 2：**AI 日报** | AIHOT 速览 | 拉取 24h 重点 / AI 日报 / 当前最热 / 近 7 天（直连官方 agent API，带压缩协商和 UA），面板内预览 + 复制全文 + 填入输入框；联网走延后效果（`pending`），不卡界面 | `aihot` |
| 面板 3：**空间清理** | 只读扫描 | 展示根分区占用，按钮执行 `python3 .../scripts/scan.py` 只读扫描并保存原始 JSON，摘要实时 patch 到面板；「交给 AI 分析」填入分级建议指令 | `storage-analyzer` |
| 面板 4：**多模型协作** | Agent Cast | 查看/扫描本机安装的 AI 命令行助手（`cast.py show` / `setup`），5 个场景（随便问/出方案/看方案/审改动/派活干）一键填入输入框 | `agent-cast` |

在对话里也可以直接说人话触发，例如：

- 「今天 AI 圈有什么大事」→ 自动命中 `aihot`
- 「帮我把这句话润色成卡兹克风格：……」→ 命中 `khazix-writer`
- 「用横纵分析法研究一下 OpenAI」→ 命中 `hv-analysis`
- 「帮我清理一下空间，看看什么占地方」→ 命中 `storage-analyzer`（全程先只读）
- 「把这个想法写成目标书，我要让 agent 跑一晚上」→ 命中 `leader`
- 「干完活了，把文档和 AGENTS.md 对齐一下」→ 命中 `neat-freak`

## 运行环境注意

- **DSH 版本**：`engines.dsh` 声明 `>=0.2.1-rc.2 <0.3.0-0 || >=0.3.0-alpha.1 <0.4.0-0`（实机验证宿主：`0.3.0-rc.2`，`dshGoBridge 0.5.0`）。仅用官方公开接口（`ctx.inject(['skills'])`、`ctx.skills.registerProvider`、`ctx.dshGo`），没有桥接的纯 DSH Web 宿主也会正常加载全部技能，只是不画手机原生 UI。
- **同名优先级**：DSH 按 rank 裁决同名技能；用户放在 `$DSH_HOME/skills/`（用户级目录）里的同名技能优先于插件内置副本，方便覆盖定制。
- **agent-cast 需要被调用的 CLI**：它调用的是目标主机里真实安装的 Claude Code / Codex / Gemini CLI 等。没装时面板会如实显示扫描结果，不影响其他 6 个技能。
- **AIHOT**：直连 `https://aihot.news/api/v1/agent/...`，需要主机能联网；无 API Key。
- **storage-analyzer**：需要 `python3`（dsh-go 的 Ubuntu 环境自带）。原生面板只跑只读扫描与摘要，删除动作严格留给对话里用户确认后执行。
- **hv-analysis 的 PDF 导出**：调用技能内 `md_to_pdf.py`；如果主机缺少 PDF 引擎或中文字体，模型会按技能说明降级交付 Markdown/HTML。

## 目录与实现结构

```text
.
├── package.json                  # dsh.bundle.patch + dshGo 清单（原生 UI 声明）
├── cordis.patch.yml              # Cordis bundle 挂载声明
├── skills/                       # 上游 7 个技能目录（原样同步，不改一字节；npm 包内一并分发）
├── upstream/                     # 上游 marketplace.json、LICENSE、validate-package.py、upstream.lock.json
├── vendor/plugin-kit/            # 从 ccch1mneyyy/dsh-Go 同步的官方 @dsh-go/plugin-kit（含 lib/bin/schema/types）
│   └── (vendor/plugin-kit.lock.json 记录子树 SHA、commit、对应 App Release)
├── lib/
│   ├── index.js                  # Cordis apply(ctx)：注册 skills provider + 注入 dshGo 原生 UI
│   ├── skills.js                 # 零依赖 frontmatter 解析 + SkillProvider（list/get、resourceBase）
│   ├── views.js                  # 4 个面板、状态条、菜单/胶囊回调与延后效果（用 plugin-kit 构造函数）
│   ├── prompts.js                # 7 个技能的一键触发提示词模板
│   ├── net.js / storage.js / cast.js  # AIHOT 拉取、scan.py 执行与摘要、cast.py 封装
│   └── generated/skills-index.js # 构建期生成（由 scripts/build-index.mjs 产出）
├── scripts/
│   ├── sync-skills.mjs           # 同步上游技能（Git blob SHA 校验、aihot 字节不变、幂等、自动升版本）
│   ├── sync-sdk.mjs              # 同步官方 plugin-kit SDK（Git tree SHA 校验、协议主版本守卫）
│   ├── verify-sync.mjs           # 离线校验本地技能与 SDK 未被手改、索引新鲜、上游结构规则全过
│   ├── build-index.mjs           # 生成 lib/generated/skills-index.js
│   └── pack-release.mjs          # npm pack + 产物清单/软链/路径检查 + SHA256SUMS
└── .github/workflows/
    ├── ci.yml                    # 每次 push/PR：单测 + check.mjs --load + 同步一致性 + 打包结构检查
    └── sync.yml                  # 每天定时（UTC 03:17）+ 手动触发：双上游同步 → 无写 token 测试门禁 → 最小权限发布
```

## 关于「升级 SDK、跟随上游更新」的设计

### 1. 技能上游 `KKKKhazix/khazix-skills`
- 每次运行读取上游 `main` 最新 commit，通过 Git Tree API 找到每个含 `SKILL.md` 的技能目录，逐文件从 `raw.githubusercontent.com` 下载并**核对 Git blob SHA-1**。
- 用 `git tree SHA-1` 对比整个技能目录是否与上游目录树完全一致（`gitTreeSha` 记录在 `upstream.lock.json`）。CI 里的 `verify-sync.mjs` 每次都会重算比对，任何人手改了 `skills/`（尤其是 `aihot` 镜像）都会被立刻拦住。
- 版本策略：上游 `marketplace.json` 版本高于当前插件版本时，插件版本直接对齐上游 `X.Y.Z`；上游版本没变但技能文件有更新、或只有 SDK 升级时，插件 `patch` 位 +1，保证版本号严格单调递增。只改了上游 README 等无关文件时，仅更新 lock 中的 commit 指针，不刷版本号。

### 2. 官方插件 SDK `@dsh-go/plugin-kit`
- 官方明确说明 **plugin-kit 不发布到 npm**（见 [sdk/README.md](https://github.com/ccch1mneyyy/dsh-Go/blob/main/sdk/README.md)），所以本仓库把它完整 vendored 在 `vendor/plugin-kit/`，并在运行时直接 `import` 它的视图/效果构造函数（打包文件包含 `vendor/plugin-kit/lib`，因此插件本身不需要任何 npm 运行时依赖）。
- `sync-sdk.mjs` 查询 GitHub「最近一次修改 `sdk/plugin-kit` 路径的提交」及其子树 Git tree SHA，与 `vendor/plugin-kit.lock.json` 对比；变了就整目录替换并逐 blob 校验。
- **防失控守卫**：同步后若发现桥接原生协议主版本（`PROTOCOL`）不再等于 `1`，脚本在替换前直接失败退出，不会强推 `main`；工作流测试失败时也只开 Issue 报警，不会污染主分支。

### 3. 安全边界（不让不可信上游代码碰到写权限 token）
- CI 测试 job 只有 `contents: read`：在里面跑上游校验脚本、vendored SDK 的 `check.mjs` 和本项目测试。
- 同步测试通过后只产出 `git diff` 补丁（且严格限制只能改 `skills/`、`vendor/plugin-kit/`、`upstream/`、`lib/generated/skills-index.js`、`package.json` 这几个白名单路径；拒绝任何 `.github/`、`scripts/`、测试文件变动）。
- 发布 job 只有 `contents: write` 且**从不执行上游脚本**：在干净 checkout 上 `git apply` 补丁、提交、用**未改动的本仓库脚本**打包并发 Release。并发由 `concurrency` 组串行化；版本已提交但 Release 漏发时，手动重跑 `Sync upstream & SDK` 可续发同一版本。

## 开发与本地检查

```sh
npm test                                  # node --test（零 npm 依赖即可跑）
npm run check                             # 官方 plugin-kit 检查器 --load + 同步/镜像校验
node vendor/plugin-kit/bin/check.mjs . --load
node scripts/sync-skills.mjs --offline
node scripts/sync-sdk.mjs --offline
npm run pack:release                      # 生成 release/*.tgz 与 SHA256SUMS
```

## 许可与致谢

- 本项目代码采用 [MIT](./LICENSE)。
- 上游技能来自卡兹克（数字生命卡兹克）的 [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills)（MIT License，见 `upstream/LICENSE`）；其中 `aihot` 为 AIHOT 官方发行文件的只读镜像（MIT，`skills/aihot/LICENSE`）。
- `@dsh-go/plugin-kit` 来自 DSH-TUI（ccch1mneyyy）的 [ccch1mneyyy/dsh-Go](https://github.com/ccch1mneyyy/dsh-Go)（MIT License，见 `vendor/plugin-kit/LICENSE`）。
- 与 KKKKhazix、DSH 官方保持独立；这是社区适配插件。

English version: [README.en.md](./README.en.md)
