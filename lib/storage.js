import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { statfsSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export function quickDiskStat(path = '/') {
  try {
    const s = statfsSync(path)
    const total = s.blocks * s.bsize
    const avail = s.bavail * s.bsize
    if (!total) return null
    const usedPercent = Math.max(0, Math.min(100, Math.round(((total - avail) / total) * 100)))
    return { usedPercent, freeGiB: +(avail / 1024 ** 3).toFixed(1), totalGiB: +(total / 1024 ** 3).toFixed(1) }
  } catch {
    return null
  }
}

export function summarizeScan(data) {
  const out = { groupCount: 0, itemCount: 0, topItems: [], diskText: '', platform: data?.platform ?? '' }
  const disks = Array.isArray(data?.disks) ? data.disks : []
  if (disks.length) {
    out.diskText = disks
      .slice(0, 3)
      .map((d) => `${d.name ?? d.mount ?? d.target ?? '磁盘'}：可用 ${d.free ?? d.avail ?? '?'} / 共 ${d.total ?? '?'}`)
      .join('；')
  }
  const groups = data?.groups && typeof data.groups === 'object' ? Object.entries(data.groups) : []
  out.groupCount = groups.length
  const all = []
  for (const [, list] of groups) {
    if (!Array.isArray(list)) continue
    out.itemCount += list.length
    for (const item of list) {
      if (item && typeof item === 'object' && (item.path || item.name)) {
        all.push({
          name: String(item.name ?? item.path).slice(0, 60),
          path: String(item.path ?? '').slice(0, 200),
          size_h: String(item.size_h ?? item.size ?? '').slice(0, 30),
          size_kb: Number(item.size_kb) || 0,
        })
      }
    }
  }
  all.sort((a, b) => b.size_kb - a.size_kb)
  out.topItems = all.slice(0, 8)
  return out
}

export function scanPromptForResult(summary, jsonPath) {
  const top = summary.topItems
    .slice(0, 5)
    .map((i) => `${i.size_h} ${i.name}（${i.path}）`)
    .join('；')
  return [
    '请加载并遵循 storage-analyzer 技能，基于刚完成的只读扫描结果做三色分级和清理建议（🟢可自动清理 / 🟡需人工判断 / 🔴谨慎清理），并生成可打开的 HTML 报告。',
    `扫描原始 JSON 路径：${jsonPath}（请用 python3 读取解析，不要凭猜数字）`,
    `本次概况：${summary.itemCount} 个目录项 / ${summary.groupCount} 组；较大项示例：${top || '见 JSON'}`,
    '全程先保持只读分析；任何清理动作先列清单给我确认。',
  ].join('\n').slice(0, 1900)
}

export async function runStorageScan({ skillDir, cacheDir, signal, execImpl, timeoutMs = 48_000 } = {}) {
  const script = join(skillDir, 'scripts', 'scan.py')
  const exec = execImpl
  let stdout
  if (exec) {
    const r = await exec('python3', [script], { cwd: skillDir, timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, signal })
    stdout = typeof r === 'string' ? r : r.stdout
  } else {
    const r = await execFileAsync('python3', [script], { cwd: skillDir, timeout: timeoutMs, maxBuffer: 32 * 1024 * 1024, signal })
    stdout = r.stdout
  }
  let data
  try {
    data = JSON.parse(stdout)
  } catch {
    const start = stdout.indexOf('{')
    if (start < 0) throw new Error('scan.py 未输出有效 JSON')
    data = JSON.parse(stdout.slice(start))
  }
  if (data?.error) throw new Error(`scan.py 报错：${data.error}`)
  const summary = summarizeScan(data)
  let jsonPath = ''
  if (cacheDir) {
    await mkdir(cacheDir, { recursive: true })
    jsonPath = join(cacheDir, 'storage-scan-latest.json')
    await writeFile(jsonPath, JSON.stringify(data), { mode: 0o600 })
  }
  return { data, summary, jsonPath }
}
