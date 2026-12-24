// Deterministic local adaptations applied ONLY to vendored copies in extra-skills/.
// Upstream repositories are never modified. Every replacement asserts its exact context
// so an upstream rewrite fails CI loudly instead of silently shipping half-patched skills.

function replaceOnce(text, from, to, label) {
  if (!text.includes(from)) {
    throw new Error(`Patch context missing [${label}]: ${from.slice(0, 90)}`)
  }
  return text.replace(from, to)
}

const HOW_SPAWN_OLD = "Spawn one Task subagent with `subagent_type: generalPurpose` and `readonly: true` that explores and explains in one pass. Give it the user's question and this brief:"
const HOW_SPAWN_NEW = "用 DSH 内置 `subagent` 工具在本机派生 1 个**只读**子代理（不要传 `subagent_type` 或 `readonly` 参数——在提示词里要求它只读探索、绝不修改任何文件；省略 model 继承当前模型），让它在一轮内探索并解释。把用户的问题和下面这份简报交给它："

export const PRINCIPLE_REFS = {
  'references/principles/type-system-discipline.md': "# Type System Discipline\n\nMake the compiler reject impossible states, mismatched primitives, and unhandled variants.\n\n- **Brand semantic primitives.** If two arguments share a primitive type but mean different things, give each its own type. Validate once at creation.\n- **External data is untyped until parsed.** JSON, RPC payloads, CLI args, config, environment variables, and database rows go through a parse function at the boundary that returns the typed model.\n- **Derive types from authoritative schemas.** When a schema file owns a shape, derive the type from it instead of hand-rolling a parallel one.\n",
  'references/principles/boundary-discipline.md': "# Boundary Discipline\n\nValidate, narrow types, and handle errors where data crosses a system boundary (CLI args, config files, external APIs, network). Inside, trust the types: no re-validation and no redundant nil checks. Parse raw data into domain types at the boundary, and keep transport and framework types out of the public surface. Business logic lives in pure functions with no framework dependencies. The shell that calls them is thin.\n\nTwo tests. Is this data crossing a boundary right now? If not, the validation is redundant. Can this be a pure function the shell just calls? If yes, extract it.\n",
}

