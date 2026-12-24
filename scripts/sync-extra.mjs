import { existsSync, readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, chmodSync, renameSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import {
  ROOT, ghApi, getToken, listTreeFiles, downloadBlobFiles, gitBlobSha1,
  computeGitTreeSha, dirInfo, writeJsonIfChanged, writeIfChanged,
  nextPatchVersion, parseArgs,
} from './lib/util.mjs'
import { applyExtraPatches } from './lib/extra-patches.mjs'
import { buildIndex } from './build-index.mjs'

async function fetchRepoFile(repo, commitSha, relPath, token) {
  const meta = await ghApi(repo, `/contents/${relPath}?ref=${encodeURIComponent(commitSha)}`, token)
  if (Array.isArray(meta) || !meta.sha) throw new Error(`Expected file at ${relPath} in ${repo}`)
  const blob = await ghApi(repo, `/git/blobs/${meta.sha}`, token)
  const buf = Buffer.from(String(blob.content).replace(/\s+/g, ''), 'base64')
  if (gitBlobSha1(buf) !== meta.sha) throw new Error(`Blob SHA mismatch for ${repo}:${relPath}`)
  return buf
}

async function resolvePathTreeSha(repo, commitSha, subpath, token) {
  let currentTreeSha = commitSha
  for (const segment of subpath.split('/')) {
    const tree = await ghApi(repo, `/git/trees/${currentTreeSha}`, token)
    const entry = tree.tree.find((e) => e.path === segment && e.type === 'tree')
    if (!entry) throw new Error(`Path ${subpath} not found in ${repo}@${commitSha.slice(0, 10)}`)
    currentTreeSha = entry.sha
  }
  return currentTreeSha
}

function writeBufferMap(dir, bufMap, modes) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  for (const [rel, buf] of bufMap) {
    const full = join(dir, rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, buf)
    chmodSync(full, (modes.get(rel) ?? 0o644) & 0o111 ? 0o755 : 0o644)
  }
}

function skillFingerprints(sourceLock) {
  const out = {}
  for (const [name, info] of Object.entries(sourceLock?.skills ?? {})) {
    out[name] = { localGitTreeSha: info.localGitTreeSha, fileCount: info.fileCount, patchesApplied: info.patchesApplied }
  }
  return out
}

