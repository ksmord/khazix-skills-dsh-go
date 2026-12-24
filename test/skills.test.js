import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFrontmatter, createSkillProvider, PROVIDER_NAME, SKILL_RANK } from '../lib/skills.js'
import { SKILLS, UPSTREAM } from '../lib/generated/skills-index.js'
import { SKILL_CATALOG } from '../lib/prompts.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const skillsRoot = join(ROOT, 'skills')
const ulock = JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8'))
const curated = JSON.parse(readFileSync(join(ROOT, 'curated.json'), 'utf8'))

test('curated active set is 25 skills (6 Khazix + 5 Ponytail + 14 pstack), no excluded conflicts', () => {
  assert.equal(SKILLS.length, 25)
  const bySource = SKILLS.reduce((acc, s) => { acc[s.sourceId] = (acc[s.sourceId] || 0) + 1; return acc }, {})
  assert.deepEqual(bySource, { 'khazix-skills': 6, ponytail: 5, pstack: 14 })
  assert.ok(!SKILLS.some((s) => s.name === 'agent-cast'), 'external CLI agent-cast removed')
  const excludedAll = new Set(Object.values(curated.exclude).flat())
  for (const s of SKILLS) {
    assert.ok(!excludedAll.has(s.name), `${s.name} not in exclude list`)
    assert.ok(SKILL_CATALOG[s.name], `${s.name} has catalog entry for hub panel`)
  }
  assert.equal(UPSTREAM.version, '1.5.1')
  assert.equal(ulock.skillNames.length, 7, 'full upstream mirror still tracked in lock')
  assert.ok(existsSync(join(skillsRoot, 'agent-cast', 'SKILL.md')), 'agent-cast kept in byte-exact upstream mirror dir, only unregistered')
})

test('frontmatter parser handles plain, folded >, and literal | scalars', () => {
  for (const entry of SKILLS) {
    const raw = readFileSync(join(ROOT, entry.relDir, 'SKILL.md'), 'utf8')
    const { meta, body } = parseFrontmatter(raw)
    assert.equal(meta.name, entry.name)
    assert.ok(meta.description.length > 0 && meta.description.length <= 1024, `${entry.name} upstream description <= 1024`)
    assert.ok(entry.description.length > 0 && entry.description.length <= 1024, `${entry.name} catalog description valid`)
    assert.ok(body.trim().length > 100, `${entry.name} has body`)
  }
})

