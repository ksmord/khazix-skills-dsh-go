# 技能查重与冲突分析报告（Khazix × Ponytail × pstack → DSH 精选）

> 审计对象：
> - 本插件原有：`KKKKhazix/khazix-skills`（7 个技能，锁定 v1.4.3）
> - 新来源 A：`DietrichGebert/ponytail`（`skills/` 下 7 个技能，MIT，DietrichGebert）
> - 新来源 B：`cursor/plugins` 的 `pstack`（`pstack/skills/` 下 60 个技能 + `automations/` 下 3 个 Slack Benny 运维技能，MIT，Lauren Tan）
> - 本机约束：用户明确要求**只用本机 DSH 子代理运行**，不要外部多 agent / 外部 AI CLI；DSH 本身已带 `subagent`、`workflow`、`memory`、`skill` 等内建工具。

## 一、结论一览

| 来源 | 上游技能数 | 收录进插件 | 剔除 | 处理原则 |
|---|---:|---:|---:|---|
| Khazix Skills | 7 | **6** | 1（`agent-cast`） | 保留核心方法论；剔除外部 AI CLI 编排 |
| Ponytail | 7 | **5** | 2（`ponytail-help`、`ponytail-gain`） | 保留最小实现与审查体系；剔除自指帮助/跑分宣传 |
| pstack（`skills/`） | 60 | **14** | 46 | 只收不重复的原子方法论，全部改由本机工具/子代理执行 |
| pstack（`automations/` Slack Bot 技能） | 3 | **0** | 3 | Slack/Grok 运营 Bot 专用流水线，非通用编程能力，全部不收录 |
| **合计** | **77** | **25** | **52** | 激活目录从 78 收敛到 **25 个互不冲突的原子能力** |

## 二、我们自己的技能剔除了什么、为什么

- **剔除 `agent-cast`（只取消注册，磁盘镜像保留原样）**：
  - **冲突**：它通过 `cast.py` 启动外部 `claude`/`codex`/`gemini` CLI 进程做多模型协作，而你明确要求只用本机 DSH 子代理，且本机 Ubuntu 环境里并未安装这些外部 CLI。
  - **重复**：多模型/多角色并行协作已由 DSH 本机 `subagent` 工具 + 新收录的 `arena`（本机多方案竞标）覆盖。
  - **界面同步清理**：原「多模型协作」面板（`cast`）和「多模型审稿」长按菜单已替换为「**本机子代理**」（`subagents`）面板和「**子代理审稿**」菜单，只引导使用 `subagent` 本机工具；`lib/cast.js` 外部 CLI 执行器已从插件代码中删除。
- 保留的 6 个：`leader`、`storage-analyzer`、`aihot`、`neat-freak`、`hv-analysis`、`khazix-writer`。
- 为保证上游同步锁的逐字节验证，`skills/` 目录仍完整镜像上游全部 7 个目录（`curated.json` 的 `exclude['khazix-skills'] = ['agent-cast']` 决定哪些进入激活索引和面板，镜像完整性不受影响）。

## 三、跨来源的重复与冲突矩阵（核心判断依据）