export function checkLocalExtraAgainstLock() {
  const lockPath = join(ROOT, 'upstream', 'extra-sources.lock.json')
  if (!existsSync(lockPath)) return { ok: false, problems: ['extra-sources.lock.json missing'] }
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  const curated = JSON.parse(readFileSync(join(ROOT, 'curated.json'), 'utf8'))
  const extraDir = join(ROOT, 'extra-skills')
  const localNames = existsSync(extraDir)
    ? readdirSync(extraDir).filter((n) => existsSync(join(extraDir, n, 'SKILL.md'))).sort()
    : []
  const expected = {}
  for (const [sourceId, s] of Object.entries(lock.sources ?? {})) {
    for (const [name, entry] of Object.entries(s.skills ?? {})) {
      expected[name] = { sourceId, ...entry }
    }
  }
  const problems = []
  if (JSON.stringify(localNames) !== JSON.stringify(Object.keys(expected).sort())) {
    problems.push(`Local extra-skills set differs from lock (${localNames.length} vs ${Object.keys(expected).length})`)
  }
  for (const [name, info] of Object.entries(expected)) {
    const dir = join(extraDir, name)
    if (!existsSync(dir)) continue
    if (computeGitTreeSha(dir) !== info.localGitTreeSha) problems.push(`${name}: local git tree differs from lock`)
    if (dirInfo(dir).sha256 !== info.localSha256) problems.push(`${name}: local sha256 differs from lock`)
    if ((curated.exclude?.[info.sourceId] ?? []).includes(name)) problems.push(`${name}: excluded skill leaked into extra-skills`)
  }
  return { ok: problems.length === 0, problems, expectedCount: Object.keys(expected).length }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const lockPath = join(ROOT, 'upstream', 'extra-sources.lock.json')

  if (opts.offline) {
    const check = checkLocalExtraAgainstLock()
    if (!check.ok) throw new Error(`Extra skills offline check failed: ${JSON.stringify(check.problems)}`)
    console.log(`extra-skills offline check OK (${check.expectedCount} skills)`)
    return
  }

  const curated = JSON.parse(readFileSync(join(ROOT, 'curated.json'), 'utf8'))
  const token = getToken()
  const prevLock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, 'utf8')) : { sources: {} }
  const localCleanBefore = checkLocalExtraAgainstLock().ok

  const staging = join(ROOT, `.extra-tmp-${process.pid}`)
  rmSync(staging, { recursive: true, force: true })
  const stagedExtraRoot = join(staging, 'extra-skills')
  mkdirSync(stagedExtraRoot, { recursive: true })

  try {
    const nextSources = {}
    const globalNames = new Set()
    const summaryLines = []

    for (const [sourceId, src] of Object.entries(curated.sources ?? {})) {
      const excluded = new Set(curated.exclude?.[sourceId] ?? [])
      const commits = await ghApi(src.repo, `/commits?path=${encodeURIComponent(src.subpath)}&sha=${encodeURIComponent(src.ref)}&per_page=1`, token)
      if (!Array.isArray(commits) || !commits.length) throw new Error(`No commits for ${src.repo}:${src.subpath}`)
      const commit = commits[0].sha
      const commitInfo = await ghApi(src.repo, `/commits/${commit}`, token)
      const commitDate = commitInfo.commit.committer.date
      const commitTitle = commitInfo.commit.message.split('\n')[0].slice(0, 140)

      const subtreeSha = await resolvePathTreeSha(src.repo, commit, src.subpath, token)
      const subtreeTree = await ghApi(src.repo, `/git/trees/${subtreeSha}`, token)
      const versionMeta = JSON.parse((await fetchRepoFile(src.repo, commit, src.versionFile, token)).toString('utf8'))
      const licenseBuf = await fetchRepoFile(src.repo, commit, src.licensePath, token)
      const licenseFile = `licenses/${sourceId}-LICENSE.txt`
      writeIfChanged(join(ROOT, licenseFile), licenseBuf)

      const skillEntries = subtreeTree.tree
        .filter((e) => e.type === 'tree' && !excluded.has(e.path))
        .sort((a, b) => a.path.localeCompare(b.path))

      const skillsLock = {}
      for (const entry of skillEntries) {
        const name = entry.path
        if (globalNames.has(name)) throw new Error(`Skill name collision across sources: ${name}`)
        globalNames.add(name)

        const files = await listTreeFiles(src.repo, entry.sha, token)
        if (!files.some((f) => f.path === 'SKILL.md')) {
          throw new Error(`${name} in ${src.repo}:${src.subpath} has no SKILL.md (add to curated.exclude if non-skill dir)`)
        }
        const rawDir = join(staging, 'raw', sourceId, name)
        await downloadBlobFiles(src.repo, commit, files, rawDir, token)
        const upstreamTreeCheck = computeGitTreeSha(rawDir)
        if (upstreamTreeCheck !== entry.sha) {
          throw new Error(`Upstream skill git tree mismatch for ${sourceId}/${name}: ${upstreamTreeCheck} != ${entry.sha}`)
        }

        const modes = new Map(files.map((f) => [f.path, f.mode === '100755' ? 0o755 : 0o644]))
        const bufMap = new Map(files.map((f) => [f.path, readFileSync(join(rawDir, f.path))]))
        const patchesApplied = applyExtraPatches(sourceId, name, bufMap)

        const destDir = join(stagedExtraRoot, name)
        writeBufferMap(destDir, bufMap, modes)
        skillsLock[name] = {
          upstreamTreeSha: entry.sha,
          localGitTreeSha: computeGitTreeSha(destDir),
          localSha256: dirInfo(destDir).sha256,
          fileCount: bufMap.size,
          patchesApplied,
        }
      }

      const prevSrc = prevLock.sources?.[sourceId]
      const sameFiles =
        JSON.stringify(skillFingerprints(prevSrc)) === JSON.stringify(skillFingerprints({ skills: skillsLock })) &&
        prevSrc?.version === (versionMeta.version ?? '')

      nextSources[sourceId] = {
        repo: src.repo,
        ref: src.ref,
        subpath: src.subpath,
        commit,
        commitDate,
        commitTitle,
        version: versionMeta.version ?? '',
        subtreeSha,
        licenseFile,
        skills: skillsLock,
      }

      summaryLines.push(
        `### ${sourceId}（${src.repo}，版本 \`${versionMeta.version ?? '?'}\`，提交 \`${commit.slice(0, 10)}\`）`,
        `- 收录 ${skillEntries.length} 个技能，排除 ${excluded.size} 个重复/冲突/不适配技能${sameFiles ? '；已收录技能文件无变化' : ''}`,
        ''
      )
      void prevLock
    }

    // Atomic replace extra-skills/ directory.
    const finalExtraDir = join(ROOT, 'extra-skills')
    const backupDir = join(ROOT, `.extra-skills-bak-${process.pid}`)
    if (existsSync(finalExtraDir)) renameSync(finalExtraDir, backupDir)
    try {
      renameSync(stagedExtraRoot, finalExtraDir)
      rmSync(backupDir, { recursive: true, force: true })
    } catch (err) {
      if (!existsSync(finalExtraDir) && existsSync(backupDir)) renameSync(backupDir, finalExtraDir)
      throw err
    }

    const artifactChanged =
      !localCleanBefore ||
      JSON.stringify(Object.fromEntries(Object.entries(prevLock.sources ?? {}).map(([k, v]) => [k, skillFingerprints(v)]))) !==
      JSON.stringify(Object.fromEntries(Object.entries(nextSources).map(([k, v]) => [k, skillFingerprints(v)]))) ||
      Object.values(prevLock.sources ?? {}).map((s) => s?.version ?? '').join('|') !==
      Object.values(nextSources).map((s) => s.version ?? '').join('|')

    writeJsonIfChanged(lockPath, { sources: nextSources })

    const pkgPath = join(ROOT, 'package.json')
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
    const initialVersion = process.env.INITIAL_PLUGIN_VERSION || pkg.version
    let newVersion = pkg.version
    if (artifactChanged && !opts['no-bump']) {
      newVersion = nextPatchVersion(pkg.version, null, 'sdk')
      if (newVersion !== pkg.version) {
        pkg.version = newVersion
        writeJsonIfChanged(pkgPath, pkg)
      }
    }

    buildIndex()

    const total = Object.values(nextSources).reduce((acc, s) => acc + Object.keys(s.skills).length, 0)
    if (opts.summary) {
      writeFileSync(opts.summary, [
        '## 扩展技能同步（ponytail + pstack）',
        '',
        `- 扩展收录技能总数：${total}（另有 Khazix 精选技能）`,
        `- 插件版本：${initialVersion} → ${newVersion}${artifactChanged ? '（已收录内容变化）' : '（内容无变化，未进位）'}`,
        '',
        ...summaryLines,
      ].join('\n'))
    }
    console.log(JSON.stringify({ changed: artifactChanged, version: newVersion, sources: Object.fromEntries(Object.entries(nextSources).map(([k, v]) => [k, Object.keys(v.skills).length])) }))
    console.log('RESULT_JSON=' + JSON.stringify({ artifactChanged }))
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.env.INITIAL_PLUGIN_VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version
  main().catch((err) => {
    console.error(err?.stack || err)
    process.exitCode = 1
  })
}
