import { readFileSync, writeFileSync, existsSync, renameSync, rmSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  ROOT, ghApi, getToken, listTreeFiles, downloadBlobFiles,
  computeGitTreeSha, dirInfo, writeJsonIfChanged, nextPatchVersion, parseArgs,
} from './lib/util.mjs'

const DEFAULT_REPO = 'ccch1mneyyy/dsh-Go'
const SDK_PATH = 'sdk/plugin-kit'

export function checkLocalSdkAgainstLock() {
  const lockPath = join(ROOT, 'vendor', 'plugin-kit.lock.json')
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'))
  const vendorDir = join(ROOT, 'vendor', 'plugin-kit')
  const actualTree = computeGitTreeSha(vendorDir)
  const info = dirInfo(vendorDir)
  const pkg = JSON.parse(readFileSync(join(vendorDir, 'package.json'), 'utf8'))
  return {
    ok: actualTree === lock.subtreeSha && info.sha256 === lock.filesSha256 && pkg.version === lock.packageVersion,
    actualTree,
    expectedTree: lock.subtreeSha,
    sha256Match: info.sha256 === lock.filesSha256,
    packageVersion: pkg.version,
    lock,
  }
}

async function resolveSubtreeSha(repo, commitSha, token) {
  const rootTree = await ghApi(repo, `/git/trees/${commitSha}`, token)
  const sdkEntry = rootTree.tree.find((e) => e.path === 'sdk' && e.type === 'tree')
  if (!sdkEntry) throw new Error('Upstream repo no longer has sdk/ directory')
  const sdkTree = await ghApi(repo, `/git/trees/${sdkEntry.sha}`, token)
  const kitEntry = sdkTree.tree.find((e) => e.path === 'plugin-kit' && e.type === 'tree')
  if (!kitEntry) throw new Error('Upstream repo no longer has sdk/plugin-kit/ directory')
  return kitEntry.sha
}

