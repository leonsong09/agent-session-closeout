# Agent Session Closeout & Handoff

**Five agent skills for wrapping up AI coding sessions cleanly** — close out the current session, turn research into durable notes, triage worktrees and branches across sessions, and write daily summaries that are worth reading.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Skills](https://img.shields.io/badge/skills-5-blue.svg)
![Agent skills](https://img.shields.io/badge/format-agent%20SKILL.md-111827.svg)

![Agent Session Closeout & Handoff demo](docs/demo.gif)

The skills are plain `SKILL.md` files (plus one standard-library Python scanner and a couple of references), so they work with Codex, Claude Code, or any agent that loads Markdown skills from `~/.codex/skills` or `~/.agents/skills`.

---

## Why this repo exists

Coding agents are good at *doing* a session and bad at *ending* one. Work is done, diffs are real, branches and worktrees pile up across sessions, and the next session starts cold. This repository collects five focused closeout skills that were previously five separate repositories into one installable bundle:

- **Close the current session** — outcomes, decisions, learnings, open threads, and a resumable handoff.
- **Keep the finding** — turn a research or comparison session into a readable Markdown conclusion note.
- **Clean up the work** — read-only triage of worktrees/branches across sessions, with suggested merge/prune order and ready-to-paste prompts.
- **Write the day down** — per-project or commit-based daily summaries, grouped by workstream instead of a chronological dump.

Nothing here auto-merges, auto-deletes, auto-pushes, or auto-prunes. The skills organize closeout work; risky git actions stay with you.

## The five skills

| Skill | Best for | Typical triggers | Produces |
|---|---|---|---|
| **`session-wrap`** | Ending the **current** coding session with a resumable summary | “wrap up this session”, 会话收尾, 总结本次会话, 收尾, 结束会话 | Session summary: completed work, open items, decisions, learnings, next steps |
| **`research-note-wrap`** | Turning research / analysis into an Obsidian-ready Markdown note | 总结调研, 输出结论, 总结分析, 调研纪要, 分析纪要 | Conclusion note centered on the problem, comparison, and decisions |
| **`worktree-closeout`** | Triaging worktrees and branches that span multiple sessions | 工作树收口, 分支收口, 并行收口, worktree janitor | Date-scoped closeout artifact + ordered plan (`safe_prune → ready_to_merge → blocked → orphaned`) + handoff prompts |
| **`project-daily-summary`** | “What did I do today, by project?” | 项目日报, 今日工作总结, 按项目总结今天 | Per-project daily report built from today's sessions, plans, commits, and uncommitted changes |
| **`commit-daily-summary`** | A daily report grounded only in git commits | 总结我的提交, 提交总结, 今天提交总结, 日报 | Workstream-grouped summary rewritten from commit evidence |

Each skill lives in its own directory with its own `SKILL.md` (plus optional `references/`, `examples/`, `agents/openai.yaml`):

```text
skills/
├── worktree-closeout/
│   ├── SKILL.md
│   ├── agents/openai.yaml
│   ├── references/artifact-format.md
│   └── scripts/scan_closeout.py
├── session-wrap/
│   ├── SKILL.md
│   └── references/multi-agent-patterns.md
├── research-note-wrap/
│   ├── SKILL.md
│   ├── agents/openai.yaml
│   └── examples/maintainer-note-example.md
├── project-daily-summary/
│   ├── SKILL.md
│   └── agents/openai.yaml
└── commit-daily-summary/
    └── SKILL.md
```

## Install

### Quick start (macOS / Linux / Git Bash / WSL)

```bash
git clone https://github.com/leonsong09/agent-session-closeout.git
cd agent-session-closeout
./install.sh
```

Default install copies all five skills to both `~/.codex/skills` and `~/.agents/skills`. Re-running is safe: owned copies are refreshed and reported as `UPDATED`, links stay `UP-TO-DATE`.

### Quick start (Windows PowerShell 5.1+ / 7+)

```powershell
git clone https://github.com/leonsong09/agent-session-closeout.git
cd agent-session-closeout
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

If symbolic links are not permitted (no Developer Mode), `-Link` falls back to a directory junction automatically.

### Options

Both installers take the same knobs (`install.sh` uses `--flag`, `install.ps1` uses `-Flag`):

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

Examples:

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

### DSH (DeepSeek Harness) plugin

The skill kit is the main product. For DSH 0.3+ there is an optional thin npm wrapper at
[`packages/dsh-plugin`](packages/dsh-plugin): it exposes three **read-only** tools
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
bundle patch (`cordis.patch.yml`). See [`packages/dsh-plugin/README.md`](packages/dsh-plugin/README.md) for
configuration, tool schemas, security boundaries and verification steps.

### Manual install

Copy any `skills/<name>` directory into `~/.codex/skills/<name>` or `~/.agents/skills/<name>`. Nothing else is required — skills are self-contained.

## Use it

Skills trigger on their own once installed (the `description` frontmatter lists the phrases), or you can address them by name:

```text
session-wrap: wrap up this session and give me the handoff
research-note-wrap: 总结一下这次调研，输出结论笔记
worktree-closeout: 工作树收口，扫描今天所有 repo
project-daily-summary: 项目日报
commit-daily-summary: 总结我今天做了什么
```

### Closeout flow

```text
        during work                         at the end of the day
┌───────────────────────┐      ┌───────────────────────────────────────────┐
│ session-wrap          │      │ worktree-closeout  → ordered, read-only   │
│  current session only │ ───► │ project-daily-summary  (sessions + git)   │
└──────────┬────────────┘      │ commit-daily-summary   (git only)         │
           │ findings           └───────────────────────────────────────────┘
           ▼
┌───────────────────────┐
│ research-note-wrap    │  durable conclusion note
└───────────────────────┘
```

Typical recipes:

- **End of a work block** → `session-wrap`. Keeps scope to the current session and produces a handoff you can paste into the next one.
- **Research or comparison session** → `research-note-wrap`. Use it for the current session by default; mention “today” or a topic to aggregate today's related sessions.
- **Many worktrees / parallel branches** → `worktree-closeout`. It asks for date and scope, runs the read-only scanner, reads the artifact, then produces a chat summary, a suggested closeout order, and a master prompt plus per-item sub-prompts. It never merges, deletes, pushes, or prunes.
- **Standup / end-of-day** → `project-daily-summary` (projects + sessions + commits + uncommitted) or `commit-daily-summary` (commits only).

## The worktree scanner

`skills/worktree-closeout/scripts/scan_closeout.py` is standard-library Python (3.9+) and read-only:

```bash
python -X utf8 ~/.codex/skills/worktree-closeout/scripts/scan_closeout.py \
  --date 2026-12-22 --scope repo --repo /absolute/path/to/repo
```

- `--scope repo` scans the given repository; `--scope all` scans every repository touched by that day's sessions.
- Inputs: git state (`worktree list`, branch tracking, dirty files), plus Codex session transcripts under `${CODEX_HOME:-~/.codex}/sessions/<YYYY>/<MM>/<DD>`.
- Output: a Markdown artifact at `${CODEX_HOME:-~/.codex}/closeout/<date>/<scope>-worktree-closeout.md`, classified into `safe_prune`, `ready_to_merge`, `blocked`, and `orphaned`, with a recommended order and prompt blocks.
- It prefers `$CODEX_HOME` if set, otherwise `~/.codex`.

## Requirements

- An agent that loads `SKILL.md` skills (Codex, Claude Code, …).
- `install.sh`: bash 3.2+ (`install.ps1`: Windows PowerShell 5.1+ or PowerShell 7+).
- Python 3.9+ for the `worktree-closeout` scanner. No third-party packages.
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
├── LICENSE
└── README.md
```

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

## License

MIT © leonsong09. See [LICENSE](LICENSE).
