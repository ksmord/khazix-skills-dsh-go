import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, sha256Hex, writeIfChanged } from './lib/util.mjs'
import { parseFrontmatter } from '../lib/skills.js'

const KHAZIX_ORDER = [
  'leader', 'storage-analyzer', 'aihot', 'neat-freak', 'hv-analysis', 'khazix-writer',
]
const EXTRA_ORDER = [
  'ponytail', 'ponytail-review', 'ponytail-audit', 'ponytail-debt', 'ponytail-task-to-pr',
  'tdd', 'typescript-best-practices', 'how', 'why', 'blast-radius', 'arena',
  'reframe', 'correct', 'technical-writing', 'unslop', 'benchmark-checklist',
  'create-verification-skill', 'maintain-verification-skill', 'show-me-your-work',
]

export function orderFor(sourceId, name) {
  const order = sourceId === 'khazix-skills' ? KHAZIX_ORDER : EXTRA_ORDER
  const i = order.indexOf(name)
  return i < 0 ? 1000 : i
}

export function computeSkillsIndex() {
  const curated = JSON.parse(readFileSync(join(ROOT, 'curated.json'), 'utf8'))
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const ulock = JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8'))
  const extraLockPath = join(ROOT, 'upstream', 'extra-sources.lock.json')
  const extraLock = existsSync(extraLockPath)
    ? JSON.parse(readFileSync(extraLockPath, 'utf8'))
    : { sources: {} }

  const skills = []

  // 1. Khazix upstream mirror in skills/ (filtered by curated exclude list).
  const skillsRoot = join(ROOT, 'skills')
  const khazixExcluded = new Set(curated.exclude?.['khazix-skills'] ?? [])
  const khazixNames = readdirSync(skillsRoot)
    .filter((name) => existsSync(join(skillsRoot, name, 'SKILL.md')) && !khazixExcluded.has(name))
  for (const name of khazixNames) skills.push({ name, sourceId: 'khazix-skills', relDir: `skills/${name}` })

  // 2. Vendored curated extra skills in extra-skills/ from ponytail and pstack.
  const extraDirRoot = join(ROOT, 'extra-skills')
  const seenNames = new Set(skills.map((s) => s.name))
  for (const [sourceId, sInfo] of Object.entries(extraLock.sources ?? {})) {
    const excluded = new Set(curated.exclude?.[sourceId] ?? [])
    for (const name of Object.keys(sInfo.skills ?? {})) {
      if (excluded.has(name)) continue
      const relDir = `extra-skills/${name}`
      const skillFile = join(ROOT, relDir, 'SKILL.md')
      if (!existsSync(skillFile)) throw new Error(`Locked extra skill missing on disk: ${relDir}`)
      if (seenNames.has(name)) throw new Error(`Duplicate skill name across sources: ${name}`)
      seenNames.add(name)
      skills.push({ name, sourceId, relDir })
    }
  }

  // Also catch stray extra-skills dirs not listed in lock (for tamper detection).
  if (existsSync(extraDirRoot)) {
    for (const name of readdirSync(extraDirRoot)) {
      if (!existsSync(join(extraDirRoot, name, 'SKILL.md'))) continue
      if (!skills.some((s) => s.sourceId !== 'khazix-skills' && s.name === name)) {
        throw new Error(`Unexpected skill in extra-skills/ missing from extra-sources.lock.json: ${name}`)
      }
    }
  }

  skills.sort((a, b) => {
    const oa = orderFor(a.sourceId, a.name)
    const ob = orderFor(b.sourceId, b.name)
    return oa - ob || a.name.localeCompare(b.name)
  })

  const finalSkills = skills.map((s) => {
    const raw = readFileSync(join(ROOT, s.relDir, 'SKILL.md'), 'utf8')
    const { meta } = parseFrontmatter(raw)
    if (meta.name !== s.name) throw new Error(`Skill name mismatch in ${s.relDir}: ${meta.name}`)
    const rawDesc = String(meta.description ?? '').replace(/\s+/g, ' ').trim()
    const description = (curated.descriptionOverrides?.[s.name] ?? rawDesc).replace(/\s+/g, ' ').trim()
    if (!description || description.length > 1024) throw new Error(`Invalid description length for ${s.name}: ${description.length}`)
    const invocationDefault = curated.invocationDefault ?? { modelInvocable: true, userInvocable: true }
    const invocationOverride = curated.invocationOverrides?.[s.name] ?? {}
    return {
      name: s.name,
      description,
      relDir: s.relDir,
      sourceId: s.sourceId,
      modelInvocable: invocationOverride.modelInvocable ?? invocationDefault.modelInvocable,
      userInvocable: invocationOverride.userInvocable ?? invocationDefault.userInvocable,
      skillSha256: s.sourceId === 'khazix-skills'
        ? (ulock.skills?.[s.name]?.sha256 ?? '')
        : (extraLock.sources?.[s.sourceId]?.skills?.[s.name]?.localSha256 ?? ''),
    }
  })

  const pony = extraLock.sources?.ponytail
  const pstack = extraLock.sources?.pstack
  const upstream = {
    version: pkg.version,
    commit: ulock.commit ?? '',
    releaseTag: ulock.releaseTag ?? '',
    khazixVersion: ulock.version ?? '0.0.0',
    ponytailVersion: pony?.version ?? '',
    pstackVersion: pstack?.version ?? '',
    sources: {
      khazix: { version: ulock.version ?? '', commit: (ulock.commit ?? '').slice(0, 10) },
      ponytail: pony ? { version: pony.version ?? '', commit: (pony.commit ?? '').slice(0, 10) } : null,
      pstack: pstack ? { version: pstack.version ?? '', commit: (pstack.commit ?? '').slice(0, 10) } : null,
    },
  }

  const body = [
    '// GENERATED by scripts/build-index.mjs from curated.json, skills/ and extra-skills/. DO NOT EDIT BY HAND.',
    `export const UPSTREAM = Object.freeze(${JSON.stringify(upstream, null, 2)})`,
    `export const SKILLS = Object.freeze(${JSON.stringify(finalSkills, null, 2)}.map((x) => Object.freeze(x)))`,
    `export const SKILLS_DIGEST = ${JSON.stringify(sha256Hex(JSON.stringify(finalSkills)))}`,
    '',
  ].join('\n')
  return { upstream, skills: finalSkills, content: body }
}

export function buildIndex() {
  const { content, skills } = computeSkillsIndex()
  const changed = writeIfChanged(join(ROOT, 'lib', 'generated', 'skills-index.js'), content)
  return { changed, count: skills.length }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = buildIndex()
  console.log(`skills-index: ${r.count} active skills, ${r.changed ? 'updated' : 'unchanged'}`)
}
