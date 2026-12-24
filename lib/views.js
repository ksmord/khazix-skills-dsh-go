import {
  stack, row, text, callout, metric, list, actions, action, bind,
  effects,
} from '../vendor/plugin-kit/lib/index.js'
import { SKILL_CATALOG, skillPrompt, leaderFromDraft, polishMessage, subagentReviewMessage, LOCAL_FLOWS, localFlowPrompt } from './prompts.js'
import { fetchAihot, clipMarkdown, AIHOT_KINDS } from './net.js'
import { quickDiskStat, runStorageScan, scanPromptForResult } from './storage.js'
import { skillPathsForEntry } from './skills.js'

const GITHUB_URL = 'https://github.com/ksmord/khazix-skills-dsh-go'
const isEn = (locale) => String(locale ?? '').toLowerCase().startsWith('en')
const L = (locale, zh, en) => (isEn(locale) ? en : zh)

export function createUiState({ pluginRoot, skillsRoot, skills, upstream, cacheDir, adapters = {} }) {
  return {
    pluginRoot,
    skillsRoot,
    skills,
    upstream: upstream ?? {},
    cacheDir,
    adapters,
    disabled: new Set(),
    hubManageMode: false,
    aihotCache: null,
    scanCache: null,
    dshGo: null,
    skillsControl: null,
    persistChain: Promise.resolve(),
  }
}

export function isSkillEnabled(state, name) {
  return !state.disabled.has(name)
}

function persistDisabled(state) {
  const storage = state.dshGo?.storage
  if (!storage) return
  const listCopy = [...state.disabled].sort()
  state.persistChain = state.persistChain.then(() => storage.set('disabledSkills', listCopy)).catch(() => {})
}

export function loadDisabled(state) {
  const storage = state.dshGo?.storage
  if (!storage) return Promise.resolve()
  return storage.get('disabledSkills')
    .then((saved) => {
      if (Array.isArray(saved)) {
        const known = new Set(state.skills.map((s) => s.name))
        state.disabled = new Set(saved.filter((n) => typeof n === 'string' && known.has(n)))
        state.skillsControl?.invalidate()
      }
    })
    .catch(() => {})
}

function hubData(state, locale) {
  const total = state.skills.length
  const enabledCount = state.skills.filter((s) => isSkillEnabled(state, s.name)).length
  const manage = state.hubManageMode
  const countBySource = (id) => state.skills.filter((s) => s.sourceId === id).length
  const items = state.skills.map((entry) => {
    const meta = SKILL_CATALOG[entry.name] ?? { label: entry.name, hint: entry.description.slice(0, 36) }
    const enabled = isSkillEnabled(state, entry.name)
    return {
      title: meta.label,
      subtitle: `${meta.source ? meta.source + ' · ' : ''}${meta.hint}`.slice(0, 60),
      trailing: manage ? (enabled ? L(locale, '已开启', 'On') : L(locale, '已停用', 'Off')) : L(locale, '去使用', 'Use'),
      tone: manage ? (enabled ? 'good' : 'warn') : 'info',
      action: action(manage ? 'toggleSkill' : 'useSkill', { name: entry.name }),
    }
  })
  return {
    versionLabel: `v${state.upstream.version ?? '—'}`,
    enabledLabel: `${enabledCount}/${total}`,
    sourcesText: `Khazix ${countBySource('khazix-skills')} · Ponytail ${countBySource('ponytail')} · pstack ${countBySource('pstack')}`,
    modeButtonLabel: manage ? L(locale, '完成', 'Done') : L(locale, '开关技能', 'Manage'),
    tip: manage
      ? L(locale, '点任意技能行可停用或启用，选择会自动保存并立即刷新技能注册表。', 'Tap a skill to toggle it on or off. Saved automatically.')
      : L(locale, '已剔除外部多 agent（agent-cast）与重复技能。点技能行填入触发提示词；点「开关技能」可停用不常用的项。', 'Curated skills, deduplicated. Tap a row to insert a prompt.'),
    items,
  }
}

