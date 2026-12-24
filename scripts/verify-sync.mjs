import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ROOT, sha256Hex, computeGitTreeSha } from './lib/util.mjs'
import { parseFrontmatter } from '../lib/skills.js'
import { computeSkillsIndex } from './build-index.mjs'
import { checkLocalExtraAgainstLock } from './sync-extra.mjs'
import { SKILLS } from '../lib/generated/skills-index.js'

const problems = []
const note = (m) => problems.push(m)

const ulock = JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8'))
const vlock = JSON.parse(readFileSync(join(ROOT, 'vendor', 'plugin-kit.lock.json'), 'utf8'))
const curated = JSON.parse(readFileSync(join(ROOT, 'curated.json'), 'utf8'))
const skillsRoot = join(ROOT, 'skills')

// 1. Full Khazix upstream mirror stays byte-exact on disk (all upstream dirs, even curated-excluded ones).
const localDirs = readdirSync(skillsRoot).filter((d) => statSync(join(skillsRoot, d)).isDirectory())
const expectedDirs = Object.keys(ulock.skills).sort()
if (JSON.stringify([...localDirs].sort()) !== JSON.stringify(expectedDirs)) {
  note(`skills/ directories mismatch lock: local=${localDirs.join(',')} lock=${expectedDirs.join(',')}`)
}
for (const name of expectedDirs) {
  const dir = join(skillsRoot, name)
  if (!existsSync(dir)) continue
  const actualTree = computeGitTreeSha(dir)
  if (actualTree !== ulock.skills[name].gitTreeSha) {
    note(`Khazix mirror skill "${name}" git tree SHA differs from lock`)
  }
  const skillFile = join(dir, 'SKILL.md')
  if (!existsSync(skillFile)) { note(`${name}/SKILL.md missing`); continue }
  const { meta, body } = parseFrontmatter(readFileSync(skillFile, 'utf8'))
  if (meta.name !== name) note(`${name}: frontmatter name ${meta.name} != dir`)
  if (!meta.description || meta.description.length > 1024) note(`${name}: description out of range`)
  for (const m of body.matchAll(/\]\(((?:references|scripts|assets)\/[^)#]+)/g)) {
    if (!existsSync(join(dir, m[1]))) note(`${name}: broken relative link ${m[1]}`)
  }
}

// 2. AIHOT official mirror hash manifest.
const aihotDir = join(skillsRoot, 'aihot')
if (existsSync(join(aihotDir, 'manifest.sha256'))) {
  for (const line of readFileSync(join(aihotDir, 'manifest.sha256'), 'utf8').trim().split('\n')) {
    const m = /^([0-9a-f]{64})\s+(.+)$/.exec(line.trim())
    if (!m) continue
    const p = join(aihotDir, m[2])
    if (!existsSync(p)) note(`aihot manifest missing file ${m[2]}`)
    else if (sha256Hex(readFileSync(p)) !== m[1]) note(`aihot manifest sha256 mismatch ${m[2]}`)
  }
}

// 3. Extra curated skills integrity + curation rules.
const extraCheck = checkLocalExtraAgainstLock()
if (!extraCheck.ok) note(`extra-skills lock mismatch: ${extraCheck.problems.join('; ')}`)

const excludedAll = new Set(Object.values(curated.exclude ?? {}).flat())
const activeNames = new Set()
for (const s of SKILLS) {
  if (activeNames.has(s.name)) note(`duplicate active skill name: ${s.name}`)
  activeNames.add(s.name)
  if (excludedAll.has(s.name)) note(`excluded skill present in active index: ${s.name}`)
  const dir = join(ROOT, s.relDir)
  const skillFile = join(dir, 'SKILL.md')
  if (!existsSync(skillFile)) { note(`active skill missing SKILL.md: ${s.name}`); continue }
  const raw = readFileSync(skillFile, 'utf8')
  const { body } = parseFrontmatter(raw)
  // Every relative markdown link must resolve (never escape the plugin's skill root).
  for (const m of raw.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
    const link = m[1].trim()
    if (/^[a-z]+:/i.test(link) || link.startsWith('#')) continue
    const target = resolve(dir, link)
    const pluginRootResolved = resolve(ROOT)
    if (!target.startsWith(pluginRootResolved + '/')) {
      note(`${s.name}: link escapes plugin root: ${link}`)
    } else if (!existsSync(target)) {
      note(`${s.name}: broken markdown link: ${link}`)
    }
  }
  if (/\.cursor\/skills\/|~\/\.cursor/.test(body)) {
    note(`${s.name}: leftover Cursor-only path in adapted skill body`)
  }
}

// 4. vendor/plugin-kit git tree matches locked subtreeSha.
const vendorTree = computeGitTreeSha(join(ROOT, 'vendor', 'plugin-kit'))
if (vendorTree !== vlock.subtreeSha) {
  note(`vendor/plugin-kit git tree ${vendorTree} != locked subtreeSha ${vlock.subtreeSha}`)
}

// 5. Generated skills-index is up to date.
const currentGenerated = readFileSync(join(ROOT, 'lib', 'generated', 'skills-index.js'), 'utf8')
if (computeSkillsIndex().content !== currentGenerated) {
  note('lib/generated/skills-index.js is stale — run `npm run build:index`')
}

if (problems.length) {
  console.error('verify-sync FAILED:\n' + problems.map((p) => `  - ${p}`).join('\n'))
  process.exit(1)
}
console.log(`verify-sync OK: Khazix mirror byte-exact (${expectedDirs.length} dirs, ${SKILLS.length} active after curation), ${extraCheck.expectedCount} extra skills intact, plugin-kit tree exact, index fresh`)
