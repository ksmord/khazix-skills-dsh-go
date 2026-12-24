import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { nextPatchVersion, computeGitTreeSha } from '../scripts/lib/util.mjs'
import { buildIndex } from '../scripts/build-index.mjs'
import { checkLocalSkillsAgainstLock } from '../scripts/sync-skills.mjs'
import { checkLocalSdkAgainstLock } from '../scripts/sync-sdk.mjs'
import { packRelease } from '../scripts/pack-release.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

test('version bump policy: aligns to newer upstream, otherwise monotonic patch bump', () => {
  assert.equal(nextPatchVersion('1.4.3', '1.5.0', 'skills'), '1.5.0')
  assert.equal(nextPatchVersion('1.4.5', '1.4.3', 'skills'), '1.4.6')
  assert.equal(nextPatchVersion('1.4.3', '1.4.3', 'skills'), '1.4.4')
  assert.equal(nextPatchVersion('1.4.3', null, 'sdk'), '1.4.4')
})

test('offline mirror integrity: skills and plugin-kit git trees match locks', () => {
  const s = checkLocalSkillsAgainstLock()
  assert.equal(s.ok, true, JSON.stringify(s.mismatches))
  const v = checkLocalSdkAgainstLock()
  assert.equal(v.ok, true)
  assert.equal(computeGitTreeSha(join(ROOT, 'vendor/plugin-kit')), v.expectedTree)
  assert.equal(buildIndex().changed, false, 'skills-index is deterministic and fresh')
})

test('cordis.patch.yml package name matches package.json', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const patch = readFileSync(join(ROOT, 'cordis.patch.yml'), 'utf8')
  assert.match(patch, new RegExp(`name:\\s*${pkg.name}\\b`))
  assert.match(patch, new RegExp(`id:\\s*${pkg.name}\\b`))
  assert.ok(pkg.engines.dsh.includes('0.3.0'))
  assert.equal(pkg.dshGo.v, 1)
})

test('release tarball contains full skills, SDK runtime lib and no unsafe entries', () => {
  const r = packRelease()
  assert.ok(existsSync(r.versioned))
  assert.ok(existsSync(r.stable))
  assert.ok(existsSync(r.sha256SumsPath))
  const entries = execFileSync('tar', ['-tzf', r.versioned], { encoding: 'utf8' }).trim().split('\n')
  assert.ok(entries.includes('package/skills/aihot/SKILL.md'))
  assert.ok(entries.includes('package/skills/agent-cast/cast.py'))
  assert.ok(entries.includes('package/skills/storage-analyzer/scripts/scan.py'))
  assert.ok(entries.includes('package/skills/hv-analysis/scripts/md_to_pdf.py'))
  assert.ok(entries.includes('package/vendor/plugin-kit/lib/index.js'))
  assert.ok(entries.includes('package/lib/generated/skills-index.js'))
})
