import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, sha256Hex } from './lib/util.mjs'

export function packRelease() {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const releaseDir = join(ROOT, 'release')
  mkdirSync(releaseDir, { recursive: true })
  for (const f of readdirSync(releaseDir)) {
    if (f.endsWith('.tgz') || f === 'SHA256SUMS') rmSync(join(releaseDir, f), { force: true })
  }

  execFileSync('npm', ['pack', '--pack-destination', releaseDir, '--ignore-scripts'], { cwd: ROOT, stdio: 'pipe', encoding: 'utf8' })
  const tgz = readdirSync(releaseDir).find((f) => f.endsWith('.tgz'))
  if (!tgz) throw new Error('npm pack produced no tarball')
  const produced = join(releaseDir, tgz)
  const versionedName = `dsh-khazix-skills-${pkg.version}.tgz`
  const stableName = 'dsh-khazix-skills.tgz'
  const versioned = join(releaseDir, versionedName)
  const stable = join(releaseDir, stableName)
  if (produced !== versioned) {
    if (existsSync(versioned)) rmSync(versioned)
    execFileSync('mv', [produced, versioned])
  }
  copyFileSync(versioned, stable)

  // Inspect archive entries.
  const entries = execFileSync('tar', ['-tzf', versioned], { encoding: 'utf8' }).trim().split('\n')
  for (const entry of entries) {
    if (entry.startsWith('/') || entry.split('/').includes('..')) throw new Error(`Unsafe tar entry: ${entry}`)
  }
  const verbose = execFileSync('tar', ['-tvzf', versioned], { encoding: 'utf8' })
  for (const line of verbose.split('\n')) {
    if (/^[lh]/.test(line)) throw new Error(`Symlink/hardlink not allowed in release tarball: ${line}`)
  }
  const required = [
    'package/package.json',
    'package/cordis.patch.yml',
    'package/lib/index.js',
    'package/lib/views.js',
    'package/lib/generated/skills-index.js',
    'package/vendor/plugin-kit/lib/index.js',
    'package/vendor/plugin-kit/LICENSE',
    'package/README.md',
  ]
  const skillNames = readdirSync(join(ROOT, 'skills')).filter((n) => existsSync(join(ROOT, 'skills', n, 'SKILL.md')))
  for (const n of skillNames) required.push(`package/skills/${n}/SKILL.md`)
  for (const req of required) {
    if (!entries.includes(req)) throw new Error(`Release tarball missing required file: ${req}`)
  }

  const sums = [versionedName, stableName]
    .map((n) => `${sha256Hex(readFileSync(join(releaseDir, n)))}  ${n}`)
    .join('\n') + '\n'
  writeFileSync(join(releaseDir, 'SHA256SUMS'), sums)
  const extraCount = existsSync(join(ROOT, 'extra-skills')) ? readdirSync(join(ROOT, 'extra-skills')).filter((n) => existsSync(join(ROOT, 'extra-skills', n, 'SKILL.md'))).length : 0
  return { version: pkg.version, versioned, stable, sha256SumsPath: join(releaseDir, 'SHA256SUMS'), skillCount: skillNames.length, extraSkillCount: extraCount }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const r = packRelease()
    console.log(`packed v${r.version} (${r.skillCount} khazix mirror + ${r.extraSkillCount} extra skills, curated active set inside):`)
    console.log(`  ${r.versioned}`)
    console.log(`  ${r.stable}`)
    console.log(`  ${r.sha256SumsPath}`)
  } catch (err) {
    console.error(err?.stack || err)
    process.exit(1)
  }
}