test('every active skill resolves relative resources and has no dangling local links', () => {
  for (const entry of SKILLS) {
    const dir = join(ROOT, entry.relDir)
    const raw = readFileSync(join(dir, 'SKILL.md'), 'utf8')
    for (const m of raw.matchAll(/\]\(([^)#]+)/g)) {
      const link = m[1].trim()
      if (/^[a-z]+:/i.test(link) || link.startsWith('#')) continue
      assert.ok(existsSync(join(dir, link)), `${entry.name}: link ${link} resolves`)
    }
    // typescript-best-practices bundled principle reference files exist.
    if (entry.name === 'typescript-best-practices') {
      assert.ok(existsSync(join(dir, 'references/principles/type-system-discipline.md')))
      assert.ok(existsSync(join(dir, 'references/principles/boundary-discipline.md')))
    }
  }
})

test('skill provider list/get contract, multi-root resourceBase and toggles work', async () => {
  let disabled = new Set()
  const provider = createSkillProvider({ pluginRoot: ROOT, skills: SKILLS, isEnabled: (n) => !disabled.has(n) })
  const candidates = await provider.list()
  assert.equal(candidates.length, 25)
  for (const c of candidates) {
    assert.equal(c.provider, PROVIDER_NAME)
    assert.equal(c.source, 'bundled')
    assert.equal(c.rank, SKILL_RANK)
    assert.equal(c.invocation.userInvocable, true)
    assert.equal(typeof c.invocation.modelInvocable, 'boolean')
    assert.equal(c.resourceBase.kind, 'directory')
    assert.ok(existsSync(join(c.resourceBase.path, 'SKILL.md')))
    assert.doesNotMatch(c.description, /\n/)
    const def = await provider.get(c)
    assert.equal(def.name, c.name)
    assert.equal(def.description, c.description)
    assert.equal(def.path, join(c.resourceBase.path, 'SKILL.md'))
  }

  // 10 auto-trigger skills (short curated descriptions); 15 manual-only (0 model catalog tokens, /name only).
  assert.equal(candidates.filter((c) => c.invocation.modelInvocable).length, 10)
  assert.equal(candidates.filter((c) => !c.invocation.modelInvocable).length, 15)
  const autoDescChars = SKILLS.filter((s) => s.modelInvocable).reduce((a, s) => a + s.description.length, 0)
  assert.ok(autoDescChars < 1800, `auto catalog descriptions stay compact (got ${autoDescChars})`)
  const tdd = await provider.get({ name: 'tdd' })
  assert.ok(tdd.invocation.modelInvocable)
  const pt = await provider.get({ name: 'ponytail' })
  assert.equal(pt.invocation.modelInvocable, false, 'ponytail manual-only so it never hijacks every coding task')
  assert.equal(pt.invocation.userInvocable, true, 'still invocable via /ponytail')

  // arena and how adapted to local DSH subagents with no external CLI runner slugs.
  const arena = await provider.get({ name: 'arena' })
  assert.ok(arena.content.includes('本机 DSH 子代理'))
  assert.ok(!arena.content.includes('~/.cursor'))
  const how = await provider.get({ name: 'how' })
  assert.ok(how.content.includes('DSH 内置 `subagent` 工具'))

  // aihot mirror instructions stay verbatim upstream body.
  const aihotRaw = readFileSync(join(skillsRoot, 'aihot', 'SKILL.md'), 'utf8')
  const { body: aihotBody } = parseFrontmatter(aihotRaw)
  const aihot = await provider.get({ name: 'aihot' })
  assert.equal(aihot.content, aihotBody.trimEnd() + '\n')

  disabled = new Set(['aihot', 'tdd'])
  assert.equal((await provider.list()).length, 23)
  assert.equal(await provider.get({ name: 'aihot' }), undefined)
  disabled = new Set()
  assert.equal((await provider.list()).length, 25)
  assert.equal(await provider.get({ name: 'agent-cast' }), undefined, 'excluded agent-cast never served')
  assert.equal(await provider.get({ name: '../evil' }), undefined)
})

test('aihot mirror files match official manifest.sha256 and ponytail executables intact', () => {
  const dir = join(skillsRoot, 'aihot')
  const crypto = globalThis.process.getBuiltinModule('node:crypto')
  for (const line of readFileSync(join(dir, 'manifest.sha256'), 'utf8').trim().split('\n')) {
    const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line.trim())
    if (!m) continue
    assert.equal(crypto.createHash('sha256').update(readFileSync(join(dir, m[2]))).digest('hex'), m[1])
  }
  assert.ok(existsSync(join(ROOT, 'extra-skills', 'show-me-your-work', 'scripts', 'log.sh')))
})

test('real DSH SkillRegistry integration (local host with /opt/dsh installed)', { skip: !existsSync('/opt/dsh/node_modules/@deepseek-ai/dsh-skill/lib/index.js') }, async () => {
  const { Context } = await import('/opt/dsh/node_modules/@deepseek-ai/cordis/lib/index.js')
  const mod = await import('/opt/dsh/node_modules/@deepseek-ai/dsh-skill/lib/index.js')
  const SkillRegistry = mod.default
  const { apply } = await import('../lib/index.js')

  const ctx = new Context()
  ctx.plugin(SkillRegistry)
  await new Promise((r) => setTimeout(r, 120))
  try {
    apply(ctx)
    const snap = await ctx.skills.snapshot()
    assert.equal(snap.complete, true)
    const ours = snap.skills.filter((s) => s.provider === PROVIDER_NAME)
    assert.equal(ours.length, 25, 'all 25 curated skills registered with real DSH registry')
    assert.equal(ours.filter((s) => s.invocation.modelInvocable).length, 10, 'only 10 exposed to model catalog; 15 manual-only')
    assert.ok(!ours.some((s) => s.name === 'agent-cast'))
    for (const s of SKILLS) {
      const def = await ctx.skills.get(s.name)
      assert.ok(def && def.content.length > 100, `registry loads ${s.name}`)
      assert.ok(def.resourceBase.path.includes(s.relDir))
      const rendered = mod.renderSkillContent(def)
      assert.ok(rendered.includes('<skill_content'), 'canonical skill wrapper')
      assert.ok(rendered.includes(def.resourceBase.path), 'includes base directory hint')
    }
  } finally {
    await ctx.fiber.dispose()
  }
})
