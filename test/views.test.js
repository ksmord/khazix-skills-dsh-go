import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createTestHost } from '../vendor/plugin-kit/lib/testing.js'
import { apply } from '../lib/index.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

function makeFakeSkillsService() {
  const providers = new Map()
  const invalidations = []
  return {
    providers,
    invalidations,
    registerProvider(create) {
      const p = create({ invalidate: () => invalidations.push(Date.now()) })
      providers.set(p.name, p)
      return () => providers.delete(p.name)
    },
    get provider() {
      return providers.get('khazix-skills')
    },
  }
}

function makeHost(t, adapters = {}, caps = {}) {
  const dshHome = mkdtempSync(join(tmpdir(), 'khazix-dsh-home-'))
  const prevDshHome = process.env.DSH_HOME
  process.env.DSH_HOME = dshHome
  t.after(() => {
    if (prevDshHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevDshHome
    rmSync(dshHome, { recursive: true, force: true })
  })

  const fakeSkills = makeFakeSkillsService()
  const host = createTestHost({ dir: ROOT, caps, services: { skills: fakeSkills } })
  apply(host.ctx, adapters)
  t.after(() => host.dispose())
  return { host, fakeSkills }
}

test('manifest registers cleanly, 4 curated panels declared, provider active', (t) => {
  const { host, fakeSkills } = makeHost(t)
  assert.equal(fakeSkills.providers.size, 1)
  const contrib = host.contributions()
  assert.deepEqual(contrib.issues, [])
  const panels = contrib.contributes.panels.map((p) => p.id).sort()
  assert.deepEqual(panels, ['aihot', 'hub', 'storage', 'subagents'])
})

test('all 4 panels render in zh/en and hub has 25 curated rows without cast', async (t) => {
  const { host, fakeSkills } = makeHost(t, {
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => '# AIHOT 精选\n\n1. [示例模型发布](https://aihot.news/items/x)' }),
    execFile: async () => ({
      stdout: JSON.stringify({ platform: 'linux', groups: { caches: [{ name: 'pip', path: '/root/.cache/pip', size_h: '1.2G', size_kb: 1200000 }] } }),
    }),
  })

  for (const panelId of ['hub', 'aihot', 'storage', 'subagents']) {
    const zh = await host.view(panelId, {}, { locale: 'zh-CN' })
    assert.equal(zh.view.type, 'stack')
    assert.ok(zh.stats.nodes <= 120 && zh.stats.bytes <= 32768)
    const en = await host.view(panelId, {}, { locale: 'en-US' })
    assert.equal(en.view.type, 'stack')
  }

  const feed = host.subscribe('hub')
  await feed.settled
  assert.equal(feed.data.items.length, 25)
  assert.ok(!feed.data.items.some((i) => /cast/i.test(i.title + JSON.stringify(i.action))))
  assert.deepEqual(feed.errors, [])

  // Hub row insert works for newly added skills.
  const tddRes = await host.invoke('hub', { action: 'useSkill', value: { name: 'tdd' } })
  assert.ok(tddRes.effects.some((e) => e.type === 'insert' && e.text.includes('tdd 技能')))
  // manual-only skill row inserts its /slash command instead of model tool prompt
  const ptRes = await host.invoke('hub', { action: 'useSkill', value: { name: 'ponytail' } })
  assert.ok(ptRes.effects.some((e) => e.type === 'insert' && e.text.trim().startsWith('/ponytail')))

  // Toggle skill off -> provider immediately reflects.
  await host.invoke('hub', { action: 'toggleSkill', value: { name: 'ponytail' } })
  assert.equal((await fakeSkills.provider.list()).length, 24)
  assert.equal(await fakeSkills.provider.get({ name: 'ponytail' }), undefined)
  const saved = await host.ctx.get('dshGo').storage.get('disabledSkills')
  assert.deepEqual(saved, ['ponytail'])
  await host.invoke('hub', { action: 'toggleSkill', value: { name: 'ponytail' } })
  assert.equal((await fakeSkills.provider.list()).length, 25)

  // Message action uses local subagents, never external CLI agent-cast.
  const review = await host.invoke('subagent-review', { context: { message: '待审方案ABC' } })
  const reviewText = review.effects.find((e) => e.type === 'insert').text
  assert.ok(reviewText.includes('待审方案ABC') && reviewText.includes('subagent'))
  assert.ok(!reviewText.includes('cast.py'))

  // Subagents panel flows all insert local subagent prompts.
  for (const flow of ['review', 'arena', 'how', 'why', 'parallel']) {
    const r = await host.invoke('subagents', { action: 'localFlow', value: { flow } })
    const txt = r.effects.find((e) => e.type === 'insert').text
    assert.ok(txt.length > 20 && txt.length <= 2000)
    assert.ok(!txt.includes('cast.py'))
  }

  const goal = await host.invoke('leader-goal', { context: { draft: '做个记账 App' } })
  assert.ok(goal.effects.some((e) => e.type === 'insert' && e.text.includes('做个记账 App')))
  const openStorage = await host.invoke('session-storage')
  assert.ok(openStorage.effects.some((e) => e.type === 'open' && e.page === 'panel:storage'))
  assert.deepEqual(host.violations, [])
})

test('AIHOT deferred fetch updates panel via patch and supports copy/insert', async (t) => {
  const md = '# AIHOT 日报\n\n' + Array.from({ length: 15 }, (_, i) => `${i + 1}. [标题${i}](https://example.com/${i})`).join('\n')
  const { host } = makeHost(t, {
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => md }),
  })
  const res = await host.invoke('aihot', { action: 'fetchDaily' })
  const settled = await res.settled
  assert.equal(settled.t, 'done')
  assert.deepEqual(settled.issues ?? [], [])
  const patch = settled.effects.find((e) => e.type === 'patch')
  assert.ok(patch && patch.data.previewText.includes('AIHOT 日报'))
  const ins = await host.invoke('aihot', { action: 'insertReport' })
  assert.ok(ins.effects[0].text.length <= 2000)
})

test('Storage scan deferred runs bundled storage-analyzer scan.py and patches summary', async (t) => {
  let calledArgs = null
  const { host } = makeHost(t, {
    execFile: async (cmd, args) => {
      calledArgs = { cmd, args }
      return { stdout: JSON.stringify({ platform: 'linux', groups: { caches: [{ name: 'pip', path: '/root/.cache/pip', size_h: '2.5G', size_kb: 2500000 }] } }) }
    },
  })
  const r = await host.invoke('storage', { action: 'scanNow' })
  const settled = await r.settled
  assert.equal(settled.t, 'done')
  assert.deepEqual(settled.issues ?? [], [])
  assert.equal(calledArgs.cmd, 'python3')
  assert.ok(calledArgs.args[0].endsWith('/skills/storage-analyzer/scripts/scan.py'))
  assert.ok(settled.effects.some((e) => e.type === 'patch' && e.data.summaryText.includes('2.5G')))
})

test('English locale strip and composer renders respect caps.locale', (t) => {
  const { host } = makeHost(t, {}, { locale: 'en-US' })
  const feed = host.subscribe('khazix-strip')
  assert.match(feed.data.text, /Curated skills/)
  assert.deepEqual(feed.errors, [])
})
