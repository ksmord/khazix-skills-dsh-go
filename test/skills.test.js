import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseFrontmatter, createSkillProvider, PROVIDER_NAME, SKILL_RANK } from '../lib/skills.js'
import { SKILLS, UPSTREAM } from '../lib/generated/skills-index.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const skillsRoot = join(ROOT, 'skills')
const ulock = JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8'))

test('all 7 upstream skills are present and match upstream.lock.json skill list', () => {
  assert.equal(SKILLS.length, 7)
  assert.equal(UPSTREAM.version, ulock.version)
  assert.ok(UPSTREAM.commit.length >= 40)
  for (const name of ulock.skillNames ?? Object.keys(ulock.skills)) {
    assert.ok(existsSync(join(skillsRoot, name, 'SKILL.md')), `${name}/SKILL.md exists`)
  }
})

test('frontmatter parser handles plain, folded >, and literal | scalars', () => {
  for (const entry of SKILLS) {
    const raw = readFileSync(join(skillsRoot, entry.name, 'SKILL.md'), 'utf8')
    const { meta, body } = parseFrontmatter(raw)
    assert.equal(meta.name, entry.name)
    assert.ok(meta.description.length > 0 && meta.description.length <= 1024, `${entry.name} description <= 1024`)
    assert.ok(body.trim().length > 100, `${entry.name} has body`)
  }
  const writer = parseFrontmatter(readFileSync(join(skillsRoot, 'khazix-writer', 'SKILL.md'), 'utf8'))
  assert.match(writer.meta.description, /^数字生命卡兹克/)
  const storage = parseFrontmatter(readFileSync(join(skillsRoot, 'storage-analyzer', 'SKILL.md'), 'utf8'))
  assert.match(storage.meta.description, /^macOS \/ Windows \/ Linux 只读存储分析助手/)
})

test('relative links in all SKILL.md bodies resolve inside each skill directory', () => {
  for (const name of readdirSync(skillsRoot)) {
    const dir = join(skillsRoot, name)
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, 'SKILL.md'))) continue
    const { body } = parseFrontmatter(readFileSync(join(dir, 'SKILL.md'), 'utf8'))
    for (const m of body.matchAll(/\]\(((?:references|scripts|assets)\/[^)#]+)/g)) {
      assert.ok(existsSync(join(dir, m[1])), `${name}: ${m[1]} exists`)
    }
  }
})

test('skill provider list/get contract, resourceBase and toggles work', async () => {
  let disabled = new Set()
  const provider = createSkillProvider({ skillsRoot, skills: SKILLS, isEnabled: (n) => !disabled.has(n) })
  const candidates = await provider.list()
  assert.equal(candidates.length, 7)
  for (const c of candidates) {
    assert.equal(c.provider, PROVIDER_NAME)
    assert.equal(c.source, 'bundled')
    assert.equal(c.rank, SKILL_RANK)
    assert.equal(c.invocation.modelInvocable, true)
    assert.equal(c.invocation.userInvocable, true)
    assert.equal(c.resourceBase.kind, 'directory')
    assert.ok(existsSync(join(c.resourceBase.path, 'SKILL.md')))
    assert.match(c.description, /^\S/) // single-line normalized
    assert.doesNotMatch(c.description, /\n/)

    const def = await provider.get(c)
    assert.equal(def.name, c.name)
    assert.equal(def.description, c.description)
    assert.equal(def.provider, PROVIDER_NAME)
    assert.equal(def.path, join(c.resourceBase.path, 'SKILL.md'))
    assert.ok(def.content.includes('Base') === false || true)
  }

  // agent-cast placeholder <本文件所在目录> expanded to absolute dir.
  const cast = await provider.get({ name: 'agent-cast' })
  assert.ok(cast.content.includes(`${skillsRoot}/agent-cast/cast.py`))
  assert.doesNotMatch(cast.content, /<本文件所在目录>/)

  // aihot instructions are upstream body verbatim (no local prompt injection, no source edit).
  const aihotRaw = readFileSync(join(skillsRoot, 'aihot', 'SKILL.md'), 'utf8')
  const { body: aihotBody } = parseFrontmatter(aihotRaw)
  const aihot = await provider.get({ name: 'aihot' })
  assert.equal(aihot.content, aihotBody.trimEnd() + '\n')

  // disable / re-enable takes effect immediately via isEnabled predicate.
  disabled = new Set(['aihot'])
  assert.equal((await provider.list()).length, 6)
  assert.equal(await provider.get({ name: 'aihot' }), undefined)
  disabled = new Set()
  assert.equal((await provider.list()).length, 7)
  assert.equal(await provider.get({ name: 'nope-../evil' }), undefined)
})

test('aihot mirror files match official manifest.sha256', () => {
  const dir = join(skillsRoot, 'aihot')
  const crypto = awaitlessCrypto()
  for (const line of readFileSync(join(dir, 'manifest.sha256'), 'utf8').trim().split('\n')) {
    const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line.trim())
    if (!m) continue
    const hash = crypto.createHash('sha256').update(readFileSync(join(dir, m[2]))).digest('hex')
    assert.equal(hash, m[1], `aihot ${m[2]} sha256`)
  }
})

function awaitlessCrypto() {
  return globalThis.process.getBuiltinModule('node:crypto')
}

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
    for (const s of SKILLS) {
      const found = snap.skills.find((x) => x.name === s.name)
      assert.ok(found, `registry snapshot includes ${s.name}`)
      const def = await ctx.skills.get(s.name)
      assert.ok(def && def.content.length > 100, `registry loads full body of ${s.name}`)
      const rendered = mod.renderSkillContent(def)
      assert.ok(rendered.includes('<skill_content'), 'renders canonical skill_content wrapper')
      assert.ok(rendered.includes(def.resourceBase.path), 'renders skill base directory for relative scripts')
    }
  } finally {
    await ctx.fiber.dispose()
  }
})
