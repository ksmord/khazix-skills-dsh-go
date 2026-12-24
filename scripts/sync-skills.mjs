import { existsSync, readFileSync, writeFileSync, readdirSync, renameSync, mkdirSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import {
  ROOT, ghApi, getToken, listTreeFiles, downloadBlobFiles, gitBlobSha1,
  computeGitTreeSha, dirInfo, writeJsonIfChanged, writeIfChanged,
  nextPatchVersion, parseArgs,
} from './lib/util.mjs'
import { buildIndex } from './build-index.mjs'

const DEFAULT_REPO = 'KKKKhazix/khazix-skills'

async function fetchSingleBlob(repo, commitSha, relPath, token) {
  const meta = await ghApi(repo, `/contents/${relPath}?ref=${encodeURIComponent(commitSha)}`, token)
  if (Array.isArray(meta) || !meta.sha) throw new Error(`Expected file at ${relPath}`)
  const blob = await ghApi(repo, `/git/blobs/${meta.sha}`, token)
  const buf = Buffer.from(String(blob.content).replace(/\s+/g, ''), 'base64')
  if (gitBlobSha1(buf) !== meta.sha) throw new Error(`Blob SHA mismatch for ${relPath}`)
  return buf
}

export async function resolveReleaseInfo(repo, token) {
  const release = await ghApi(repo, '/releases/latest', token).catch(() => null)
  if (!release?.tag_name) return { releaseTag: null, releaseCommit: null }
  const ref = await ghApi(repo, `/git/ref/tags/${encodeURIComponent(release.tag_name)}`, token).catch(() => null)
  if (!ref?.object) return { releaseTag: release.tag_name, releaseCommit: null }
  let sha = ref.object.sha
  if (ref.object.type === 'tag') {
    const tag = await ghApi(repo, `/git/tags/${sha}`, token).catch(() => null)
    if (tag?.object?.sha) sha = tag.object.sha
  }
  return { releaseTag: release.tag_name, releaseCommit: sha }
}

export function localSkillsGitTrees(skillsRoot) {
  const out = {}
  for (const name of readdirSync(skillsRoot).sort()) {
    const dir = join(skillsRoot, name)
    if (existsSync(join(dir, 'SKILL.md'))) out[name] = computeGitTreeSha(dir)
  }
  return out
}

export function checkLocalSkillsAgainstLock() {
  const lockPath = join(ROOT, 'upstream', 'upstream.lock.json')
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  const current = localSkillsGitTrees(join(ROOT, 'skills'))
  const expectedNames = Object.keys(lock.skills ?? {}).sort()
  const currentNames = Object.keys(current).sort()
  const sameSet = JSON.stringify(expectedNames) === JSON.stringify(currentNames)
  const mismatches = []
  for (const name of expectedNames) {
    if (lock.skills[name].gitTreeSha && current[name] !== lock.skills[name].gitTreeSha) {
      mismatches.push(name)
    }
  }
  return { ok: sameSet && mismatches.length === 0, sameSet, mismatches, current, expectedNames }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.offline) {
    const check = checkLocalSkillsAgainstLock()
    if (!check.ok) throw new Error(`Local skills differ from upstream.lock.json: ${JSON.stringify(check)}`)
    console.log(`skills offline check OK (${check.expectedNames.length} skills)`)
    return
  }

  const repo = typeof opts.repo === 'string' ? opts.repo : DEFAULT_REPO
  const ref = typeof opts.ref === 'string' ? opts.ref : 'main'
  const token = getToken()
  const lockPath = join(ROOT, 'upstream', 'upstream.lock.json')
  const prevLock = JSON.parse(readFileSync(lockPath, 'utf8'))
  const pkgPath = join(ROOT, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))

  const commitInfo = await ghApi(repo, `/commits/${encodeURIComponent(ref)}`, token)
  const commit = commitInfo.sha
  const commitDate = commitInfo.commit.committer.date
  const commitTitle = commitInfo.commit.message.split('\n')[0].slice(0, 140)
  const rootTree = await ghApi(repo, `/git/trees/${commit}`, token)

  const marketplaceBuf = await fetchSingleBlob(repo, commit, '.claude-plugin/marketplace.json', token)
  const marketplace = JSON.parse(marketplaceBuf.toString('utf8'))
  const upstreamVersion = marketplace.plugins?.[0]?.version ?? prevLock.version ?? '0.0.0'
  const licenseBuf = await fetchSingleBlob(repo, commit, 'LICENSE', token)
  const validateBuf = await fetchSingleBlob(repo, commit, 'scripts/validate-package.py', token)
  const gitattributesBuf = await fetchSingleBlob(repo, commit, '.gitattributes', token)
  const releaseInfo = await resolveReleaseInfo(repo, token)

  const skillTrees = rootTree.tree.filter((e) => e.type === 'tree' && !e.path.startsWith('.'))
  const found = []
  for (const entry of skillTrees) {
    const files = await listTreeFiles(repo, entry.sha, token)
    if (files.some((f) => f.path === 'SKILL.md')) found.push({ name: entry.path, treeSha: entry.sha, files })
  }
  found.sort((a, b) => a.name.localeCompare(b.name))
  if (found.length < 1) throw new Error('Upstream returned zero skills — refusing to wipe local skills')

  const staging = join(ROOT, `.sync-tmp-${process.pid}`)
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(staging, { recursive: true })
  try {
    const stagedSkillsRoot = join(staging, 'skills')
    const nextLockSkills = {}
    for (const s of found) {
      const dir = join(stagedSkillsRoot, s.name)
      await downloadBlobFiles(repo, commit, s.files, dir, token, s.name)
      const actualTree = computeGitTreeSha(dir)
      if (actualTree !== s.treeSha) throw new Error(`Staged git tree mismatch for ${s.name}: ${actualTree} != ${s.treeSha}`)
      nextLockSkills[s.name] = { gitTreeSha: s.treeSha, sha256: dirInfo(dir).sha256, fileCount: s.files.length }
    }

    const localCheck = checkLocalSkillsAgainstLock()
    const lockSkillShaMap = Object.fromEntries(Object.entries(prevLock.skills ?? {}).map(([k, v]) => [k, v.sha256]))
    const nextSkillShaMap = Object.fromEntries(Object.entries(nextLockSkills).map(([k, v]) => [k, v.sha256]))
    const skillBytesChanged =
      JSON.stringify(prevLock.skillNames ?? Object.keys(lockSkillShaMap).sort()) !== JSON.stringify(found.map((f) => f.name)) ||
      JSON.stringify(lockSkillShaMap) !== JSON.stringify(nextSkillShaMap) ||
      prevLock.version !== upstreamVersion
    const treeChanged = prevLock.commit !== commit
    const filesChangedInSkills = found.some((f) => localCheck.current[f.name] !== f.treeSha) ||
      Object.keys(localCheck.current).some((k) => !nextLockSkills[k])

    if (!filesChangedInSkills && !skillBytesChanged && !treeChanged && prevLock.releaseTag === releaseInfo.releaseTag) {
      buildIndex()
      if (opts.summary) writeFileSync(opts.summary, '上游技能无变化（幂等跳过）。\n')
      console.log('upstream skills unchanged — skipped cleanly (idempotent)')
      console.log('RESULT_JSON=' + JSON.stringify({ artifactChanged: false }))
      return
    }

    const artifactChanged = filesChangedInSkills || skillBytesChanged
    // Replace skills/ atomically when file contents changed.
    if (filesChangedInSkills || opts.force) {
      const backup = join(ROOT, `.skills-bak-${process.pid}`)
      renameSync(join(ROOT, 'skills'), backup)
      try {
        renameSync(stagedSkillsRoot, join(ROOT, 'skills'))
        rmSync(backup, { recursive: true, force: true })
      } catch (err) {
        if (!existsSync(join(ROOT, 'skills')) && existsSync(backup)) renameSync(backup, join(ROOT, 'skills'))
        throw err
      }
    }

    writeIfChanged(join(ROOT, 'upstream', 'marketplace.json'), marketplaceBuf)
    writeIfChanged(join(ROOT, 'upstream', 'validate-package.py'), validateBuf)
    writeIfChanged(join(ROOT, 'upstream', 'LICENSE'), licenseBuf)
    writeIfChanged(join(ROOT, 'upstream', 'gitattributes'), gitattributesBuf)

    const nextLock = {
      repo,
      ref,
      commit,
      commitDate,
      commitTitle,
      version: upstreamVersion,
      releaseTag: releaseInfo.releaseTag,
      releaseCommit: releaseInfo.releaseCommit,
      skillNames: found.map((f) => f.name),
      skills: nextLockSkills,
    }
    writeJsonIfChanged(lockPath, nextLock)
    buildIndex()

    let newVersion = pkg.version
    if (artifactChanged && !opts['no-bump']) {
      newVersion = nextPatchVersion(pkg.version, upstreamVersion, 'skills')
      if (newVersion !== pkg.version) {
        pkg.version = newVersion
        writeJsonIfChanged(pkgPath, pkg)
      }
    }

    const summaryLines = [
      `## 上游技能同步（${artifactChanged ? '有新内容，版本升级' : '仅元数据/指针更新'}）`,
      '',
      `- 上游版本：\`${prevLock.version}\` → \`${upstreamVersion}\`（Release tag：${releaseInfo.releaseTag ?? '无'}）`,
      `- 上游提交：\`${String(prevLock.commit).slice(0, 10)}\` → \`${commit.slice(0, 10)}\`（${commitTitle}）`,
      `- 插件版本：\`${pkg.version}\`（原 \`${readInitialVersionLabel()}\`）`,
      `- 技能数量：${found.length}（${found.map((f) => f.name).join('、')}）`,
      `- 对比链接：https://github.com/${repo}/compare/${prevLock.commit}...${commit}`,
      `- 变更类型：${artifactChanged ? 'skills-changed' : 'meta-only'}`,
      '',
    ]
    if (opts.summary) writeFileSync(opts.summary, summaryLines.join('\n'))
    console.log(JSON.stringify({ changed: true, artifactChanged, version: newVersion, commit, skills: found.length }))
    console.log('RESULT_JSON=' + JSON.stringify({ artifactChanged }))
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

function readInitialVersionLabel() {
  try { return process.env.INITIAL_PLUGIN_VERSION ?? JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version } catch { return '?' }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const opts = parseArgs(process.argv.slice(2))
  process.env.INITIAL_PLUGIN_VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version
  main().catch((err) => {
    console.error(err?.stack || err)
    process.exitCode = 1
  })
}
