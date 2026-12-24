import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync, chmodSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

export function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex')
}

export function gitBlobSha1(bytes) {
  return createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), Buffer.from(bytes)])).digest('hex')
}

export function walkFiles(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) walkFiles(p, base, out)
    else if (st.isFile()) out.push(relative(base, p).split(sep).join('/'))
    else throw new Error(`Refusing non-regular file in synced tree: ${p}`)
  }
  return out.sort()
}

export function dirInfo(dir) {
  const files = {}
  const executable = []
  for (const rel of walkFiles(dir)) {
    const full = join(dir, rel)
    files[rel] = sha256Hex(readFileSync(full))
    if (statSync(full).mode & 0o111) executable.push(rel)
  }
  const canonical = JSON.stringify({ files, executable: executable.sort() })
  return { sha256: sha256Hex(canonical), fileCount: Object.keys(files).length, files }
}

export function writeIfChanged(path, content) {
  const text = typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content, null, 2) + '\n'
  const buf = Buffer.isBuffer(text) ? text : Buffer.from(text)
  if (existsSync(path) && readFileSync(path).equals(buf)) return false
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, buf)
  return true
}

export function writeJsonIfChanged(path, value) {
  return writeIfChanged(path, JSON.stringify(value, null, 2) + '\n')
}

export function writeStableJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n')
}

export function semverParts(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(v ?? '0.0.0'))
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0]
}

export function cmpSemver(a, b) {
  const pa = semverParts(a)
  const pb = semverParts(b)
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]
  return 0
}

export function nextVersion(current, upstreamVersion, kind = 'sdk') {
  const cur = semverParts(current)
  if (kind === 'skills' && upstreamVersion) {
    const up = semverParts(upstreamVersion)
    if (cmpSemver(upstreamVersion, current) > 0) return `${up[0]}.${up[1]}.${up[2]}`
  }
  return `${cur[0]}.${cur[1]}.${cur[2] + 1}`
}

export function getToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN
  try {
    const p = '/root/.dsh/dsh-go/local-github/token'
    if (existsSync(p)) return readFileSync(p, 'utf8').trim()
  } catch { /* optional */ }
  return undefined
}

export async function ghApi(repo, apiPath, token = getToken(), { timeoutMs = 30_000 } = {}) {
  const url = apiPath.startsWith('http') ? apiPath : `https://api.github.com/repos/${repo}${apiPath}`
  let lastErr
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const headers = {
        'User-Agent': 'dsh-khazix-skills-sync',
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      }
      if (token) headers.Authorization = `Bearer ${token}`
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
      if (res.status === 403 || res.status === 429 || res.status >= 500) {
        const body = await res.text().catch(() => '')
        throw new Error(`HTTP ${res.status}: ${body.slice(0, 200)}`)
      }
      if (!res.ok) throw new Error(`GitHub API ${apiPath} failed: HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      lastErr = err
      if (attempt < 4) await new Promise((r) => setTimeout(r, 1500 * attempt))
    }
  }
  throw lastErr
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length)
  let i = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx], idx)
    }
  })
  await Promise.all(workers)
  return out
}

/** Recursively list all files under a git tree sha (assumes non-truncated small dir trees). */
export async function listTreeFiles(repo, treeSha, token = getToken(), prefix = '') {
  const data = await ghApi(repo, `/git/trees/${treeSha}?recursive=1`, token)
  if (data.truncated) throw new Error(`Git tree ${treeSha} truncated; refusing partial sync`)
  return (data.tree ?? [])
    .filter((e) => e.type === 'blob')
    .map((e) => ({
      path: prefix ? `${prefix}/${e.path}` : e.path,
      sha: e.sha,
      mode: e.mode,
      size: e.size ?? 0,
    }))
    .sort((a, b) => a.path.localeCompare(b.path))
}

export async function downloadBlobFiles(repo, commitSha, files, destDir, token = getToken(), pathPrefix = '') {
  void commitSha
  void pathPrefix
  rmSync(destDir, { recursive: true, force: true })
  mkdirSync(destDir, { recursive: true })
  // Fetch via Git Blobs API on api.github.com (raw.githubusercontent.com can be unreachable
  // in some networks). Content is addressed and verified by git blob SHA-1.
  await mapLimit(files, 8, async (entry) => {
    const data = await ghApi(repo, `/git/blobs/${entry.sha}`, token, { timeoutMs: 30_000 })
    const buf = Buffer.from(String(data.content).replace(/\s+/g, ''), 'base64')
    const actualSha = gitBlobSha1(buf)
    if (actualSha !== entry.sha) throw new Error(`Git blob SHA mismatch for ${entry.path}: got ${actualSha}, expected ${entry.sha}`)
    const dest = join(destDir, entry.path)
    if (!resolve(dest).startsWith(resolve(destDir) + '/')) throw new Error('Path traversal detected')
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, buf)
    if (entry.mode === '100755') chmodSync(dest, 0o755)
    else chmodSync(dest, 0o644)
  })
}

export function rmDirSafe(dir) {
  rmSync(dir, { recursive: true, force: true })
}

export function parseArgs(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const eq = a.indexOf('=')
      if (eq > 0) out[a.slice(2, eq)] = a.slice(eq + 1)
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) out[a.slice(2)] = argv[++i]
      else out[a.slice(2)] = true
    } else out._.push(a)
  }
  return out
}

export function nextPatchVersion(current, upstreamVersion, kind = 'sdk') {
  const cur = semverParts(current)
  const up = upstreamVersion ? semverParts(upstreamVersion) : null
  if (kind === 'skills' && up && cmpSemver(upstreamVersion, current) > 0) {
    return `${up[0]}.${up[1]}.${up[2]}`
  }
  return `${cur[0]}.${cur[1]}.${cur[2] + 1}`
}

function gitSha1Raw(headerAndBody) {
  return createHash('sha1').update(headerAndBody).digest()
}

function gitBlobSha1Raw(buf) {
  return gitSha1Raw(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf]))
}

/** Compute the exact Git tree SHA-1 of a directory tree (dirs sorted as name + '/'). */
export function gitTreeShaHexOfDir(dir) {
  const names = readdirSync(dir)
  const entries = names.map((name) => {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) {
      return { name, isDir: true, mode: '40000', sha: gitTreeShaHexOfDir(p) }
    }
    if (!st.isFile()) throw new Error(`Non-regular file in git tree check: ${p}`)
    const exec = (st.mode & 0o111) !== 0
    return { name, isDir: false, mode: exec ? '100755' : '100644', sha: gitBlobSha1Raw(readFileSync(p)) }
  })
  entries.sort((a, b) => {
    const ka = a.isDir ? `${a.name}/` : a.name
    const kb = b.isDir ? `${b.name}/` : b.name
    return ka < kb ? -1 : ka > kb ? 1 : 0
  })
  const parts = []
  for (const e of entries) {
    parts.push(Buffer.from(`${e.mode} ${e.name}\0`))
    parts.push(Buffer.from(e.sha, 'hex'))
  }
  const body = Buffer.concat(parts)
  return createHash('sha1').update(Buffer.concat([Buffer.from(`tree ${body.length}\0`), body])).digest('hex')
}

export { gitTreeShaHexOfDir as computeGitTreeSha }