function aihotData(state, locale) {
  const c = state.aihotCache
  if (!c) {
    return {
      kindLabel: L(locale, '尚未拉取', 'Not loaded'),
      previewText: L(locale, '点上方任一按钮实时拉取 aihot.news 内容（免 API Key），下方可预览并一键复制或填入输入框。', 'Tap a button above to fetch aihot.news live (no API key needed).'),
    }
  }
  return {
    kindLabel: `${c.label} · ${c.timeLabel}`,
    previewText: clipMarkdown(c.full, 1500),
  }
}

function storageData(state, locale) {
  const stat = quickDiskStat('/')
  const c = state.scanCache
  return {
    usedValue: stat ? `${stat.usedPercent}%` : '—',
    freeValue: stat ? `${stat.freeGiB} GB` : '—',
    summaryText: c
      ? `${L(locale, '上次扫描', 'Last scan')}：${c.summary.itemCount} 项 / ${c.summary.groupCount} 组${c.summary.diskText ? '\n' + c.summary.diskText : ''}\n` +
        (c.summary.topItems.slice(0, 5).map((i) => `• ${i.size_h}  ${i.name}`).join('\n') || L(locale, '未发现大目录项', 'No large items found'))
      : L(locale, '尚未做完整目录扫描。点击下方「开始只读扫描」，约几十秒出结果（不会删除任何文件）。', 'No full scan yet. Tap Scan to run a read-only scan (never deletes files).'),
  }
}

