const clip = (s, max) => String(s ?? '').trim().slice(0, max)

export const SKILL_CATALOG = {
  'agent-cast': {
    label: '多模型协作',
    icon: 'summary',
    hint: '调用本机其他 AI 一起出方案、审代码、干活',
    prompt: '请使用 agent-cast 技能（多模型协作）：先运行 cast.py show 看可用成员，再根据下面的任务选择合适的场景调用其他助手，最后汇总给我结论。\n\n任务：',
  },
  leader: {
    label: '领导拆目标',
    icon: 'bolt',
    hint: '把一句话拆成 /goal 可直接跑的任务书',
    prompt: '请使用 leader 技能，把我的想法拆成一份结构完整、边界清晰、验收明确、可直接交给 agent 长程执行的 /goal 目标任务书：',
  },
  'storage-analyzer': {
    label: '空间清理',
    icon: 'folder',
    hint: '只读扫描磁盘，三色分级给清理建议',
    prompt: '请使用 storage-analyzer 技能，先只读扫描本机存储（严禁扫描阶段删除文件），找出占空间大户，按 🟢可自动清理 / 🟡需人工判断 / 🔴谨慎清理 分级，并生成 HTML 报告给我路径：',
  },
  aihot: {
    label: 'AI HOT 资讯',
    icon: 'globe',
    hint: '免 Key 查今日 AI 日报与行业动态',
    prompt: '请使用 aihot 技能，实时请求 AIHOT（带 --compressed），帮我整理最近 24 小时最值得关注的 AI 动态（5-8 条，附来源链接）：',
  },
  'neat-freak': {
    label: '洁癖收尾',
    icon: 'chart',
    hint: '对齐文档、规则与记忆，审计执行',
    prompt: '请使用 neat-freak（洁癖）技能，对当前项目做一次知识收尾：核对项目文档、AGENTS.md/CLAUDE.md 规则与代码现状是否一致，清理临时残留并审计规则执行：',
  },
  'hv-analysis': {
    label: '横纵分析',
    icon: 'chart',
    hint: '万字级产品/公司/概念深度研究报告',
    prompt: '请使用 hv-analysis（横纵分析法）技能，联网取证后写一份纵轴讲历史因果、横轴对比竞品、最后交叉判断的深度研究报告（交付 Markdown 和 PDF）：\n\n研究对象：',
  },
  'khazix-writer': {
    label: '卡兹克写作',
    icon: 'document',
    hint: '按卡兹克文风写公众号长文/改稿',
    prompt: '请使用 khazix-writer 技能，先读风格参考文件，然后按卡兹克文风帮我写一篇有观点、有节奏、有人味的文章，素材/主题是：',
  },
}

export function skillPrompt(name, extra = '') {
  const meta = SKILL_CATALOG[name]
  const prefix = meta ? meta.prompt : `请加载并使用 ${name} 技能完成下面的任务：\n\n`
  return `${prefix}${clip(extra, 1200)}`.slice(0, 2000)
}

export function leaderFromDraft(draft) {
  const idea = clip(draft, 1200)
  return [
    '请加载并严格遵循 leader 技能，把下面这个想法写成一份可直接用 /goal 执行的完整目标任务书（包含目标定义、完成判据、边界约束、工作流和验收标准），放在代码块里方便我复制：',
    '',
    idea || '（请在这里填入你的想法，然后按 leader 技能流程向我追问或直接拆解）',
  ].join('\n').slice(0, 2000)
}

export function polishMessage(message) {
  const text = clip(message, 1400)
  return [
    '请使用 khazix-writer 技能（先读它的风格参考），把下面这段内容润色成卡兹克文风：更口语、更有画面感和观点、去掉 AI 腔和套话，保持事实不变，控制在相近篇幅。',
    '',
    text || '（请直接发给我你想润色的原文）',
  ].join('\n').slice(0, 2000)
}

export function castReviewMessage(message) {
  const text = clip(message, 1100)
  return [
    '请使用 agent-cast 技能，先运行 cast.py show 确认当前可用助手，然后用 review 或 check 场景请 1–2 个其他模型独立审阅下面这份内容，找出漏洞、反例和可改进点，最后由你汇总裁决：',
    '',
    text || '（请审查本轮/上述方案，若为空先问我审什么）',
  ].join('\n').slice(0, 2000)
}

export const CAST_SCENES = [
  { id: 'ask', label: '随便问', subtitle: '拿不准的问题，让其他助手也答一份' },
  { id: 'plan', label: '出方案', subtitle: '多模型独立出方案再择优' },
  { id: 'check', label: '看方案', subtitle: '找漏洞、反例和落地风险' },
  { id: 'review', label: '审改动', subtitle: '交叉 code review 当前改动' },
  { id: 'work', label: '派活干', subtitle: '把明确子任务交给其他助手执行' },
]

export function castScenePrompt(scene, draft = '') {
  const found = CAST_SCENES.find((s) => s.id === scene) ?? CAST_SCENES[0]
  return [
    `请用 agent-cast 技能的 ${found.id}（${found.label}）场景，让合适的本机 AI 助手参与，目标要求如下：先 cast.py show 确认阵容，再把结果汇总给我并注明各自贡献。`,
    '',
    clip(draft, 1200) || '（在这里补充具体任务内容）',
  ].join('\n').slice(0, 2000)
}
