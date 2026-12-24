const clip = (s, max) => String(s ?? '').trim().slice(0, max)

export const SKILL_CATALOG = {
  // Khazix 精选 6 个（剔除外部 CLI 编排的 agent-cast）
  leader: {
    label: '领导拆目标', source: 'Khazix', hint: '把一句话拆成 /goal 可跑的任务书',
    prompt: '请用 skill 工具加载 leader 技能，把下面的想法拆成一份目标清晰、边界明确、验收可执行的目标任务书：\n',
  },
  'storage-analyzer': {
    label: '空间清理', source: 'Khazix', hint: '只读磁盘扫描与三色清理分级',
    prompt: '请用 skill 工具加载 storage-analyzer 技能，全程只读扫描存储并给出 🟢/🟡/🔴 分级建议与 HTML 报告路径：',
  },
  aihot: {
    label: 'AI 热点资讯', source: 'Khazix', hint: '免 Key 实时查 AI 日报与动态',
    prompt: '请用 skill 工具加载 aihot 技能，实时查询并整理最近 24 小时最值得关注的 AI 动态（附来源链接）：',
  },
  'neat-freak': {
    label: '洁癖收尾', source: 'Khazix', hint: '对齐文档、规则与记忆',
    prompt: '请用 skill 工具加载 neat-freak 技能，对当前项目做知识收尾，对齐文档、AGENTS.md/CLAUDE.md 与代码现状：',
  },
  'hv-analysis': {
    label: '横纵分析', source: 'Khazix', hint: '纵史横比深度研究报告',
    prompt: '请用 skill 工具加载 hv-analysis 技能，联网取证后做纵轴历史与横轴竞品的深度研究报告：\n\n研究对象：',
  },
  'khazix-writer': {
    label: '卡兹克写作', source: 'Khazix', hint: '卡兹克文风公众号长文',
    prompt: '请用 skill 工具加载 khazix-writer 技能，按卡兹克文风写一篇有观点有人味的长文，素材/主题是：\n',
  },

  // Ponytail 精选 5 个
  ponytail: {
    label: '极简工程师', source: 'Ponytail', hint: '最小完整改动，拒绝多余抽象',
    prompt: '请用 skill 工具加载 ponytail 技能进入极简高级工程师模式（用最少的完整代码解决真实需求，不加无关抽象），本次任务：\n',
  },
  'ponytail-review': {
    label: '改动评审', source: 'Ponytail', hint: '按正确/安全/负载/测试审改动',
    prompt: '请用 skill 工具加载 ponytail-review 技能，对指定改动（未提交、分支或 PR）做一次只读高质量评审：',
  },
  'ponytail-audit': {
    label: '全仓库体检', source: 'Ponytail', hint: '审计 bug、安全、负载与过度设计',
    prompt: '请用 skill 工具加载 ponytail-audit 技能，对整个仓库或指定模块做质量与安全体检并给出可执行整改清单：',
  },
  'ponytail-debt': {
    label: '技术债台账', source: 'Ponytail', hint: '汇总 shortcut 标记成债务表',
    prompt: '请用 skill 工具加载 ponytail-debt 技能，扫描代码中的 `shortcut:` 标记并汇总成技术债台账（只读不改文件）。',
  },
  'ponytail-task-to-pr': {
    label: '任务转 PR', source: 'Ponytail', hint: 'worktree→编码→评审→提 PR',
    prompt: '请用 skill 工具加载 ponytail-task-to-pr 技能，按流程把下面的任务做成 GitHub PR（推送/建 PR 前先向我确认计划；需本机有 git 和已登录的 gh CLI）：\n\n任务：',
  },

  // pstack 精选 14 个（全部改由本机 DSH 子代理/本机工具运行）
  tdd: {
    label: 'TDD 红绿重构', source: 'pstack', hint: '一次一个失败测试驱动实现',
    prompt: '请用 skill 工具加载 tdd 技能，严格按红-绿-重构循环为下面的需求写测试和最小实现：\n',
  },
  'typescript-best-practices': {
    label: 'TS 类型规范', source: 'pstack', hint: 'TS 类型安全与模式参考',
    prompt: '请用 skill 工具加载 typescript-best-practices 技能（它会指引你读本地 type-system 原则参考），用类型安全的方式处理下面的 TypeScript 任务：\n',
  },
  how: {
    label: '代码怎么运作', source: 'pstack', hint: '派本机子代理做架构导读',
    prompt: '请用 skill 工具加载 how 技能，用本机子代理帮我讲清楚下面这块代码是怎么工作的：\n',
  },
  why: {
    label: '为什么这么写', source: 'pstack', hint: '从 git 历史与 PR 记录找原因',
    prompt: '请用 skill 工具加载 why 技能，从 git 提交和 PR 讨论记录里考证下面这段设计/代码为什么这样写，并附证据：\n',
  },
  'blast-radius': {
    label: '改动波及面', source: 'pstack', hint: '动手前摸清隐藏影响面',
    prompt: '请用 skill 工具加载 blast-radius 技能，分析如果我做下面这个改动，哪些地方可能受影响或出故障（并派本机独立子代理交叉查漏）：\n',
  },
  arena: {
    label: '本机方案竞标', source: 'pstack', hint: '本机多子代理出方案盲评择优',
    prompt: '请用 skill 工具加载 arena 技能，只用本机 DSH 子代理（subagent 工具，不调外部 CLI）围绕下面任务做多方案竞标、交叉盲评和择优融合：\n\n任务：',
  },
  reframe: {
    label: '换个角度重构', source: 'pstack', hint: '升维化解互相卡死的要求',
    prompt: '请用 skill 工具加载 reframe 技能，帮我换一个更高一层的抽象视角重构下面这个卡住的问题，并验证重构后问题真的消失了：\n',
  },
  correct: {
    label: '把纠错固化', source: 'pstack', hint: '把反复犯的错写进类型/lint/测试',
    prompt: '请用 skill 工具加载 correct 技能，把我反复纠正的这类错误通过架构边界、类型、lint 或测试固化下来，而不是只加口头提醒：\n',
  },
  'technical-writing': {
    label: '技术文档写作', source: 'pstack', hint: 'README/开发者文档规范写作',
    prompt: '请用 skill 工具加载 technical-writing 技能（配合本地 unslop 原则去套话），帮我写或改一份清晰的技术文档（README / API 文档 / 使用指南）：\n',
  },
  unslop: {
    label: '去 AI 套话', source: 'pstack', hint: '清掉填充词与模板腔',
    prompt: '请用 skill 工具加载 unslop 技能，清理下面这段文字里的 AI 套话、空洞修饰和模板腔，保留全部事实信息：\n',
  },
  'benchmark-checklist': {
    label: '性能测试核查', source: 'pstack', hint: '提速数据可信吗？逐项核验',
    prompt: '请用 skill 工具加载 benchmark-checklist 技能，帮我核验这次性能测量/提速结论是否可信（找瓶颈、查噪声与重复性、验证真实工作量），数据/脚本如下：\n',
  },
  'create-verification-skill': {
    label: '生成验收技能', source: 'pstack', hint: '为项目生成 .dsh/skills 验收器',
    prompt: '请用 skill 工具加载 create-verification-skill 技能，先了解项目真实运行方式并向我简短提问，再在当前项目生成 `.dsh/skills/verify-<app>/` 项目验收技能：',
  },
  'maintain-verification-skill': {
    label: '维护验收技能', source: 'pstack', hint: '功能变更后更新验收地图',
    prompt: '请用 skill 工具加载 maintain-verification-skill 技能，根据最近的代码或功能变更更新项目里现有的 `.dsh/skills/verify-<app>/` 验收技能与功能地图：',
  },
  'show-me-your-work': {
    label: '决策轨迹记录', source: 'pstack', hint: '长任务留可审计 TSV 决策日志',
    prompt: '请用 skill 工具加载 show-me-your-work 技能，为接下来的长任务开启 TSV 决策轨迹记录，并在收尾时派本机只读子代理做复盘核对。任务：\n',
  },
}

