# dsh-khazix-skills（精选技能箱 · dsh-go 原生插件）

[![CI](https://github.com/ksmord/khazix-skills-dsh-go/actions/workflows/ci.yml/badge.svg)](https://github.com/ksmord/khazix-skills-dsh-go/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/ksmord/khazix-skills-dsh-go?include_prereleases)](https://github.com/ksmord/khazix-skills-dsh-go/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

一个为 **dsh-go（DeepSeek Harness 手机 App）** 打造的精选技能包。它把三套知名开源技能库放在一起做了**逐项查重与冲突剔除**，最终精选出 **25 个互不冲突、全部跑在本机 DSH 子代理/本机工具上的技能**，配上手机原生面板，并自动跟随上游技能和官方 `@dsh-go/plugin-kit` SDK 更新。

### 当前整合的三条技能上游（MIT）

| 上游来源 | 锁定版本 | 上游技能数 | 精选收录 | 剔除 |
|---|---|---:|---:|---:|
| [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills) | `v1.4.3` | 7 | **6** | 1（`agent-cast`） |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | `5.3.3`（`skills` 目录快照） | 7 | **5** | 2 |
| [cursor/plugins · pstack](https://github.com/cursor/plugins/tree/main/pstack) | `0.15.51` | 60 + 3 个 Slack Bot 运维技能 | **14** | 49 |

**合计：上游 77 个候选 → 精选 25 个（剔除 52 个重复、冲突或环境不适配项）。**
完整逐项对比、排除名单与冲突理由见：[docs/SKILL-AUDIT.md](./docs/SKILL-AUDIT.md)。

---

## 一、收录的 25 个技能

### Khazix 精选 6 个（已剔除外部 CLI 的 `agent-cast`）
| 技能 | 用途 |
|---|---|
| `leader` | 把一句话想法拆成可直接用 `/goal` 执行的任务书 |
| `storage-analyzer` | 全程只读的磁盘扫描与 🟢/🟡/🔴 三色清理分级、HTML 报告 |
| `aihot` | 免 Key 实时查询 AIHOT 日报与行业动态 |
| `neat-freak` | 收尾对齐项目文档、`AGENTS.md`/`CLAUDE.md` 规则与记忆 |
| `hv-analysis` | 纵轴历史因果 × 横轴竞品对比的深度研究报告 |
| `khazix-writer` | 卡兹克文风的公众号长文创作与改写 |

### Ponytail 精选 5 个（极简工程派）
| 技能 | 用途 |
|---|---|
| `ponytail` | “懒的高级工程师”模式：最小完整改动，复用现有代码与标准库 |
| `ponytail-review` | 按正确→安全→负载→测试→精简的顺序评审代码改动（只出报告） |
| `ponytail-audit` | 全仓库/模块级质量体检（bug、安全、负载、风险未测代码） |
| `ponytail-debt` | 扫描 `shortcut:` 注释生成技术债台账（只读） |
| `ponytail-task-to-pr` | worktree → 编码测试 → 评审修复闭环 → 开 GitHub PR（需 `git` 与已登录的 `gh` CLI） |

### pstack 精选 14 个（全部适配为 DSH 本机工具/子代理）
| 技能 | 用途 |
|---|---|
| `tdd` | 一次一个失败测试的红-绿-重构循环 |
| `typescript-best-practices` | TS 类型安全规范与模式表（内嵌本地原则参考文件） |
| `how` | 派 1 个本机只读子代理做代码架构导读 |
| `why` | 查 git 提交与 PR 讨论考证“为什么这样设计” |
| `blast-radius` | 改前评估隐藏波及面，并派本机独立子代理交叉查漏 |
| `arena` | **只用本机子代理**做多候选方案竞标、盲评打分、择优嫁接和实测 |
| `reframe` | 升维重构问题，化解互相冲突的要求 |
| `correct` | 把反复纠正的错误固化成架构边界、类型、lint 或测试 |
| `technical-writing` | 软件 README / API / 开发者文档规范写作（配合 `unslop`） |
| `unslop` | 去除文本中的 AI 套话、填充词和模板腔 |
| `benchmark-checklist` | 核验性能测量是否可信（瓶颈、负载噪声、是否真做了功） |
| `create-verification-skill` | 为当前项目生成 `.dsh/skills/verify-<app>/` 项目验收技能 |
| `maintain-verification-skill` | 功能变更后维护项目验收技能与功能地图 |
| `show-me-your-work` | 长任务 TSV 决策轨迹日志（自带 `log.sh`）与本机子代理收尾复盘 |

> **技能分两类（v1.5.1 起为省 Token 默认策略）**
> - **自动触发（10 个）**：`aihot`、`leader`、`khazix-writer`、`storage-analyzer`、`ponytail-review`、`how`、`why`、`unslop`、`tdd`、`neat-freak`——只有这 10 个进入模型每轮看到的技能目录，描述全部精简到 100 字左右。
> - **纯手动懒加载（15 个）**：其余 15 个设为 `modelInvocable: false`，**完全不进入模型目录（常驻 Token 为 0）**，也不会自动触发；只有你用 `/技能名` 手动发送、或在 Hub 面板点它插入 `/技能名` 后再发送时才加载正文。需要调整名单时改 `curated.json` 的 `invocationOverrides` 即可。

> **为什么只跑本机子代理？** 你本机已有的 DSH 子代理配置原样生效。本插件把 `arena`、`how` 等技能里的 Cursor `Task`/`subagent_type`/`run_in_background` 参数改成了 DSH 原生 `subagent` 工具的用法，不依赖 Claude/Codex/Gemini 外部命令行，也不用重新设置模型。

---

## 二、安装 / 更新 / 卸载（dsh-go 手机 App）

```sh
# 安装最新 Release 打包产物（推荐）
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/latest/download/dsh-khazix-skills.tgz

# 或直接从 GitHub 仓库源码安装
dsh plugin --profile web add git+https://github.com/ksmord/khazix-skills-dsh-go.git

# 更新到最新版（强制刷新缓存）
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/latest/download/dsh-khazix-skills.tgz --force

# 卸载
dsh plugin --profile web remove dsh-khazix-skills
```

装完即生效；Cordis 宿主侧 `lib/` 若有更新，在 App「引擎」页重启一次引擎即可加载最新代码。技能列表支持热加载。

## 三、原生界面入口

- **输入框上方 2 个胶囊**：`卡兹技能`（打开精选技能面板）、`想法变目标`（读取输入框草稿走 `leader` 生成目标书）。
- **长按消息菜单 2 项**：`卡兹克润色`（走 `khazix-writer`）、`子代理审稿`（派**本机只读子代理**结合 `ponytail-review` 独立评审）。
- **状态条 / 加号工具 / 会话信息菜单**：打开面板、AI 日报与空间扫描、触发 `neat-freak` 收尾。
- **4 个原生面板**（对话详情「插件」页签或「全部功能」中打开）：
  1. **卡兹技能（Hub）**：显示插件版本和 Khazix/Ponytail/pstack 技能数量；25 行技能列表一键填入触发提示词；「开关技能」模式逐技能启停（用桥接 KV 持久化并实时 `invalidate()` 注册表）。
  2. **AI 日报**：拉取 AIHOT 的 24h / 日报 / 最热 / 近 7 天，预览 + 复制全文 + 填入输入框。
  3. **空间清理**：只读运行 `scan.py` 并保存 JSON，实时把摘要 patch 到面板，一键交给 AI 分级分析。
  4. **本机子代理**：纯本机 `subagent` 协作入口（子代理审稿、arena 多方案竞标、how 导读、why 考证、本机并行拆活），不含任何外部 CLI 调用。

## 四、目录与自动更新机制

```text
├── package.json                 # dsh.bundle.patch + dshGo 原生清单 + 打包文件白名单
├── curated.json                 # 精选策展配置（排除名单、来源地址、描述与调用策略覆盖）
├── skills/                      # Khazix 完整只读镜像（7 个目录逐字节同步，其中 agent-cast 只镜像不注册）
├── extra-skills/                # 从 Ponytail(5) 与 pstack(14) 同步并做确定性 DSH 补丁的技能目录
├── licenses/                    # 各上游 LICENSE 原件副本
├── upstream/                    # Khazix 锁文件、extra-sources.lock.json 与上游校验脚本
├── vendor/plugin-kit/           # 官方 @dsh-go/plugin-kit（不发布 npm，按子树 SHA 同步）
├── lib/
│   ├── skills.js                # 多目录 resourceBase SkillProvider（支持 per-skill invocation 策略）
│   ├── views.js / prompts.js    # 4 个面板、25 个技能提示词与本地子代理工作流
│   └── generated/skills-index.js
└── scripts/
    ├── sync-skills.mjs          # 同步 Khazix 镜像（Git blob/tree SHA 校验）
    ├── sync-extra.mjs           # 同步 Ponytail / pstack 精选技能并重放本地适配补丁
    ├── lib/extra-patches.mjs    # 精确上下文替换补丁（上游改写原句则抛错失败，拒绝半残补丁）
    ├── verify-sync.mjs          # 镜像完整性、剔除项未泄露、死链与索引新鲜度全量校验
    └── verify-patch.mjs         # 自动补丁路径与 package.json 字段白名单门禁
```

**自动升级策略**（GitHub Actions `sync.yml`，每天 UTC 03:17 + 手动触发）：
1. **三技能上游**：分别跟踪 Khazix `main`、Ponytail `skills` 路径提交、pstack `pstack/skills` 路径提交。已收录技能内容没变就不升版本；有变化时三个同步脚本用 `--no-bump` 只写内容，最后由 `auto-version.mjs` **统一只升一次版本号**并自动生成 Release `.tgz` 和 `SHA256SUMS`。
2. **补丁安全**：补丁替换全部做精确上下文断言，上游改动对应句子会导致同步测试失败并开 Issue，不会静默发布改坏一半的技能；`curated.json`、`.github/`、`scripts/`、`lib/` 均不在自动补丁白名单内。
3. **官方 SDK `@dsh-go/plugin-kit`**：监控 `ccch1mneyyy/dsh-Go` 的 `sdk/plugin-kit` 子树 SHA，用 Git tree 哈希和逐 blob 哈希双重核对后替换；若协议主版本 `PROTOCOL` 不再是 `1`，替换前直接拒绝自动合并。

## 五、开发自检

```sh
npm test                                  # 契约 + 真实 DSH SkillRegistry（本机装有 DSH 时）+ 面板/延后效果 + 打包测试
npm run check                             # plugin-kit 官方 --load 检查 + 全量同步/镜像一致性校验
node scripts/sync-extra.mjs --offline     # 校验 19 个扩展技能本地哈希与锁一致
node scripts/validate-upstream.mjs        # 运行上游原版 validate-package.py（需 PyYAML）
```

## 六、许可与致谢

- 插件工程代码采用 [MIT](./LICENSE)。
- Khazix Skills 版权归卡兹克及贡献者（MIT，`upstream/LICENSE`）；`aihot` 为官方只读镜像（MIT，`skills/aihot/LICENSE`）。
- Ponytail 版权归 DietrichGebert（MIT，`licenses/ponytail-LICENSE.txt`）。`extra-skills/` 内副本按 MIT 许可附带保留声明。
- pstack 版权归 Lauren Tan / Cursor 贡献者（MIT，`licenses/pstack-LICENSE.txt`）。`extra-skills/` 中对 pstack 技能的本地化适配（改本机 `subagent`、改 `.dsh/skills` 路径、合并本地参考文档）均已在上文和审计文档中公开说明。
- `@dsh-go/plugin-kit` 版权归 DSH-TUI / ccch1mneyyy（MIT，`vendor/plugin-kit/LICENSE`）。

English: [README.en.md](./README.en.md)
