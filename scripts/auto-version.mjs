import { existsSync, readFileSync } from 'node:fs'
import { bumpOnce } from './bump-version.mjs'
import { buildIndex } from './build-index.mjs'

const files = process.argv.slice(2)
const changed = files.some((f) => existsSync(f) && JSON.parse(readFileSync(f, 'utf8')).artifactChanged)
if (changed) bumpOnce('auto-sync')
else {
  buildIndex()
  console.log('no upstream artifact changes — version unchanged')
}
