# Advanced reference

Full details for [Agent Session Closeout & Handoff](../../README.md): installer options, exit codes, the DSH plugin, the worktree scanner, requirements, layout, tests and migration history.

## Installer options

`install.sh` uses `--flag`; `install.ps1` uses `-Flag`. Both accept:

| Option | Values | Description |
|---|---|---|
| `--target` / `-Target` | `codex` \| `agents` \| `both` \| `PATH` | Destination. `codex` → `~/.codex/skills`, `agents` → `~/.agents/skills`, `both` → both (default), or any custom directory |
| `--copy` / `-Copy` | — | Copy skill directories (default; works everywhere) |
| `--link` / `-Link` | — | Link skill directories so `git pull` updates installs (symlink, or junction on Windows) |
| `--skills` / `-Skills` | `a,b,c` | Install only named skills (default: all) |
| `--dry-run` / `-DryRun` | — | Print planned actions without touching disk |
| `--force` / `-Force` | — | Replace an existing **unmanaged** directory with the same name |
| `--uninstall` / `-Uninstall` | — | Remove only skills this repo installed |
| `--mode` / `-Mode` | `copy` \| `link` | Equivalent to `--copy` / `--link` |

```bash
./install.sh --target codex --link
./install.sh --skills session-wrap,worktree-closeout
./install.sh --dry-run
./install.sh --uninstall
```

```powershell
.\install.ps1 -Target codex -Link
.\install.ps1 -Skills session-wrap,worktree-closeout -DryRun
.\install.ps1 -Uninstall
```

**Exit codes** (shared): `0` success / idempotent re-run; `1` I/O, permission, or post-install verification failure; `2` invalid arguments; `3` one or more unmanaged conflicts were skipped (re-run with `-Force`). PowerShell parameter-binding errors (for example `-Mode invalid`) exit `1` before the script runs; unknown skill names are validated in-script and exit `2`.

**Manual install:** copy any `skills/<name>` directory into `~/.codex/skills/<name>` or `~/.agents/skills/<name>`. Nothing else is required — skills are self-contained.

## DSH (DeepSeek Harness) plugin

The skill kit is the main product. For DSH 0.3.x there is an optional thin npm wrapper at
[`packages/dsh-plugin`](../../packages/dsh-plugin): it exposes three **read-only** tools
(`worktree_closeout_scan`, `closeout_skills_list`, `closeout_skill_read`) and lazily serves the five bundled
skills through DSH's SkillProvider, without injecting skill text into prompts.

```bash
cd packages/dsh-plugin
pnpm install --ignore-workspace
pnpm pack
dsh plugin --profile desktop add ./agent-session-closeout-dsh-0.1.0.tgz
```

Then add `agent-session-closeout-dsh` to `dsh.profile.bundles` in
`~/.dsh/profiles/desktop/package.json` (or enable it in the DSH UI) and restart DSH. The package also ships a
DSH Standard v0.15 manifest (`dsh-plugin.json`, `facets.host`, `catalogs/closeout-tools.json`) plus a Cordis
bundle patch (`cordis.patch.yml`). See [`packages/dsh-plugin/README.md`](../../packages/dsh-plugin/README.md) for
configuration, tool summary, security boundaries and smoke verification (full tool schemas live in
`catalogs/closeout-tools.json`).

## Worktree scanner

`skills/worktree-closeout/scripts/scan_closeout.py` is standard-library Python (3.9+) and read-only:

```bash
python -X utf8 ~/.codex/skills/worktree-closeout/scripts/scan_closeout.py \
  --date 2026-12-22 --scope repo --repo /absolute/path/to/repo
```

- `--scope repo` scans the given repository; `--scope all` scans every repository touched by that day's sessions.
- Inputs: git state (`worktree list`, branch tracking, dirty files), plus Codex session transcripts under `${CODEX_HOME:-~/.codex}/sessions/<YYYY>/<MM>/<DD>`.
- Output: a Markdown artifact at `${CODEX_HOME:-~/.codex}/closeout/<date>/<repo-or-all-repos>-worktree-closeout.md`, classified into `safe_prune`, `ready_to_merge`, `blocked`, and `orphaned`, with a recommended order and prompt blocks.
- It prefers `$CODEX_HOME` if set, otherwise `~/.codex`.

## Requirements

- An agent that loads `SKILL.md` skills (Codex, Claude Code, …).
- `install.sh`: bash 3.2+ (`install.ps1`: Windows PowerShell 5.1+ or PowerShell 7+).
- Python 3.9+ for the `worktree-closeout` scanner. No third-party packages.
- Optional DSH plugin: DSH 0.3.x with Node 20+.
- Optional, only to regenerate the demo GIF: Pillow (`python scripts/generate_demo_gif.py`).

## Repository layout

```text
.
├── install.sh                  # POSIX installer (macOS, Linux, Git Bash, WSL)
├── install.ps1                 # Windows PowerShell installer
├── skills/                     # the five skills, self-contained
├── packages/dsh-plugin/        # optional thin DSH plugin wrapper (npm package)
├── tests/test_install.py       # sandboxed install tests (isolated HOME/USERPROFILE)
├── scripts/generate_demo_gif.py
├── docs/demo.gif
├── docs/reference/advanced.md  # this file
├── docs/sponsor/               # optional reward QR images
├── LICENSE
├── README.md
└── README.zh-CN.md
```

## Tests

Run the install tests any time (they never touch your real profile):

```bash
python tests/test_install.py
```

## Migrated from

This repository is the home of five previously separate MIT-licensed repos. They are archived and point here:

| Old repository | Now |
|---|---|
| [`leonsong09/session-wrap`](https://github.com/leonsong09/session-wrap) | `skills/session-wrap` |
| [`leonsong09/research-note-wrap`](https://github.com/leonsong09/research-note-wrap) | `skills/research-note-wrap` |
| [`leonsong09/worktree-closeout`](https://github.com/leonsong09/worktree-closeout) | `skills/worktree-closeout` |
| [`leonsong09/project-daily-summary`](https://github.com/leonsong09/project-daily-summary) | `skills/project-daily-summary` |
| [`leonsong09/commit-daily-summary`](https://github.com/leonsong09/commit-daily-summary) | `skills/commit-daily-summary` |

All skill content is preserved; cross-references between the skills were added, and the scanner's `CODEX_HOME` resolution was fixed so it works from an installed skill directory.