| 冲突/重复簇 | 涉及技能 | 裁决结果 |
|---|---|---|
| **外部多 agent vs 本机子代理** | `agent-cast`（外部 CLI） vs `arena`/`swarm`（派子代理） vs DSH 原生 `subagent` | 剔除 `agent-cast`；`arena` 改写为只派本机 `subagent`；`swarm` 剔除（与原生并行委派重复） |
| **极简主义重复** | ponytail 的 `ponytail` vs pstack 的 `principle-laziness-protocol`、`principle-subtract-before-you-add` | 只留更完整的 `ponytail`（含范围检查、分级、债标记），24 个 principle 微技能不独立注册 |
| **改动/仓库评审重复** | `ponytail-review`（diff 评审） vs `interrogate`（对抗执行评审） vs `ponytail-audit`（全库体检） | 留 `ponytail-review` + `ponytail-audit`（改动 vs 全库分工清晰）；剔除 `interrogate` |
| **注释约定直接冲突** | `ponytail` / `ponytail-debt`（依赖 `shortcut:` 注释做债务追踪） vs `no-comments`（要求删光注释） | 留 ponytail 债务闭环，剔除 `no-comments` |
| **纠错与规则沉淀重叠** | `correct`、`no-prose`、`reflect`、pstack `automate-me` vs 原有 `neat-freak` | `neat-freak` 管文档/规则与代码对齐；只留 `correct` 管“反复犯错→架构/类型/lint/测试固化”；其余剔除 |
| **写作类触发词撞车** | `khazix-writer`（公众号文风） vs `unslop`（去 AI 套话） vs `technical-writing`（技术文档） | 保留三者但用 `descriptionOverrides` 明确划界：`unslop` 又是 `technical-writing` 和 `blast-radius` 的内部依赖，必须成组保留；`technical-writing` 正好覆盖 `khazix-writer` 明确排除的技术文档场景 |
| **目标拆解 / 长任务执行重叠** | `leader` vs `sharpen` vs `figure-it-out` vs `poteto-mode` | `leader` 只负责写 `/goal` 任务书（职责纯粹）；剔除 `sharpen`（微提示词改写）、`figure-it-out` 和 `poteto-mode`（庞大执行外壳，与 DSH 原生 /goal + 本机子代理重复）；长任务留痕需求由收录的 `show-me-your-work` 补齐 |

## 四、Ponytail：收录 5 / 7

- **收录**：`ponytail`、`ponytail-review`、`ponytail-audit`、`ponytail-debt`、`ponytail-task-to-pr`（5 个技能正文保持上游原文，未改动字节；完整文件原样从 Git blob 拉取并校验 Git tree SHA）。
- **未收录 2 个**：`ponytail-help`（自指帮助菜单，且含 Claude/Codex 专属斜杠命令说明，与本插件 README 和面板帮助重复）、`ponytail-gain`（展示上游 benchmark 节省跑分的静态宣传数字，不处理用户实际任务）。
- **注意**：`ponytail-task-to-pr` 上游声明依赖 `gh` CLI 登录态和 `ponytail-review`（两者均已打包）；未登录 `gh` 时不影响其他 24 个技能使用。其 `disable-model-invocation: true` 在 curated 索引里统一放开为可模型加载（因为 SKILL.md 内部本身有“先给用户看计划、等用户同意再推送/建 PR”的安全门禁）。

## 五、pstack：收录 14 / 60（外加 2 份本地原则参考文档）

| 收录技能 | 补充的新能力（本插件原来没有） | 本地化适配（只改本插件内副本，不动上游） |
|---|---|---|
| `tdd` | 严格一次一个失败测试的红-绿-重构 | 原文收录（放开模型自动加载） |
| `typescript-best-practices` | TS 类型安全表 + `references/patterns.md` 模式库 | 把 `type-system-discipline`、`boundary-discipline` 两篇原则复制到本技能 `references/principles/*.md`，引用改成读本地文件 |
| `how` | 派 1 个只读子代理做架构导读 | 改为 DSH `subagent` 工具（去掉 Cursor 专属 `Task`/`subagent_type`/`readonly` 参数） |
| `why` | 从 git 提交与 PR 讨论考证“为什么这样写” | 原文收录（纯方法，无路径依赖） |
| `blast-radius` | 改前评估隐藏影响面 + 独立子代理交叉查漏 | 原文收录（内部引用的 `how`/`why`/`arena`/`unslop` 均已收录） |
| `arena` | 多候选生成 → 交叉盲评 → 嫁接 → 实测 | 改为本机 `subagent` + `list_subagent_models`，去掉 `claude/gemini` slug、`poteto-mode` 与 principle 外部引用 |
| `reframe` | 升维重构问题，化解互斥约束 | 原文收录 |
| `correct` | 把反复纠正的错误固化进架构/类型/lint/测试 | 原文收录 |
| `technical-writing` | 软件 README/API/开发者文档规范（补 `khazix-writer` 不写技术文档的空白） | 原文收录（其依赖 `unslop` 已同步收录） |
| `unslop` | 清理 AI 套话、填充词与模板腔 | 原文收录；通过描述覆盖与 `khazix-writer` 划清触发边界 |
| `benchmark-checklist` | 性能测量可信性核查（瓶颈、噪声、是否真做了功） | 原文收录（Linux 下 `uptime`/`nproc`/profiler 标准工具） |
| `create-verification-skill` | 为项目生成可冷启动执行的验收 skill | `.cursor/skills/` 路径改为 DSH 原生发现的 `.dsh/skills/`（其引用的 `maintain-verification-skill` 同组收录） |
| `maintain-verification-skill` | 功能变更后更新验收地图 | 同上，`.cursor/skills/` → `.dsh/skills/` |
| `show-me-your-work` | 长任务可审计 TSV 决策日志（自带 `scripts/log.sh` 与模板） | 把审计来源改为本会话真实执行结果/文件 diff，把“跨厂商外部子代理复盘”改为本机 `subagent` 复盘，去掉 principle 外部引用 |

