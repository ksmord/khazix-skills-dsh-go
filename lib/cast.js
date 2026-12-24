import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export async function runCast({ skillDir, args = ['show'], signal, execImpl, timeoutMs = 45_000 } = {}) {
  const script = `${skillDir}/cast.py`
  const exec = execImpl
  const opts = {
    cwd: skillDir,
    timeout: timeoutMs,
    maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    signal,
  }
  try {
    if (exec) {
      const r = await exec('python3', [script, ...args], opts)
      return { ok: true, code: 0, output: String(typeof r === 'string' ? r : r.stdout ?? '').trim() }
    }
    const r = await execFileAsync('python3', [script, ...args], opts)
    return { ok: true, code: 0, output: String(r.stdout ?? '').trim() }
  } catch (err) {
    const code = typeof err?.code === 'number' ? err.code : undefined
    const combined = [err?.stdout, err?.stderr, err?.message].filter(Boolean).join('\n').trim()
    const msg = err?.killed || err?.name === 'AbortError'
      ? 'cast.py 执行超时或被取消（可在对话里用 agent-cast 技能继续）'
      : combined.slice(0, 1800) || String(err)
    return { ok: false, code, output: msg }
  }
}
