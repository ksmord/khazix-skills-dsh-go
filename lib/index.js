import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSkillProvider } from './skills.js'
import { SKILLS, UPSTREAM } from './generated/skills-index.js'
import { createUiState, registerNativeUi, isSkillEnabled, loadDisabled } from './views.js'

export const name = 'dsh-khazix-skills'

/**
 * Cordis plugin entry. Runs on the DSH engine host; dsh-go native UI handlers only
 * attach when the bridge (`ctx.dshGo`) is present, and skills only register where
 * `ctx.skills` is available — so Web/desktop hosts also get all 7 skills cleanly.
 */
export function apply(ctx, options = {}) {
  const pluginRoot = dirname(dirname(fileURLToPath(import.meta.url)))
  const skillsRoot = join(pluginRoot, 'skills')
  const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
  const cacheDir = join(dshHome, 'dsh-khazix-skills', 'cache')

  const state = createUiState({
    skillsRoot,
    skills: SKILLS,
    upstream: UPSTREAM,
    cacheDir,
    adapters: options && typeof options === 'object' ? options : {},
  })

  ctx.inject(['skills'], (sctx) => {
    const provider = createSkillProvider({
      skillsRoot,
      skills: SKILLS,
      isEnabled: (skillName) => isSkillEnabled(state, skillName),
    })
    const dispose = sctx.skills.registerProvider((control) => {
      state.skillsControl = control
      return provider
    })
    sctx.on('dispose', () => {
      try { dispose() } catch { /* already disposed */ }
    })
  })

  ctx.inject(['dshGo'], (gctx) => {
    registerNativeUi(gctx, state)
    loadDisabled(state).then(() => {
      try { gctx.dshGo.refresh('hub') } catch { /* bridge restarting */ }
    })
  })
}