### 未收录的 46 个 pstack 技能（逐组列全）

#### Poteto 全家桶外壳与 Cursor 模型配置依赖（3 个）

- **技能**：`poteto-help`, `poteto-mode`, `setup-pstack`
- **原因**：强绑定 `poteto-agent` 自定义 Cursor 子代理、`~/.cursor/rules/pstack-models.mdc` 写死模型 slug 和 40+ 互相关联的 playbook，与 DSH 原生 /goal、模型设置及本机子代理配置冲突。

#### 原生扇出/编排重复（4 个）

- **技能**：`architect`, `figure-it-out`, `sharpen`, `swarm`
- **原因**：`swarm` 只是并行 fan-out，与 DSH 原生 subagent 并行调用和 workflow 工具重复；`architect`/`figure-it-out` 与 leader（目标拆解）+ ponytail（最小完整实现）/本机子代理重复；`sharpen` 与 leader 的目标澄清重复。

#### 审查重复与手机端负载过重（1 个）

- **技能**：`interrogate`
- **原因**：与 ponytail-review（改动评审）、ponytail-audit（全仓库审计）重复，且会在后台同时拉起一大组审查子代理，手机上资源开销过大。

#### 24 个 principle-* 微原则（24 个）

- **技能**：`principle-attack-the-premise`, `principle-boundary-discipline`, `principle-build-the-lever`, `principle-encode-lessons-in-structure`, `principle-exhaust-the-design-space`, `principle-experience-first`, `principle-explain-the-number`, `principle-fix-root-causes`, `principle-foundational-thinking`, `principle-guard-the-context-window`, `principle-laziness-protocol`, `principle-make-operations-idempotent`, `principle-migrate-callers-then-delete-legacy-apis`, `principle-minimize-reader-load`, `principle-model-the-domain`, `principle-never-block-on-the-human`, `principle-outcome-oriented-execution`, `principle-prove-it-works`, `principle-redesign-from-first-principles`, `principle-separate-before-serializing-shared-state`, `principle-sequence-verifiable-units`, `principle-subtract-before-you-add`, `principle-test-behavior-not-implementation`, `principle-type-system-discipline`
- **原因**：24 个微型原则（各 300–1100 字符）全部作为独立技能会挤爆 `<available_skills>` 上下文目录并互相抢触发。与 ponytail 的极简原则、tdd、correct 大量重叠；其中 `typescript-best-practices` 真正需要的 2 个原则已作为本地参考文档内嵌到该技能 `references/principles/` 下。

#### 纠错/复盘/注释簇重复或冲突（3 个）

- **技能**：`no-comments`, `no-prose`, `reflect`
- **原因**：`reflect` 依赖 Cursor 会话转录路径且与 correct/neat-freak 重叠；`no-prose` 与 correct 都把口头规则固化成代码/lint/测试，且引用 poteto-mode 的 eval playbook；`no-comments` 激进删注释，直接与 ponytail 的 `shortcut:` 技术债标记注释约定冲突（且依赖 comment-sicko 专属 agent）。