export function skillPrompt(name, extra = '') {
  const meta = SKILL_CATALOG[name]
  const prefix = meta ? meta.prompt : `请用 skill 工具加载 ${name} 技能并完成下面的任务：\n\n`
  return `${prefix}${clip(extra, 1200)}`.slice(0, 2000)
}

export function leaderFromDraft(draft) {
  const idea = clip(draft, 1200)
  return [
    '请用 skill 工具加载 leader 技能，把下面这个想法写成一份可直接用 /goal 执行的完整目标任务书（包含目标定义、完成判据、边界约束、工作流和验收标准），放在代码块里方便我复制：',
    '',
    idea || '（请在这里填入你的想法）',
  ].join('\n').slice(0, 2000)
}

export function polishMessage(message) {
  const text = clip(message, 1400)
  return [
    '请用 skill 工具加载 khazix-writer 技能，把下面这段内容润色成卡兹克文风（更有画面感和观点、去掉 AI 套话、保持事实不变、篇幅相近）：',
    '',
    text || '（请发给我你想润色的原文）',
  ].join('\n').slice(0, 2000)
}

export function subagentReviewMessage(message) {
  const text = clip(message, 1100)
  return [
    '请用 DSH 内置的 `subagent` 工具在本机派生 1 个**只读子代理**（在当前引擎本地运行，不调用外部 AI CLI，在提示词里要求只读、不改任何文件），并先让子代理或你加载 `ponytail-review` 技能的评审标准，独立审查下面这份内容找逻辑漏洞、安全隐患和测试缺口，最后由你汇总核心结论：',
    '',
    text || '（可留空，让子代理审查当前对话里刚给出的方案/改动）',
  ].join('\n').slice(0, 2000)
}

export const LOCAL_FLOWS = [
  { id: 'review', label: '本机子代理审稿', subtitle: '本机只读子代理按 ponytail-review 独立评审' },
  { id: 'arena', label: '多方案竞标 arena', subtitle: '本机多个子代理各出方案，交叉盲评择优' },
  { id: 'how', label: '架构导读 how', subtitle: '1 个本机子代理读懂模块并讲明白' },
  { id: 'why', label: '历史考证 why', subtitle: '翻 git 历史找设计原因（主代理直接做）' },
  { id: 'parallel', label: '本机并行拆活', subtitle: '把独立子任务同时交给多个本机子代理' },
]

export function localFlowPrompt(flow) {
  switch (flow) {
    case 'review':
      return subagentReviewMessage('')
    case 'arena':
      return '请用 skill 工具加载 arena 技能，只用本机 DSH `subagent` 子代理（不调外部 CLI）帮我做多方案竞标。任务：'
    case 'how':
      return '请用 skill 工具加载 how 技能，派 1 个本机只读 `subagent` 子代理帮我把下面这块代码讲明白：'
    case 'why':
      return '请用 skill 工具加载 why 技能，从 git 历史和 PR 记录考证下面这块代码为什么这样设计（列出证据来源）：'
    case 'parallel':
      return '请把下面的任务拆成互不写同一文件的独立子任务，在同一条消息里同时调用多个本机 `subagent` 工具并行执行（走你已配置的模型路由，不调外部 CLI），全部返回后由你汇总并交叉检查冲突。任务：'
    default:
      return '请用本机 DSH `subagent` 子代理帮我处理下面的任务（不调用外部 AI CLI）：'
  }
}
