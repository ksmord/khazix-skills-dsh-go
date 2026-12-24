# Changelog

## 1.4.3 (initial dsh-go release)

- Package all 7 upstream skills (`agent-cast`, `leader`, `storage-analyzer`, `aihot`, `neat-freak`, `hv-analysis`, `khazix-writer`) from Khazix Skills `v1.4.3` as byte-exact upstream skill directories registered through DSH `ctx.skills.registerProvider`.
- Add dsh-go native UI: 2 composer capsules, 2 message actions, 1 strip, 2 composer tools, 2 session actions, and 4 native panels (`hub`, `aihot`, `storage`, `cast`) built with `@dsh-go/plugin-kit`.
- Vendor `@dsh-go/plugin-kit` from `ccch1mneyyy/dsh-Go` `sdk/plugin-kit` with Git tree SHA locking.
- Add automated GitHub Actions for CI, daily upstream skill sync, plugin-kit SDK sync, and GitHub Release `.tgz` publishing with SHA256 checksums.