#### Cursor 会话路径绑定与复述类微技能（4 个）

- **技能**：`bro`, `in-your-own-words`, `recall`, `teach`
- **原因**：`recall` 依赖 `~/.cursor/projects/*/agent-transcripts/`，DSH 有自己的会话存储与恢复机制；`bro` 和 `in-your-own-words` 都是百字级“换白话复述一遍”提示词，彼此重复且与日常指令重复；`teach` 的架构导读已被收录的 how + why 覆盖。

#### 自动沉淀 -mode 技能与 Kimi/决策日志重叠（2 个）

- **技能**：`automate-me`, `ketchup`
- **原因**：`automate-me` 与收录的 correct（纠错固化）及 DSH 原生 memory / AGENTS.md 记忆能力重叠；`ketchup` 引用了被剔除的 `../bro/SKILL.md`，且“同步刚才改了什么”与 DSH 会话摘要/状态条重叠。

#### 重型形式化验证 / 状态机工具链（3 个）

- **技能**：`create-formal-verification-skill`, `maintain-formal-verification-skill`, `statechart`
- **原因**：强依赖外部 TLA+ TLC（Java/mise）或 Lean 4.34.1 工具链（手机上需额外下载数百 MB），且 `statechart/scripts` 自带约 500 个文件、3MB+ 脚本与测试夹具；三者又互相引用 `STATECHART.md` 形成小闭环，与收录的 tdd / benchmark-checklist 验证体系不对等。

#### 内容爆款流水线 / Bot 视频管线（2 个）

- **技能**：`ketchup-video`, `make-bot-ui`
- **原因**：依赖 Grok Bot webhook、ffmpeg/视频合成后端和 Slack bot 任务流，面向运营机器人而非编程/知识工作；在手机上属于外部平台绑定。另 `automations/benny/skills/` 下 3 个 Slack Benny 运维技能（`reproduce-and-fix-issues`、`setup-benny`、`triage-issue-reports`）面向 Slack Bot 机器人后台运维与视频复现流水线，强依赖 bot 运行环境，同样不收录。

## 六、关键兼容性处理：为什么放开 `disable-model-invocation`

pstack 的叶子技能 frontmatter 几乎都写了 `disable-model-invocation: true`——这是因为它原设计由 `poteto-mode` 用**文件路径直接 `Read` `../<name>/SKILL.md`** 来加载叶子技能，不让模型走 Cursor 的 skill 工具。
但我们**没有收录 `poteto-mode`**。如果在 DSH 里照搬 `modelInvocable: false`，模型就永远无法通过 `skill` 工具自动加载 `tdd`、`how`、`technical-writing` 等技能，只能靠你手动敲斜杠命令。因此：
- `curated.json` 的 `invocationDefault` 统一设为 `{ modelInvocable: true, userInvocable: true }`，模型和用户都能用；
- 由于上游原始 frontmatter 未在 `skills/` 镜像中改动（`skills/` 只放 Khazix 镜像；`extra-skills/` 保留原 frontmatter 文本），真正的调用策略由 `lib/generated/skills-index.js` 显式传给 `createSkillProvider`，逻辑完全可控可测。

## 七、跟随上游更新时如何防止补丁腐烂

1. `scripts/sync-extra.mjs` 每天随 `sync.yml` 检查 `DietrichGebert/ponytail`（`skills` 路径最近提交）和 `cursor/plugins`（`pstack/skills` 路径最近提交）。
2. 只下载**未被 `curated.json` 排除**的技能目录（被剔除的 `statechart` 那 500 个文件根本不会下载），下载后先核对上游原始 `gitTreeSha`。
3. 在本地副本上重放 `scripts/lib/extra-patches.mjs` 的精确上下文替换补丁：**上游一旦改写了这些被替换的原句，补丁函数直接抛错中断同步**，测试门禁不会过、main 不会被写入，并自动开 Issue 提醒人工更新补丁。
4. `curated.json` 不在自动同步的补丁白名单内（`scripts/verify-patch.mjs` 强制拦截），自动同步永远无法悄悄改变剔除名单。
