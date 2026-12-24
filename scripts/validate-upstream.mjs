import { mkdtempSync, mkdirSync, cpSync, copyFileSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync, execFileSync } from 'node:child_process'
import { ROOT } from './lib/util.mjs'

const tmp = mkdtempSync(join(tmpdir(), 'khazix-upstream-validate-'))
try {
  // Assemble a clean upstream-shaped tree so upstream validate-package.py (ROOT=parents[1]) runs unmodified.
  for (const name of JSON.parse(readFileSync(join(ROOT, 'upstream', 'upstream.lock.json'), 'utf8')).skillNames) {
    cpSync(join(ROOT, 'skills', name), join(tmp, name), { recursive: true })
  }
  mkdirSync(join(tmp, '.claude-plugin'), { recursive: true })
  copyFileSync(join(ROOT, 'upstream', 'marketplace.json'), join(tmp, '.claude-plugin', 'marketplace.json'))
  writeFileSync(join(tmp, '.gitattributes'), readFileSync(join(ROOT, 'upstream', 'gitattributes'), 'utf8'))
  mkdirSync(join(tmp, 'scripts'), { recursive: true })
  copyFileSync(join(ROOT, 'upstream', 'validate-package.py'), join(tmp, 'scripts', 'validate-package.py'))

  const yamlCheck = spawnSync('python3', ['-c', 'import yaml'], { encoding: 'utf8' })
  if (yamlCheck.status !== 0) {
    console.log('PyYAML not installed — skipping Python validate-package.py (run verify-sync.mjs pure-Node checks or pip install pyyaml).')
    process.exit(0)
  }
  execFileSync('python3', [join(tmp, 'scripts', 'validate-package.py')], { stdio: 'inherit' })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
