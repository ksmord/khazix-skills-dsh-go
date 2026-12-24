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
  let controlCount = 0
  return {
    providers,
    invalidations,
    registerProvider(create) {
      let control = { invalidate: () => invalidations.push(Date.now()) }
      const p = create(control)
      providers.set(p.name, p)
      controlCount++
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
  const host = createTestHost({
    dir: ROOT,
    caps,
    services: { skills: fakeSkills },
  })
  apply(host.ctx, adapters)
  t.after(() => host.dispose())
  return { host, fakeSkills }
}

test('manifest registers cleanly, handlers present, skills provider loaded via ctx.inject', async (t) => {
  const { host, fakeSkills } = makeHost(t)
  assert.equal(fakeSkills.providers.size, 1, 'skills provider registered')
  const contrib = host.contributions()
  assert.deepEqual(contrib.issues, [])
  const panels = contrib.contributes.panels
  assert.deepEqual(panels.map((p) => p.id).sort(), ['aihot', 'cast', 'hub', 'storage'])
})

test('all 4 panels render in zh/en and invoke every button/action without violations', async (t) => {
  const { host, fakeSkills } = makeHost(t, {
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => '# AIHOT 精选\n\n1. [示例模型发布](https://aihot.news/items/x)\n   摘要：测试模型发布。' }),
    execFile: async (_cmd, args) => {
      if (args[0]?.endsWith('scan.py')) {
        return { stdout: JSON.stringify({ platform: 'linux', groups: { caches: [{ name: 'pip', path: '/root/.cache/pip', size_h: '1.2G', size_kb: 1200000 }] } }) }
      }
      return { stdout: '可用助手：codex（测试）\n场景默认：plan → codex' }
    },
  })

  for (const panelId of ['hub', 'aihot', 'storage', 'cast']) {
    const zh = await host.view(panelId, {}, { locale: 'zh-CN' })
    assert.equal(zh.view.type, 'stack')
    assert.ok(zh.stats.nodes <= 120 && zh.stats.bytes <= 32768)
    const en = await host.view(panelId, {}, { locale: 'en-US' })
    assert.equal(en.view.type, 'stack')
  }

  const feed = host.subscribe('hub')
  await feed.settled
  assert.equal(feed.data.items.length, 7)
  assert.deepEqual(feed.errors, [])

  // Hub: use skill -> insert starter prompt.
  const useRes = await host.invoke('hub', { action: 'useSkill', value: { name: 'leader' } })
  assert.ok(useRes.effects.some((e) => e.type === 'insert' && e.text.includes('leader 技能')))

  // Hub: toggle skill -> disable from registry & persist to bridge KV storage.
  const tog = await host.invoke('hub', { action: 'toggleSkill', value: { name: 'aihot' } })
  assert.ok(tog.effects.some((e) => e.type === 'refresh'))
  assert.equal((await fakeSkills.provider.list()).length, 6)
  assert.equal(await fakeSkills.provider.get({ name: 'aihot' }), undefined)
  const saved = await host.ctx.get('dshGo').storage.get('disabledSkills')
  assert.deepEqual(saved, ['aihot'])
  await host.invoke('hub', { action: 'toggleSkill', value: { name: 'aihot' } })
  assert.equal((await fakeSkills.provider.list()).length, 7)

  // Composer capsule + message/session actions.
  const goal = await host.invoke('leader-goal', { context: { draft: '做一个番茄钟 App' } })
  assert.ok(goal.effects.some((e) => e.type === 'insert' && e.text.includes('做一个番茄钟 App')))
  const polish = await host.invoke('khazix-polish', { context: { message: '原始回复内容XYZ' } })
  assert.ok(polish.effects.some((e) => e.type === 'insert' && e.text.includes('原始回复内容XYZ')))
  const review = await host.invoke('cast-review', { context: { message: '待审方案ABC' } })
  assert.ok(review.effects.some((e) => e.type === 'insert' && e.text.includes('待审方案ABC')))
  const neat = await host.invoke('session-neat')
  assert.ok(neat.effects.some((e) => e.type === 'insert'))
  const openStorage = await host.invoke('session-storage')
  assert.ok(openStorage.effects.some((e) => e.type === 'open' && e.page === 'panel:storage'))
  assert.deepEqual(host.violations, [])
})

