---
name: arena
description: "Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it. Use for /arena, 'arena this', 'throw it in the arena', or when one attempt at a non-trivial artifact would lock in the wrong shape."
disable-model-invocation: true
---

# Arena

Open a todolist with one entry per phase (Frame, Fan out, Cross-judge, Pick, Graft, Verify) before launching anything.

## Phase A: Frame

Every candidate gets the same prompt, so the prompt is the contract.

1. State the artifact each candidate is producing.
2. Derive the rubric, 3-6 concrete gradeable criteria for what success looks like on *this* task. It is the picker's tool in Phase D. Candidates only see the task.
3. 只用**本机 DSH 子代理**（`subagent` 工具在当前引擎本地派生，绝不调用 claude/gemini/codex 等外部 CLI，也不读 Cursor 专属模型配置文件）。需要挑选不同模型时先调 `list_subagent_models` 查看本机已配置的 provider/model 路由：N 个候选（默认 3 个）优先分配给不同的可用模型或推理档位；若某个 slug 被宿主拒绝，换用同 provider 的可用模型或直接省略 `model` 继承当前模型，保证至少 2 个候选并如实说明。若本机只有一个模型，就用同一模型但给每个候选分配不同的设计取向（如最小改动派 / 架构正交派 / 性能优先派），在任务契约中写明角色。子代理的 `reasoning_effort` 按任务难度显式指定或省略用模型默认档。
4. 给每个候选独立的输出目录（优先使用独立 git worktree，否则用 `/tmp/arena-<slug>/candidate-<n>/`）。遵循共享状态隔离原则：并行执行期间候选之间不共享未提交改动，绝不两个候选同时写同一个文件。

## Phase B: Fan out

在同一条助手消息里同时发起 N 次 `subagent` 调用（DSH 的 `subagent` 工具本身就会独立并行运行并立即返回代理名字；**不要传 `run_in_background` 或 `subagent_type` 参数**，给每个子代理起简短唯一的 `name` 如 `arena-1`）。每个提示词包含：共同任务契约、共享依据材料路径、专属输出路径，以及要求产出产物和一段简短理由（写明它考虑过的替代方案和放弃了什么）。只等剩余子代理结果时用 `wait_agent` 等待，不要轮询空转；完成后结果会自动回传。

If a candidate produces no output, proceed with N-1 and note the dropout.

## Phase C: Cross-judge

等全部 Phase B 候选结束后，用 `subagent` 派 1 个本机只读裁判（提示词明确只读评审、禁止修改文件；从 `list_subagent_models` 挑一个不同于多数候选的模型路由，没有可用替代则继承当前模型；至少保证不同视角）：把匿名标签的各候选产物路径和评分量表交给它，要求它通读后按量表给每项打 1–10 分、写出每项扣分理由和唯一胜方；若它改文件或泄露标签对应关系则判无效重派。

## Phase D: Pick a base

Read every candidate end to end before picking. Score each against the rubric criterion by criterion, not on holistic feel, and compare with the cross-judge when Phase C ran one. Agreement on the base confirms the pick. Disagreement means one of you is biased or the rubric was ambiguous. Read both rationales before deciding.

Pick the base a future maintainer can extend most easily without breaking invariants. When two feel tied, prefer the cleaner boundary or smaller API, per the Laziness Protocol.

## Phase E: Graft

Walk each losing candidate once more for what is worth porting into the base, usually one or two things per candidate, not most of it. Fold each graft in by hand, （遵循第一性原理：嫁接后从根本约束重新推导一遍整体，确保合成稿仍是一套自洽的心智模型而不是补丁拼盘）, so the result stays coherent under one mental model. Don't paste mechanically.

If the candidates converge on one shape, that is strong agreement. Note it and ship the consensus shape. No graft is needed. If they wildly diverge, Phase A was under-specified. Reframe and re-run rather than averaging the divergence.

## Phase F: Verify

Verify the synthesized artifact like any other output, （遵循 prove-it-works：必须亲自运行测试或执行产物来验证效果，不能只看代码就说可用）. If verification finds a problem the arena missed, either Phase A was wrong (re-frame and re-run) or a candidate caught it and you missed the graft (go back to Phase E). Don't paper over it.

## Outputs

One synthesized artifact, with a short synthesis note alongside naming the base and why, the cross-judge's verdict or that Phase C skipped the judge, each graft with its source candidate, what was rejected and why, any convergence or dropouts, and the verification result.
