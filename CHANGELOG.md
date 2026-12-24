# Changelog

## 1.5.0 (curated multi-source release)

- Audit Khazix Skills (7), Ponytail (7) and pstack (60 + 3 Slack bot skills): curate to 25 non-overlapping skills (6 Khazix + 5 Ponytail + 14 pstack) with full rationale in `docs/SKILL-AUDIT.md` and `curated.json`.
- Exclude `agent-cast` from registration (external AI CLI orchestration conflicts with local-subagent preference); delete `lib/cast.js` external runner; replace native `cast` panel and `cast-review` menu action with local-subagent `subagents` panel and `subagent-review` action.
- Add `scripts/sync-extra.mjs` and `scripts/lib/extra-patches.mjs` to auto-sync curated skills from `DietrichGebert/ponytail` and `cursor/plugins` (`pstack/skills`) with Git blob/tree SHA verification and exact-context DSH adaptation patches.
- Generalize `SkillProvider` and generated index for multi-root (`skills/` and `extra-skills/`) skill resolution, per-skill invocation policies and non-overlapping description overrides.
- Add unified version bump across all upstreams (at most one bump per sync run) and extend patch security allowlist for `extra-skills/` while keeping `curated.json` and scripts protected.

## 1.4.3 (initial dsh-go release)

- Package all 7 upstream skills (`agent-cast`, `leader`, `storage-analyzer`, `aihot`, `neat-freak`, `hv-analysis`, `khazix-writer`) from Khazix Skills `v1.4.3` as byte-exact upstream skill directories registered through DSH `ctx.skills.registerProvider`.
- Add dsh-go native UI: 2 composer capsules, 2 message actions, 1 strip, 2 composer tools, 2 session actions, and 4 native panels (`hub`, `aihot`, `storage`, `cast`) built with `@dsh-go/plugin-kit`.
- Vendor `@dsh-go/plugin-kit` from `ccch1mneyyy/dsh-Go` `sdk/plugin-kit` with Git tree SHA locking.
- Add automated GitHub Actions for CI, daily upstream skill sync, plugin-kit SDK sync, and GitHub Release `.tgz` publishing with SHA256 checksums.
