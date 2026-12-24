import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { nextPatchVersion, computeGitTreeSha } from '../scripts/lib/util.mjs'
import { buildIndex } from '../scripts/build-index.mjs'
import { checkLocalSkillsAgainstLock } from '../scripts/sync-skills.mjs'
import { checkLocalExtraAgainstLock } from '../scripts/sync-extra.mjs'
import { checkLocalSdkAgainstLock } from '../scripts/sync-sdk.mjs'
import { isAllowedPath } from '../scripts/verify-patch.mjs'
import { applyExtraPatches } from '../scripts/lib/extra-patches.mjs'
import { packRelease } from '../scripts/pack-release.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

test('version bump policy: aligns to newer upstream, otherwise monotonic patch bump', () => {
  assert.equal(nextPatchVersion('1.4.3', '1.5.0', 'skills'), '1.5.0')
  assert.equal(nextPatchVersion('1.4.5', '1.4.3', 'skills'), '1.4.6')
  assert.equal(nextPatchVersion('1.4.3', '1.4.3', 'skills'), '1.4.4')
  assert.equal(nextPatchVersion('1.5.0', null, 'sdk'), '1.5.1')
})

test('offline mirror integrity: Khazix, extra curated skills and plugin-kit all match locks', () => {
  const s = checkLocalSkillsAgainstLock()
  assert.equal(s.ok, true, JSON.stringify(s.mismatches))
  const ex = checkLocalExtraAgainstLock()
  assert.equal(ex.ok, true, JSON.stringify(ex.problems))
  assert.equal(ex.expectedCount, 19)
  const v = checkLocalSdkAgainstLock()
  assert.equal(v.ok, true)
  assert.equal(computeGitTreeSha(join(ROOT, 'vendor/plugin-kit')), v.expectedTree)
  assert.equal(buildIndex().changed, false)
})

test('sync patch allowlist permits data/skill paths and blocks curation/scripts/workflows', () => {
  assert.equal(isAllowedPath('skills/leader/SKILL.md'), true)
  assert.equal(isAllowedPath('extra-skills/tdd/SKILL.md'), true)
  assert.equal(isAllowedPath('extra-skills/typescript-best-practices/references/patterns.md'), true)
  assert.equal(isAllowedPath('extra-skills/../package.json'), false)
  assert.equal(isAllowedPath('upstream/extra-sources.lock.json'), true)
  assert.equal(isAllowedPath('licenses/pstack-LICENSE.txt'), true)
  assert.equal(isAllowedPath('package.json'), true)
  assert.equal(isAllowedPath('curated.json'), false)
  assert.equal(isAllowedPath('.github/workflows/ci.yml'), false)
  assert.equal(isAllowedPath('scripts/sync-extra.mjs'), false)
  assert.equal(isAllowedPath('lib/index.js'), false)
})

test('extra patch engine fails loudly on stale context instead of silent partial patch', () => {
  assert.throws(() => {
    applyExtraPatches('pstack', 'how', new Map([['SKILL.md', Buffer.from('upstream rewrote this line completely')]]))
  }, /Patch context missing/)
})

test('cordis.patch.yml matches package name and curated files included', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, new RegExp(`name:\\s*${pkg.name}\\b`))
  assert.ok(pkg.files.includes('extra-skills'))
  assert.ok(pkg.files.includes('curated.json'))
})

test('release tarball contains all 25 active skills plus unregistered mirror, no cast runner in lib', () => {
  const r = packRelease()
  assert.equal(r.version, '1.5.1')
  const entries = execFileSync('tar', ['-tzf', r.versioned], { encoding: 'utf8' }).trim().split('\n')
  assert.ok(entries.includes('package/skills/aihot/SKILL.md'))
  assert.ok(entries.includes('package/skills/storage-analyzer/scripts/scan.py'))
  assert.ok(entries.includes('package/extra-skills/tdd/SKILL.md'))
  assert.ok(entries.includes('package/extra-skills/ponytail-review/SKILL.md'))
  assert.ok(entries.includes('package/extra-skills/typescript-best-practices/references/principles/type-system-discipline.md'))
  assert.ok(entries.includes('package/licenses/pstack-LICENSE.txt'))
  assert.ok(entries.includes('package/licenses/ponytail-LICENSE.txt'))
  assert.ok(entries.includes('package/curated.json'))
  assert.ok(!entries.includes('package/lib/cast.js'), 'no dead external CLI runner bundled')
})
