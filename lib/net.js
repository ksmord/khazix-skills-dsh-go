const UA = 'aihot-skill/2.0.0 (+https://aihot.news/aihot-skill/) dsh-khazix-skills'

export const AIHOT_KINDS = {
  latest: { label: '24 小时重点', path: '/api/v1/agent/latest' },
  daily: { label: 'AI 日报', path: '/api/v1/agent/daily' },
  hot: { label: '当前最热', path: '/api/v1/agent/hot' },
  week: { label: '最近 7 天', path: '/api/v1/agent/latest?window=7d' },
}

export function combineSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

export async function fetchAihot(kind = 'latest', { signal, fetchImpl, timeoutMs = 22_000 } = {}) {
  const spec = AIHOT_KINDS[kind] ?? AIHOT_KINDS.latest
  const impl = fetchImpl ?? globalThis.fetch
  if (typeof impl !== 'function') throw new Error('当前运行时不支持 fetch')
  const res = await impl(`https://aihot.news${spec.path}`, {
    method: 'GET',
    redirect: 'follow',
    signal: combineSignal(signal, timeoutMs),
    headers: {
      'User-Agent': UA,
      Accept: 'text/markdown, text/plain, application/json;q=0.9, */*;q=0.8',
      'Accept-Encoding': 'gzip, deflate',
    },
  })
  if (!res.ok) {
    throw new Error(`AIHOT 请求失败：HTTP ${res.status}`)
  }
  const raw = (await res.text()).trim()
  if (!raw) throw new Error('AIHOT 返回了空内容')
  // Some deployments wrap payloads in JSON; unwrap common markdown/text fields.
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw)
      const body = parsed.markdown ?? parsed.content ?? parsed.text ?? parsed.data?.markdown ?? parsed.data
      if (typeof body === 'string' && body.trim()) return body.trim()
    } catch {
      // fall through to raw text
    }
  }
  return raw
}

export function clipMarkdown(text, maxChars) {
  const s = String(text ?? '').trim()
  if (s.length <= maxChars) return s
  const cut = s.slice(0, maxChars)
  const lastNewline = cut.lastIndexOf('\n')
  return `${cut.slice(0, lastNewline > maxChars * 0.6 ? lastNewline : cut.length).trimEnd()}\n…（已截断预览，可点「复制全文」或「插入输入框」获取完整内容）`
}
