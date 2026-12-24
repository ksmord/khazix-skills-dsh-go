import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, sha256Hex, computeGitTreeSha } from './lib/util.mjs'
import { parseFrontmatter } from '../lib/skills.js'
import { computeSkillsIndex } from './build-index.mjs'

const problems = []
const note = (m) => problems.push(m)

const ulock = JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8'))
const vlock = JSON.parse(readFileSync(join(ROOT, 'vendor', 'plugin-kit.lock.json'), 'utf8'))
const skillsRoot = join(ROOT, 'skills')

// 1. Every local skill matches its locked upstream git tree SHA (unmodified mirror, including aihot).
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
    note(`Skill "${name}" git tree SHA differs from lock (${actualTree} != ${ulock.skills[name].gitTreeSha})`)
  }
  // Upstream validate-package.py structural rules:
  const skillFile = join(dir, 'SKILL.md')
  if (!existsSync(skillFile)) { note(`${name}/SKILL.md missing`); continue }
  const { meta, body } = parseFrontmatter(readFileSync(skillFile, 'utf8'))
  if (meta.name !== name) note(`${name}: frontmatter name ${meta.name} != dir`)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64) note(`${name}: invalid kebab-case name`)
  if (!meta.description || meta.description.length > 1024) note(`${name}: description length ${meta.description?.length} out of range`)
  if ((meta.compatibility ?? '').length > 500) note(`${name}: compatibility too long`)
  for (const m of body.matchAll(/\]\(((?:references|scripts|assets)\/[^)#]+)/g)) {
    if (!existsSync(join(dir, m[1]))) note(`${name}: broken relative link ${m[1]}`)
  }
  for (const bad of ['tests', 'evals']) {
    if (existsSync(join(dir, bad))) note(`${name}: forbidden dir ${bad}/ inside skill folder`)
  }
  if (name !== 'aihot') {
    for (const redundant of ['LICENSE', '.gitignore']) {
      if (existsSync(join(dir, redundant))) note(`${name}: redundant ${redundant} in skill folder`)
    }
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

// 3. vendor/plugin-kit git tree matches locked subtreeSha.
const vendorDir = join(ROOT, 'vendor', 'plugin-kit')
const vendorTree = computeGitTreeSha(vendorDir)
if (vendorTree !== vlock.subtreeSha) {
  note(`vendor/plugin-kit git tree ${vendorTree} != locked subtreeSha ${vlock.subtreeSha}`)
}

// 4. Generated skills-index is up to date.
const currentGenerated = readFileSync(join(ROOT, 'lib', 'generated', 'skills-index.js'), 'utf8')
if (computeSkillsIndex().content !== currentGenerated) {
  note('lib/generated/skills-index.js is stale — run `npm run build:index`')
}

if (problems.length) {
  console.error('verify-sync FAILED:\n' + problems.map((p) => `  - ${p}`).join('\n'))
  process.exit(1)
}
console.log(`verify-sync OK: ${expectedDirs.length} upstream skill trees byte-exact, aihot mirror intact, plugin-kit tree exact, index fresh`)
