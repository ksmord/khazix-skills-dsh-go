import { execFileSync } from 'node:child_process'
import { ROOT } from './lib/util.mjs'

const ALLOWED_EXACT = new Set([
  'package.json',
  'vendor/plugin-kit.lock.json',
  'lib/generated/skills-index.js',
  'upstream/upstream.lock.json',
  'upstream/extra-sources.lock.json',
  'upstream/marketplace.json',
  'upstream/validate-package.py',
  'upstream/gitattributes',
  'upstream/LICENSE',
])

export function isAllowedPath(p) {
  if (ALLOWED_EXACT.has(p)) return true
  if (/^licenses\/[a-z0-9-]+-LICENSE\.txt$/.test(p)) return true
  if (p.startsWith('skills/') || p.startsWith('vendor/plugin-kit/') || p.startsWith('extra-skills/')) {
    const segs = p.split('/')
    if (segs.some((s) => s === '..' || s === '.git' || s.startsWith('.sync') || s.startsWith('.extra'))) return false
    return segs.length >= 3
  }
  return false
}

function git(args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
}

export function verifyStagedPatch() {
  const names = git(['diff', '--cached', '--name-only', '--diff-filter=ACDMRT']).trim().split('\n').filter(Boolean)
  const problems = []
  for (const name of names) {
    if (!isAllowedPath(name)) problems.push(`Disallowed path in sync patch: ${name}`)
  }
  const stagedEntries = git(['ls-files', '-s']).trim().split('\n').filter(Boolean)
  for (const line of stagedEntries) {
    const mode = line.split(/\s+/)[0]
    if (mode === '120000' || mode === '160000') problems.push(`Symlink or submodule forbidden in index: ${line}`)
  }

  if (names.includes('package.json')) {
    const basePkg = JSON.parse(git(['show', 'HEAD:package.json']))
    const stagedPkg = JSON.parse(git(['show', ':package.json']))
    const omit = (o) => { const { version, ...rest } = o; return JSON.stringify(rest) }
    if (omit(basePkg) !== omit(stagedPkg)) {
      problems.push('package.json may ONLY change the "version" field during automated sync')
    }
    if (!/^\d+\.\d+\.\d+$/.test(stagedPkg.version)) problems.push(`Invalid staged version: ${stagedPkg.version}`)
  }

  if (problems.length) {
    throw new Error(`Sync patch failed security allowlist:\n- ${problems.join('\n- ')}`)
  }
  return { files: names.length, versionChanged: names.includes('package.json') }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const r = verifyStagedPatch()
    console.log(`staged sync patch allowlist OK: ${r.files} files changed, versionChanged=${r.versionChanged}`)
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
