# dsh-khazix-skills — Curated Skill Pack for dsh-go

[中文](./README.md) · English

A native [dsh-go](https://github.com/ccch1mneyyy/dsh-Go) plugin combining three MIT-licensed skill libraries, carefully deduplicated into **25 non-overlapping skills** that run exclusively with **local DSH subagents and local tools** — plus native phone panels and automated upstream & SDK syncing.

## Sources & curation

| Source | Version | Candidates | Bundled | Excluded |
|---|---|---:|---:|---:|
| [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills) | `v1.4.3` | 7 | 6 | 1 (`agent-cast` removed: external CLI multi-agent conflicts with local-only subagent use) |
| [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | `5.3.3` (skills tree) | 7 | 5 | 2 |
| [cursor/plugins · pstack](https://github.com/cursor/plugins/tree/main/pstack) | `0.15.51` | 60 skills + 3 Slack bot skills | 14 | 49 |

Full comparison matrix, every excluded skill name and conflict rationale: [docs/SKILL-AUDIT.md](./docs/SKILL-AUDIT.md) (Chinese).

### Key choices

- **Local subagents only**: `agent-cast` is not registered. `arena`, `how` and `show-me-your-work` are adapted from Cursor `Task`/`run_in_background` and external `claude`/`gemini` CLI runners to DSH's built-in `subagent` tool with the user's configured model routes. No external AI CLIs or model reconfiguration are required.
- **Broken cross-references closed locally**: 24 `principle-*` micro-skills are not registered (context pollution). The two principles referenced by `typescript-best-practices` are bundled as local files under `references/principles/`. `create-verification-skill` and `maintain-verification-skill` write project skills into DSH-native `.dsh/skills/` instead of `.cursor/skills/`.
- **Noisy Cursor skills filtered out**: `poteto-mode` umbrella mode, `pstack-models.mdc` model slug rules, Slack bot `automations/` workflows, heavy TLA+/Lean `statechart` toolchain (~500 script files + external JDK/Lean), micro-restatement prompts and overlapping diff-review skills are all excluded.

## Install / Upgrade

```sh
# Install latest release tarball
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/latest/download/dsh-khazix-skills.tgz

# Or from git
dsh plugin --profile web add git+https://github.com/ksmord/khazix-skills-dsh-go.git

# Remove
dsh plugin --profile web remove dsh-khazix-skills
```

## Native dsh-go UI

- **Capsules (2)**: Open Skill Hub, turn draft idea into a `leader` goal brief.
- **Message actions (2)**: Khazix-style polish (`khazix-writer`), local subagent code review (`subagent` + `ponytail-review`).
- **4 native panels**: `hub` (all 25 skills, per-skill enable/disable persisted via bridge KV storage), `aihot` (live AIHOT feeds), `storage` (read-only disk scan + AI grading prompt), `subagents` (local subagent workflows only).

## Automatic upgrades

GitHub Actions (`sync.yml`, daily cron + manual) syncs all three skill repositories and the vendored `@dsh-go/plugin-kit` SDK:
- Only non-excluded skills are fetched (blob SHA-1 verified, upstream git tree SHA verified before patching).
- Deterministic local adaptation patches assert exact context strings; if upstream rewrites a target sentence, the patch throws and CI opens an issue instead of shipping a half-patched skill.
- `curated.json`, workflows, scripts and runtime code are outside the auto-patch allowlist.
- Version is bumped at most once per sync run when packaged skills or SDK files actually changed.

## Licenses

MIT — see `LICENSE` and `NOTICE`. Upstream licenses mirrored in `upstream/LICENSE`, `licenses/ponytail-LICENSE.txt`, `licenses/pstack-LICENSE.txt`, `skills/aihot/LICENSE` and `vendor/plugin-kit/LICENSE`.