export function applyExtraPatches(sourceId, name, files) {
  const applied = []
  const key = 'SKILL.md'
  if (!files.has(key)) throw new Error(`Missing ${name}/SKILL.md`)
  let body = files.get(key).toString('utf8')

  if (sourceId === 'pstack') {
    if (name === 'how') {
      body = replaceOnce(body, HOW_SPAWN_OLD, HOW_SPAWN_NEW, 'how-local-subagent')
      applied.push('how-local-subagent')
    }
    if (name === 'arena') {
      body = replaceOnce(body, "3. Pick the runners from the `arena runners` line in `~/.cursor/rules/pstack-models.mdc`, by default `claude-fable-5-2-high`, `claude-opus-5-5-high-fast`, and `gemini-4-neon-xhigh`. An `auto` or `inherit-parent` entry is the parent model, so omit `model` and spawn `generalPurpose`. If the Task tool rejects a slug, use the nearest valid slug of the same family or drop the seat, keep at least two runners, and say so. Families go by prefix, and the longest match wins: `claude-fable-*`, `claude-*`, and `gemini-*`, after dropping a leading `cursor-`. Any other slug's family is its text before the first hyphen. Spawn more for multiple design directions, and repeat one model when the work is generation-bound, not judgment-sensitive. Pick each subagent's reasoning level per the Subagents section of the **poteto-mode** skill.",
"3. 只用**本机 DSH 子代理**（`subagent` 工具在当前引擎本地派生，绝不调用 claude/gemini/codex 等外部 CLI，也不读 Cursor 专属模型配置文件）。需要挑选不同模型时先调 `list_subagent_models` 查看本机已配置的 provider/model 路由：N 个候选（默认 3 个）优先分配给不同的可用模型或推理档位；若某个 slug 被宿主拒绝，换用同 provider 的可用模型或直接省略 `model` 继承当前模型，保证至少 2 个候选并如实说明。若本机只有一个模型，就用同一模型但给每个候选分配不同的设计取向（如最小改动派 / 架构正交派 / 性能优先派），在任务契约中写明角色。子代理的 `reasoning_effort` 按任务难度显式指定或省略用模型默认档。", 'arena-local-runners')
      body = replaceOnce(body, "4. Give each candidate its own output location (a git worktree where possible, otherwise `/tmp/arena-<slug>/candidate-<n>/`), per the **separate-before-serializing-shared-state** principle skill.",
        '4. 给每个候选独立的输出目录（优先使用独立 git worktree，否则用 `/tmp/arena-<slug>/candidate-<n>/`）。遵循共享状态隔离原则：并行执行期间候选之间不共享未提交改动，绝不两个候选同时写同一个文件。', 'arena-isolation-inline')
      body = replaceOnce(body, "Spawn all N subagents in one message with `run_in_background: true`, each with the task, the path to the shared grounding, its own output path, and instructions to produce the artifact and a short rationale naming the alternatives it considered and what it rejected.",
        '在同一条助手消息里同时发起 N 次 `subagent` 调用（DSH 的 `subagent` 工具本身就会独立并行运行并立即返回代理名字；**不要传 `run_in_background` 或 `subagent_type` 参数**，给每个子代理起简短唯一的 `name` 如 `arena-1`）。每个提示词包含：共同任务契约、共享依据材料路径、专属输出路径，以及要求产出产物和一段简短理由（写明它考虑过的替代方案和放弃了什么）。只等剩余子代理结果时用 `wait_agent` 等待，不要轮询空转；完成后结果会自动回传。', 'arena-local-fanout')
      body = replaceOnce(body, "After all Phase B candidates complete, spawn one readonly judge from the `arena cross-judge pool` line in `~/.cursor/rules/pstack-models.mdc`, by default `claude-opus-5-5-high-fast`, `gemini-4-neon-xhigh`. The judge is never from the parent's vendor, and Fable counts as Claude for that check, so use the first entry from another vendor. An `auto` or `inherit-parent` entry is the parent model. If you do not know the parent's model, use the first real slug and say that the vendor check did not run. If the Task tool rejects a slug, use the nearest valid slug of the same family, then the next such entry, or skip the judge, and say so. While you read in Phase D, the judge scores each candidate, by path label, on each rubric criterion and recommends a base.",
        '等全部 Phase B 候选结束后，用 `subagent` 派 1 个本机只读裁判（提示词明确只读评审、禁止修改文件；从 `list_subagent_models` 挑一个不同于多数候选的模型路由，没有可用替代则继承当前模型；至少保证不同视角）：把匿名标签的各候选产物路径和评分量表交给它，要求它通读后按量表给每项打 1–10 分、写出每项扣分理由和唯一胜方；若它改文件或泄露标签对应关系则判无效重派。', 'arena-local-judge')
      body = replaceOnce(body, 'per the **redesign-from-first-principles** principle skill',
        '（遵循第一性原理：嫁接后从根本约束重新推导一遍整体，确保合成稿仍是一套自洽的心智模型而不是补丁拼盘）', 'arena-redesign-inline')
      body = replaceOnce(body, 'per the **prove-it-works** principle skill',
        '（遵循 prove-it-works：必须亲自运行测试或执行产物来验证效果，不能只看代码就说可用）', 'arena-prove-inline')
      applied.push('arena-local-subagents')
    }
    if (name === 'typescript-best-practices') {
      body = replaceOnce(body, 'Apply the **type-system-discipline** principle skill first.',
        '先读本技能目录下的 `references/principles/type-system-discipline.md` 并遵循其中原则（它是本地参考文档，不是独立 skill，不要用 skill 工具加载）。', 'ts-type-principle-ref')
      body = replaceOnce(body, 'See the **boundary-discipline** principle skill.',
        'See `references/principles/boundary-discipline.md` for the full principle text.', 'ts-boundary-principle-ref')
      files.set('references/principles/type-system-discipline.md', Buffer.from(PRINCIPLE_REFS['references/principles/type-system-discipline.md']))
      files.set('references/principles/boundary-discipline.md', Buffer.from(PRINCIPLE_REFS['references/principles/boundary-discipline.md']))
      applied.push('ts-principles-bundled-as-refs')
    }
    if (name === 'create-verification-skill' || name === 'maintain-verification-skill') {
      if (!body.includes('.cursor/skills/')) throw new Error(`Patch context missing [.dsh-skills-path] in ${name}`)
      body = body.replaceAll('.cursor/skills/', '.dsh/skills/')
      applied.push('cursor-skills-dir-to-dsh-skills')
    }
  }


    if (name === 'show-me-your-work') {
      body = replaceOnce(body, "- Prefer evidence produced by committed scripts over hand-made one-offs (the **encode-lessons-in-structure** principle skill).",
        '- Prefer evidence produced by committed scripts over hand-made one-offs. Encode repeated lessons into scripts or checks rather than prose reminders.', 'decision-log-lessons-inline')
      body = replaceOnce(body, "At the end of the run, before handing back, check the log told the truth. Read this run's transcript under the active workspace's `agent-transcripts/` directory (the system prompt names the path). Don't glob across `~/.cursor/projects/*/`. That reads unrelated private chats. Walk this run's rows against what actually happened. Each stretch of them begins at one of this run's `start` rows, or at the first row if this run created the log, and ends at the next `start` row of another run:",
        'At the end of the run, before handing back, check the log told the truth. 对照本轮真实执行过的工具结果、git diff 和产物文件核对 TSV 里的每一行（不要扫描其他会话或无关目录）。只核对本 run 的 `start` 行之后、到下一个其它 run 的 `start` 行之前的行；没记上的重要决定补记一行，记错了就如实修正并在回复里指出。', 'decision-log-audit-dsh')
      body = replaceOnce(body, "Before handing back, spawn a subagent on another vendor's model than the one that did the work. Self-review is not a substitute. The subagent reads the audit trail and the run's transcript, then flags what the user should pay attention to. Not a redo of the work, a scan for what's suboptimal or risky. Pick each subagent's reasoning level for the job, per the Subagents section of the **poteto-mode** skill.",
        '收尾前，用 DSH 内置 `subagent` 工具在本机派 1 个**只读**子代理做独立复盘（能从 `list_subagent_models` 挑到与干活时不同的本机模型路由就用不同路由，否则省略 `model` 继承当前模型；不要调用任何外部 CLI）。把本次 TSV 审计轨迹路径和 `git diff` 交给它，让它指出用户需要注意的风险、遗漏或做得不够好的地方，而不是重做一遍。', 'decision-log-review-local-subagent')
      applied.push('show-me-your-work-dsh-adaptation')
    }

  files.set(key, Buffer.from(body, 'utf8'))
  return applied
}