async function latestStableAppRelease(repo, token) {
  const releases = await ghApi(repo, '/releases?per_page=30', token).catch(() => [])
  if (!Array.isArray(releases)) return null
  const stable = releases.find((r) => !r.prerelease && !r.draft && /^v\d+\.\d+\.\d+$/.test(r.tag_name))
  return stable?.tag_name ?? null
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.offline) {
    const check = checkLocalSdkAgainstLock()
    if (!check.ok) throw new Error(`Vendor plugin-kit differs from lock: ${JSON.stringify(check)}`)
    console.log(`plugin-kit offline check OK (tree ${check.expectedTree.slice(0, 12)}, version ${check.lock.packageVersion})`)
    return
  }

  const repo = typeof opts.repo === 'string' ? opts.repo : DEFAULT_REPO
  const ref = typeof opts.ref === 'string' ? opts.ref : 'main'
  const token = getToken()
  const lockPath = join(ROOT, 'vendor', 'plugin-kit.lock.json')
  const prevLock = JSON.parse(readFileSync(lockPath, 'utf8'))
  const pkgPath = join(ROOT, 'package.json')
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const initialVersion = pkg.version

  const commits = await ghApi(repo, `/commits?path=${encodeURIComponent(SDK_PATH)}&sha=${encodeURIComponent(ref)}&per_page=1`, token)
  if (!Array.isArray(commits) || commits.length === 0) throw new Error(`No commits found for ${SDK_PATH} on ${ref}`)
  const commit = commits[0].sha
  const commitInfo = await ghApi(repo, `/commits/${commit}`, token)
  const commitDate = commitInfo.commit.committer.date
  const commitTitle = commitInfo.commit.message.split('\n')[0].slice(0, 140)
  const subtreeSha = await resolveSubtreeSha(repo, commit, token)
  const latestAppRelease = await latestStableAppRelease(repo, token)

  const localCheck = checkLocalSdkAgainstLock()
  if (!opts.force && subtreeSha === prevLock.subtreeSha && localCheck.ok && latestAppRelease === prevLock.latestAppRelease) {
    if (opts.summary) writeFileSync(opts.summary, 'plugin-kit SDK 无变化（子树 SHA 一致）。\n')
    console.log(`plugin-kit unchanged (subtree ${subtreeSha.slice(0, 12)}) — skipped cleanly`)
    console.log('RESULT_JSON=' + JSON.stringify({ artifactChanged: false }))
    return
  }

  const files = await listTreeFiles(repo, subtreeSha, token)
  const stagingRoot = join(ROOT, `.sdk-tmp-${process.pid}`)
  const stageDir = join(stagingRoot, 'plugin-kit')
  rmSync(stagingRoot, { recursive: true, force: true })
  mkdirSync(stagingRoot, { recursive: true })

  try {
    await downloadBlobFiles(repo, commit, files, stageDir, token, SDK_PATH)
    const stageTree = computeGitTreeSha(stageDir)
    if (stageTree !== subtreeSha) throw new Error(`Staged plugin-kit git tree mismatch: ${stageTree} != ${subtreeSha}`)
    const stagePkg = JSON.parse(readFileSync(join(stageDir, 'package.json'), 'utf8'))
    if (stagePkg.name !== '@dsh-go/plugin-kit') throw new Error(`Unexpected SDK package name: ${stagePkg.name}`)

    // Pre-check protocol major BEFORE swapping vendor directory (fail-closed).
    const limitsMod = await import(pathToFileURL(join(stageDir, 'lib/bridge/limits.js')).href)
    const proto = limitsMod.PROTOCOL ?? limitsMod.default?.PROTOCOL
    if (proto !== 1) {
      throw new Error(`Refusing automatic SDK update: native protocol major changed to ${proto} (requires manual review & dshGo.v migration)`)
    }

    const vendorDir = join(ROOT, 'vendor', 'plugin-kit')
    const backup = join(ROOT, `vendor/.plugin-kit-bak-${process.pid}`)
    if (existsSync(vendorDir)) renameSync(vendorDir, backup)
    try {
      renameSync(stageDir, vendorDir)
      rmSync(backup, { recursive: true, force: true })
    } catch (err) {
      if (!existsSync(vendorDir) && existsSync(backup)) renameSync(backup, vendorDir)
      throw err
    }

    const info = dirInfo(vendorDir)
    const nextLock = {
      repo,
      path: SDK_PATH,
      ref,
      commit,
      commitDate,
      commitTitle,
      subtreeSha,
      packageVersion: stagePkg.version,
      latestAppRelease,
      filesSha256: info.sha256,
      fileCount: info.fileCount,
    }
    writeJsonIfChanged(lockPath, nextLock)

    let newVersion = initialVersion
    if (!opts['no-bump']) {
      newVersion = nextPatchVersion(initialVersion, null, 'sdk')
      pkg.version = newVersion
      writeJsonIfChanged(pkgPath, pkg)
    }

    const summaryLines = [
      '## plugin-kit SDK 同步（已升级）',
      '',
      `- 上游仓库：\`${repo}\`（分支 \`${ref}\`，对应 App Release：${latestAppRelease ?? '未知'}）`,
      `- plugin-kit 子树 SHA：\`${String(prevLock.subtreeSha).slice(0, 12)}\` → \`${subtreeSha.slice(0, 12)}\`（Git tree 哈希与逐文件 blob 哈希已双重校验）`,
      `- SDK 最近提交：\`${commit.slice(0, 10)}\`（${commitTitle}）`,
      `- SDK 目录文件数：${files.length}`,
      `- 插件版本：\`${initialVersion}\` → \`${newVersion}\``,
      `- 协议主版本：仍为 \`dshGo.v = 1\`（若主版本变动脚本会拒绝自动合并）`,
      '',
    ]
    if (opts.summary) writeFileSync(opts.summary, summaryLines.join('\n'))
    console.log(JSON.stringify({ changed: true, version: newVersion, subtreeSha, commit }))
    console.log('RESULT_JSON=' + JSON.stringify({ artifactChanged: true }))
  } finally {
    rmSync(stagingRoot, { recursive: true, force: true })
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err?.stack || err)
    process.exitCode = 1
  })
}
