import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

export const PROVIDER_NAME = 'khazix-skills'
export const SKILL_SOURCE = 'bundled'
export const SKILL_RANK = 600
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * Minimal frontmatter parser covering the YAML shapes used by upstream SKILL.md:
 * plain scalars, quoted scalars, and | / |- / > / >- block scalars. Nested maps
 * (metadata, etc.) are skipped.
 */
export function parseFrontmatter(raw) {
  const text = String(raw).replace(/^﻿/, '').replace(/\r\n/g, '\n')
  if (!text.startsWith('---\n')) throw new Error('SKILL.md missing opening frontmatter')
  const end = text.indexOf('\n---', 4)
  if (end < 0) throw new Error('SKILL.md missing closing frontmatter')
  const lines = text.slice(4, end).split('\n')
  const meta = {}
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line)
    if (!m) continue
    const [, key, restRaw] = m
    const rest = restRaw.trim()
    if (rest === '' || rest === '|' || rest === '|-' || rest === '>' || rest === '>-' || rest === '|+' || rest === '>+') {
      if (rest === '') {
        let j = i + 1
        while (j < lines.length && !lines[j].trim()) j++
        if (j < lines.length && /^\s/.test(lines[j])) {
          while (i + 1 < lines.length && (!lines[i + 1].trim() || /^\s/.test(lines[i + 1]))) i++
        }
        meta[key] = ''
        continue
      }
      const block = []
      while (i + 1 < lines.length && (/^\s+/.test(lines[i + 1]) || !lines[i + 1].trim())) {
        i++
        block.push(lines[i])
      }
      meta[key] = rest.startsWith('|')
        ? block.map((l) => l.replace(/^\s{2}/, '')).join('\n').trim()
        : block.map((l) => l.trim()).filter(Boolean).join(' ')
      continue
    }
    let value = rest
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    meta[key] = value
  }
  const body = text.slice(end + 4).replace(/^\n+/, '')
  return { meta, body }
}

export function skillPaths(skillsRoot, name) {
  if (!SKILL_NAME_RE.test(name)) throw new Error(`invalid skill name: ${name}`)
  const skillDir = resolve(skillsRoot, name)
  const root = resolve(skillsRoot)
  if (!skillDir.startsWith(root + '/') && skillDir !== root) throw new Error('skill path escapes root')
  return { skillDir, skillFile: join(skillDir, 'SKILL.md') }
}

export function skillPathsForEntry(pluginRoot, entry) {
  if (!SKILL_NAME_RE.test(entry.name)) throw new Error(`invalid skill name: ${entry.name}`)
  const root = resolve(pluginRoot)
  const skillDir = entry.relDir ? resolve(root, entry.relDir) : skillPaths(join(root, 'skills'), entry.name).skillDir
  if (!skillDir.startsWith(root + '/')) throw new Error('skill path escapes plugin root')
  return { skillDir, skillFile: join(skillDir, 'SKILL.md') }
}

function invocationOf(entry) {
  return {
    modelInvocable: entry.modelInvocable !== false,
    userInvocable: entry.userInvocable !== false,
  }
}

export function createSkillProvider({ pluginRoot, skills, isEnabled = () => true }) {
  const byName = new Map(skills.map((s) => [s.name, s]))
  return {
    name: PROVIDER_NAME,
    async list() {
      return skills
        .filter((entry) => isEnabled(entry.name))
        .map((entry) => {
          const { skillDir, skillFile } = skillPathsForEntry(pluginRoot, entry)
          return {
            name: entry.name,
            description: entry.description,
            invocation: invocationOf(entry),
            source: SKILL_SOURCE,
            provider: PROVIDER_NAME,
            rank: SKILL_RANK,
            path: skillFile,
            resourceBase: { kind: 'directory', path: skillDir },
          }
        })
    },
    async get(candidate) {
      const name = candidate?.name
      if (!byName.has(name) || !isEnabled(name)) return undefined
      const entry = byName.get(name)
      const { skillDir, skillFile } = skillPathsForEntry(pluginRoot, entry)
      const raw = await readFile(skillFile, 'utf8')
      const { body } = parseFrontmatter(raw)
      const content = body.trimEnd().replaceAll('<本文件所在目录>', skillDir) + '\n'
      return {
        name,
        description: entry.description,
        invocation: invocationOf(entry),
        source: SKILL_SOURCE,
        provider: PROVIDER_NAME,
        path: skillFile,
        resourceBase: { kind: 'directory', path: skillDir },
        content,
      }
    },
  }
}
