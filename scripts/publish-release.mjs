import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { ROOT, getToken } from './lib/util.mjs'
import { packRelease } from './pack-release.mjs'

async function api(url, token, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const h = {
    Authorization: `Bearer ${token}`,
    'User-Agent': 'dsh-khazix-skills-release',
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...headers,
  }
  if (body !== undefined && !raw) h['Content-Type'] = 'application/json'
  const res = await fetch(url, { method, headers: h, body: body !== undefined && !raw ? JSON.stringify(body) : body, signal: AbortSignal.timeout(120_000) })
  if (res.status === 404) return { status: 404, data: null }
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { data = text }
  if (!res.ok) throw new Error(`${method} ${url} -> HTTP ${res.status}: ${text.slice(0, 300)}`)
  return { status: res.status, data }
}

export async function publishRelease({ repo = process.env.GITHUB_REPOSITORY || 'ksmord/khazix-skills-dsh-go', token = getToken() } = {}) {
  if (!token) throw new Error('GITHUB_TOKEN / GH_TOKEN is required to publish a release')
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const version = pkg.version
  const tag = `v${version}`
  const packed = packRelease()

  let target = process.env.RELEASE_COMMIT || ''
  if (!target) target = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()

  const extraNotes = []
  if (process.env.SUMMARY_FILES) {
    for (const f of process.env.SUMMARY_FILES.split(',')) {
      const p = f.trim()
      if (p && existsSync(p)) {
        const t = readFileSync(p, 'utf8').trim()
        if (t) extraNotes.push(t)
      }
    }
  }

  const sha256Text = readFileSync(packed.sha256SumsPath, 'utf8').trim()
  const notes = [
    `## dsh-khazix-skills ${tag}`,
    '',
    ...(extraNotes.length ? extraNotes : ['Khazix Skills dsh-go 插件版本更新。']),
    '',
    '### 安装（dsh-go / DSH）',
    '',
    '```sh',
    `dsh plugin --profile web add https://github.com/${repo}/releases/download/${tag}/dsh-khazix-skills.tgz`,
    '```',
    '',
    '或直接从仓库源码安装：`dsh plugin --profile web add git+https://github.com/' + repo + '.git`（本地目录也可 `dsh plugin --profile web add <目录>`）。装完即生效。',
    '',
    '### 校验（SHA256SUMS）',
    '',
    '```text',
    sha256Text,
    '```',
    '',
    '上游来源：Khazix Skills（技能目录原样打包）与 `@dsh-go/plugin-kit`（vendored 官方 SDK）。许可均为 MIT。',
    '',
  ].join('\n')

  const apiBase = `https://api.github.com/repos/${repo}`
  let release = (await api(`${apiBase}/releases/tags/${encodeURIComponent(tag)}`, token)).data
  if (!release) {
    release = (await api(`${apiBase}/releases`, token, {
      method: 'POST',
      body: { tag_name: tag, target_commitish: target, name: tag, body: notes, draft: false, prerelease: false },
    })).data
    console.log(`created release ${tag}`)
  } else {
    const mergedBody = release.body && release.body.includes('dsh-khazix-skills') && process.env.APPEND_NOTES === '1'
      ? `${release.body}\n\n---\n\n${notes}`
      : notes
    release = (await api(`${apiBase}/releases/${release.id}`, token, {
      method: 'PATCH',
      body: { name: tag, body: mergedBody },
    })).data
    console.log(`updating existing release ${tag} (id ${release.id})`)
  }

  const existingAssets = (await api(`${apiBase}/releases/${release.id}/assets?per_page=100`, token)).data ?? []
  const files = [packed.versioned, packed.stable, packed.sha256SumsPath]
  for (const fullPath of files) {
    const name = fullPath.split('/').pop()
    for (const old of existingAssets.filter((a) => a.name === name)) {
      await api(`${apiBase}/releases/assets/${old.id}`, token, { method: 'DELETE' })
    }
    const buf = readFileSync(fullPath)
    const uploadUrl = `${release.upload_url.split('{')[0]}?name=${encodeURIComponent(name)}`
    await api(uploadUrl, token, {
      method: 'POST',
      raw: true,
      body: buf,
      headers: { 'Content-Type': name.endsWith('.tgz') ? 'application/gzip' : 'text/plain' },
    })
    console.log(`uploaded asset ${name} (${buf.length} bytes)`)
  }
  console.log(`Release ready: ${release.html_url}`)
  return { html_url: release.html_url, tag }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  publishRelease().catch((err) => {
    console.error(err?.stack || err)
    process.exit(1)
  })
}
