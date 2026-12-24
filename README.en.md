# dsh-khazix-skills — Khazix Skills for dsh-go

[中文](./README.md) · English

A native [dsh-go](https://github.com/ccch1mneyyy/dsh-Go) plugin packaging all 7 Agent Skills from [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills), with automatic tracking of both upstream sources.

## Highlights

- **All 7 skills registered with DSH**: `agent-cast`, `leader`, `storage-analyzer`, `aihot`, `neat-freak`, `hv-analysis`, `khazix-writer` via `ctx.skills.registerProvider` and `resourceBase` directory resolution. Upstream files are synced byte-for-byte (Git tree SHA verified); `aihot` stays an untouched official mirror.
- **Native phone UI (`dshGo` v1)**: 2 composer capsules, 2 message menu actions, 1 status strip, 2 plus-panel tools, 2 session info actions and 4 native panels:
  - **Skill Hub** (`hub`): version badge, per-skill starter prompts, persistent enable/disable toggles backed by `ctx.dshGo.storage` + provider `invalidate()`.
  - **AI HOT** (`aihot`): live `aihot.news` fetch (24h, daily, hot, 7d) via deferred `pending` effects, preview + copy + insert into composer.
  - **Storage** (`storage`): read-only `scan.py` execution with live summary patch and one-tap AI grading prompt. Never deletes files.
  - **Agent Cast** (`cast`): inspect/detect local AI CLIs (`cast.py show`/`setup`) and 5 scene launchers.
- **Zero npm runtime dependencies**: imports builders from the bundled `vendor/plugin-kit/lib`. Works on pure DSH Web/desktop hosts too (skills load; native phone UI attaches only when `ctx.dshGo` exists).

## Install

```sh
# Latest GitHub Release tarball
dsh plugin --profile web add https://github.com/ksmord/khazix-skills-dsh-go/releases/latest/download/dsh-khazix-skills.tgz

# Or straight from this repository
dsh plugin --profile web add github:ksmord/khazix-skills-dsh-go

# Or local checkout
dsh plugin --profile web add /path/to/khazix-skills-dsh-go
```

Remove with `dsh plugin --profile web remove dsh-khazix-skills`.

## Upstream & SDK auto-upgrade

GitHub Actions (`sync.yml`) runs daily and on demand:
1. Resolves `KKKKhazix/khazix-skills` commits and downloads skill directories with Git blob SHA-1 verification, keeping `skills/` byte-identical to upstream git trees.
2. Checks `ccch1mneyyy/dsh-Go` commits touching `sdk/plugin-kit` (the official `@dsh-go/plugin-kit` is not on npm), verifies the staged directory's exact Git tree SHA-1, and refuses automatic merges if the bridge protocol major changes.
3. Runs tests, upstream structural checks and the official `check.mjs --load` in a **read-only token** job. A separate **`contents: write`** job applies only allowlisted diffs (`skills/`, `vendor/plugin-kit/`, `upstream/`, `lib/generated/`, `package.json`) and never executes scripts from the patch, then packs `.tgz` and publishes the GitHub Release with `SHA256SUMS`.

## License

MIT — see `LICENSE` and `NOTICE`. Upstream copyrights remain with Khazix Skills contributors, AIHOT, and DSH-TUI / ccch1mneyyy.