export function registerNativeUi(ctx, state) {
  state.dshGo = ctx.dshGo

  if (typeof ctx.dshGo.strip === 'function') {
    ctx.dshGo.strip('khazix-strip', (scope, emit, caps) => {
      emit({ text: L(caps?.locale, `精选技能 ${state.skills.length} 项`, `Curated skills (${state.skills.length})`), icon: 'tool' })
      return () => {}
    })
  }

  // Top-level invocations.
  ctx.dshGo.on('leader-goal', (scope, event) => ({
    insert: leaderFromDraft(scope?.draft),
    toast: L(event?.locale, '已生成目标书提示词', 'Goal prompt inserted'),
  }))
  ctx.dshGo.on('khazix-polish', (scope, event) => ({
    insert: polishMessage(scope?.message),
    toast: L(event?.locale, '已放入润色指令，点发送即可', 'Polish prompt inserted'),
  }))
  ctx.dshGo.on('subagent-review', (scope, event) => ({
    insert: subagentReviewMessage(scope?.message),
    toast: L(event?.locale, '已放入本机子代理审稿指令', 'Local subagent review prompt'),
  }))
  ctx.dshGo.on('session-neat', () => ({ insert: skillPrompt('neat-freak') }))
  ctx.dshGo.on('session-storage', () => ({ open: 'panel:storage' }))

  // Hub panel.
  ctx.dshGo.panel('hub', {
    view: (scope, caps) => {
      const locale = caps?.locale
      return stack({
        title: L(locale, '精选技能箱', 'Curated Skills'),
        children: [
          row([
            metric({ label: L(locale, '插件版本', 'Plugin'), value: bind('versionLabel') }),
            metric({ label: L(locale, '已开启技能', 'Enabled'), value: bind('enabledLabel'), tone: 'good' }),
          ]),
          text(bind('sourcesText'), { tone: 'muted' }),
          callout(bind('tip'), { tone: 'info' }),
          list(bind('items')),
          actions([
            { label: bind('modeButtonLabel'), action: 'toggleHubMode', icon: 'tool' },
            { label: L(locale, 'GitHub 仓库', 'GitHub'), action: 'openRepo', icon: 'globe' },
          ]),
        ],
      })
    },
    data: (scope, emit, caps) => {
      emit(hubData(state, caps?.locale))
      return () => {}
    },
    actions: {
      toggleHubMode: () => {
        state.hubManageMode = !state.hubManageMode
        return [{ refresh: true }, effects.toast(state.hubManageMode ? '管理模式：点技能行可开关' : '已退出管理模式')]
      },
      useSkill: (scope, event) => {
        const name = String(event?.value?.name ?? '')
        const entry = state.skills.find((s) => s.name === name)
        if (!entry) return effects.toast('找不到该技能')
        if (!isSkillEnabled(state, name)) return effects.toast('该技能已停用，请先开启')
        if (entry.modelInvocable === false) {
          return { insert: `/${name} `.slice(0, 2000), toast: '已输入技能命令，补充要求后发送' }
        }
        return { insert: skillPrompt(name) }
      },
      toggleSkill: (scope, event) => {
        const name = String(event?.value?.name ?? '')
        if (!state.skills.some((s) => s.name === name)) return effects.toast('找不到该技能')
        if (state.disabled.has(name)) state.disabled.delete(name)
        else state.disabled.add(name)
        persistDisabled(state)
        state.skillsControl?.invalidate()
        return [
          { refresh: 'hub' },
          effects.toast(isSkillEnabled(state, name) ? '已开启该技能' : '已停用该技能'),
        ]
      },
      openRepo: () => ({ link: GITHUB_URL }),
    },
  })

  // AIHOT panel.
  const deferredAihot = (kind) => ({
    pending: { label: '正在拉取资讯', timeoutMs: 45_000 },
    result: async (signal) => {
      try {
        const full = await fetchAihot(kind, { signal, fetchImpl: state.adapters.fetchImpl })
        const now = new Date()
        const timeLabel = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
        state.aihotCache = { kind, label: AIHOT_KINDS[kind]?.label ?? kind, full, timeLabel }
        return [
          effects.patch({ kindLabel: `${AIHOT_KINDS[kind]?.label ?? kind} · ${timeLabel}`, previewText: clipMarkdown(full, 1500) }, 'aihot'),
          effects.toast('已拉到最新资讯，可预览/复制/插入'),
        ]
      } catch (err) {
        const msg = String(err?.message ?? err).slice(0, 24)
        return [effects.toast(`拉取失败：${msg}`.slice(0, 38))]
      }
    },
  })
  ctx.dshGo.panel('aihot', {
    view: (scope, caps) => {
      const locale = caps?.locale
      return stack({
        title: L(locale, 'AI HOT 资讯', 'AI HOT'),
        children: [
          callout(L(locale, '实时请求 aihot.news（免 API Key）。外部信源内容仅供阅读参考，重要事实请回原文核对。', 'Live results from aihot.news.'), { tone: 'info' }),
          actions([
            { label: L(locale, '24小时', '24h'), action: 'fetchLatest' },
            { label: L(locale, 'AI日报', 'Daily'), action: 'fetchDaily' },
            { label: L(locale, '最热', 'Hot'), action: 'fetchHot' },
            { label: L(locale, '近7天', '7d'), action: 'fetchWeek' },
          ]),
          text(bind('kindLabel'), { tone: 'muted' }),
          text(bind('previewText')),
          actions([
            { label: L(locale, '复制全文', 'Copy'), action: 'copyReport' },
            { label: L(locale, '插入输入框', 'Insert'), action: 'insertReport' },
          ]),
        ],
      })
    },
    data: (scope, emit, caps) => {
      emit(aihotData(state, caps?.locale))
      return () => {}
    },
    actions: {
      fetchLatest: () => deferredAihot('latest'),
      fetchDaily: () => deferredAihot('daily'),
      fetchHot: () => deferredAihot('hot'),
      fetchWeek: () => deferredAihot('week'),
      copyReport: () => state.aihotCache
        ? { copy: state.aihotCache.full.slice(0, 7800), toast: '已复制全文' }
        : { toast: '请先拉取一次资讯' },
      insertReport: () => state.aihotCache
        ? { insert: `【AIHOT · ${state.aihotCache.label}】\n\n${state.aihotCache.full}`.slice(0, 1980), toast: '已填入输入框，确认后发送' }
        : { toast: '请先拉取一次资讯' },
    },
  })

  // Storage panel.
  ctx.dshGo.panel('storage', {
    view: (scope, caps) => {
      const locale = caps?.locale
      return stack({
        title: L(locale, '空间分析', 'Storage'),
        children: [
          callout(L(locale, '扫描全程只读、不删任何文件。完整扫描后点「交给 AI 分析」即可做三色分级并生成 HTML 报告。', 'Read-only scan — never deletes files.'), { tone: 'info' }),
          row([
            metric({ label: L(locale, '根分区已用', 'Used'), value: bind('usedValue') }),
            metric({ label: L(locale, '可用空间', 'Free'), value: bind('freeValue'), tone: 'good' }),
          ]),
          text(bind('summaryText')),
          actions([
            { label: L(locale, '只读扫描', 'Scan'), action: 'scanNow' },
            { label: L(locale, '交给 AI 分析', 'Analyze'), action: 'insertScanPrompt' },
          ]),
        ],
      })
    },
    data: (scope, emit, caps) => {
      emit(storageData(state, caps?.locale))
      return () => {}
    },
    actions: {
      scanNow: () => ({
        pending: { label: '正在只读扫描', timeoutMs: 58_000 },
        result: async (signal) => {
          try {
            const entry = state.skills.find((s) => s.name === 'storage-analyzer')
            const { skillDir } = skillPathsForEntry(state.pluginRoot, entry ?? { name: 'storage-analyzer', relDir: 'skills/storage-analyzer' })
            const { summary, jsonPath } = await runStorageScan({
              skillDir,
              cacheDir: state.cacheDir,
              signal,
              execImpl: state.adapters.execFile ?? state.adapters.execImpl,
              timeoutMs: 48_000,
            })
            state.scanCache = { summary, jsonPath, ranAt: Date.now() }
            const next = storageData(state, 'zh')
            return [
              effects.patch({ summaryText: next.summaryText }, 'storage'),
              effects.toast(`扫描完成：找到 ${summary.itemCount} 项`),
            ]
          } catch (err) {
            return [effects.toast(`扫描未完成：${String(err?.message ?? err).slice(0, 20)}`.slice(0, 38))]
          }
        },
      }),
      insertScanPrompt: () => {
        if (!state.scanCache) return { toast: '请先运行一次只读扫描' }
        return { insert: scanPromptForResult(state.scanCache.summary, state.scanCache.jsonPath), toast: '已放入分析指令' }
      },
    },
  })

  // Local subagents panel (replaces external agent-cast panel).
  ctx.dshGo.panel('subagents', {
    view: (scope, caps) => {
      const locale = caps?.locale
      return stack({
        title: L(locale, '本机子代理', 'Local Subagents'),
        children: [
          callout(
            L(locale, '只用 DSH 内置 subagent 子代理：在当前引擎本机运行、走你已配好的模型路由，不调用外部 Claude/Codex/Gemini CLI，也不需要重设。', 'Uses DSH built-in local subagents only; no external AI CLIs.'),
            { tone: 'good' },
          ),
          text(L(locale, '点下方场景填入触发提示词，或直接用自然语言告诉我怎么拆任务：', 'Tap a workflow below to insert its prompt:')),
          list(LOCAL_FLOWS.map((s) => ({
            title: s.label,
            subtitle: s.subtitle,
            action: action('localFlow', { flow: s.id }),
          }))),
        ],
      })
    },
    data: (scope, emit, caps) => {
      emit({
        agentsSummary: L(caps?.locale, `当前内置 ${state.skills.length} 个精选技能，可与本机子代理自由组合。`, `${state.skills.length} curated skills bundled.`),
      })
      return () => {}
    },
    actions: {
      localFlow: (scope, event) => {
        const flow = String(event?.value?.flow ?? 'parallel')
        return { insert: localFlowPrompt(flow).slice(0, 2000) }
      },
    },
  })
}