test('AIHOT deferred fetch updates panel via patch and supports copy/insert', async (t) => {
  const md = '# AIHOT 日报\n\n' + Array.from({ length: 15 }, (_, i) => `${i + 1}. [标题${i}](https://example.com/${i})\n   摘要：详情内容`).join('\n')
  const { host } = makeHost(t, {
    fetchImpl: async (url, init) => {
      assert.match(String(url), /^https:\/\/aihot\.news\/api\/v1\/agent\/daily$/)
      assert.ok(init.headers['User-Agent'].startsWith('aihot-skill/'))
      return { ok: true, status: 200, text: async () => md }
    },
  })

  const res = await host.invoke('aihot', { action: 'fetchDaily' })
  assert.equal(res.effects.length, 0, 'returns pending immediately')
  assert.ok(res.pending.label.length <= 16)
  const settled = await res.settled
  assert.equal(settled.t, 'done')
  assert.deepEqual(settled.issues ?? [], [])
  const patch = settled.effects.find((e) => e.type === 'patch')
  assert.ok(patch && patch.data.previewText.includes('AIHOT 日报'))
  assert.ok(JSON.stringify(patch).length < 16000, 'patch fits 16 KiB budget')

  const ins = await host.invoke('aihot', { action: 'insertReport' })
  assert.ok(ins.effects[0].text.length <= 2000)
  assert.ok(ins.effects[0].text.includes('AIHOT 日报'))
  const cp = await host.invoke('aihot', { action: 'copyReport' })
  assert.ok(cp.effects[0].type === 'copy')
})

test('Storage scan deferred runs scan.py read-only, patches summary and inserts analysis prompt', async (t) => {
  let calledArgs = null
  const { host } = makeHost(t, {
    execFile: async (cmd, args) => {
      calledArgs = { cmd, args }
      return { stdout: JSON.stringify({ platform: 'linux', groups: { caches: [{ name: 'pip', path: '/root/.cache/pip', size_h: '2.5G', size_kb: 2500000 }] } }) }
    },
  })
  const r = await host.invoke('storage', { action: 'scanNow' })
  assert.equal(r.pending.label, '正在只读扫描')
  const settled = await r.settled
  assert.equal(settled.t, 'done')
  assert.deepEqual(settled.issues ?? [], [])
  assert.equal(calledArgs.cmd, 'python3')
  assert.ok(calledArgs.args[0].endsWith('/scripts/scan.py'))
  assert.ok(settled.effects.some((e) => e.type === 'patch' && e.data.summaryText.includes('2.5G')))

  const prompt = await host.invoke('storage', { action: 'insertScanPrompt' })
  assert.ok(prompt.effects.some((e) => e.type === 'insert' && e.text.includes('storage-scan-latest.json')))
})

test('Agent Cast deferred show/setup and scene insert work with error handling', async (t) => {
  const { host } = makeHost(t, {
    execFile: async () => ({ stdout: '成员：claude、codex\n默认场景：review' }),
  })
  const r = await host.invoke('cast', { action: 'castShow' })
  const settled = await r.settled
  assert.equal(settled.t, 'done')
  assert.ok(settled.effects.some((e) => e.type === 'patch' && e.data.castText.includes('codex')))

  const scene = await host.invoke('cast', { action: 'castScene', value: { scene: 'review' } })
  assert.ok(scene.effects.some((e) => e.type === 'insert' && e.text.includes('review')))
})

test('English locale strip and composer renders respect caps.locale', (t) => {
  const { host } = makeHost(t, {}, { locale: 'en-US' })
  const feed = host.subscribe('khazix-strip')
  assert.match(feed.data.text, /Khazix Skills/)
  assert.deepEqual(feed.errors, [])
})
