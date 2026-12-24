import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, writeJsonIfChanged, nextPatchVersion } from './lib/util.mjs'
import { buildIndex } from './build-index.mjs'

export function bumpOnce(reason = 'upstream-sync') {
  const pkgPath = join(ROOT, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const ulock = JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8'))
  const oldVersion = pkg.version
  const newVersion = nextPatchVersion(oldVersion, ulock.version, 'skills')
  pkg.version = newVersion
  writeJsonIfChanged(pkgPath, pkg)
  buildIndex() // refresh plugin version inside generated UPSTREAM metadata
  console.log(`version bumped once (${reason}): ${oldVersion} -> ${newVersion}`)
  return { oldVersion, newVersion }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  bumpOnce(process.argv[2])
}
