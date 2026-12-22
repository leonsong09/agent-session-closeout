[简体中文](README.zh-CN.md) | English

# Agent Session Closeout & Handoff

**Five agent skills for ending AI coding sessions cleanly** — close out the current session, turn research into durable notes, triage worktrees and branches, and write daily summaries worth reading.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Skills](https://img.shields.io/badge/skills-5-blue.svg)
![Format](https://img.shields.io/badge/format-agent%20SKILL.md-111827.svg)

![Agent Session Closeout & Handoff demo](docs/demo.gif)

Plain `SKILL.md` files plus one standard-library Python scanner. Works with Codex, Claude Code, or any agent that loads Markdown skills from `~/.codex/skills` or `~/.agents/skills`. Nothing here auto-merges, auto-deletes, auto-pushes, or auto-prunes — risky git actions stay with you.

## The five skills

| Skill | Best for | Produces |
|---|---|---|
| **`session-wrap`** | Ending the **current** session with a resumable summary | Completed work, open items, decisions, learnings, next steps |
| **`research-note-wrap`** | Turning research or analysis into an Obsidian-ready note | Conclusion note centered on the problem, comparison, and decisions |
| **`worktree-closeout`** | Triaging worktrees and branches across sessions | Read-only scan + ordered plan (`safe_prune → ready_to_merge → blocked → orphaned`) + handoff prompts |
| **`project-daily-summary`** | “What did I do today, by project?” | Per-project report from sessions, plans, commits, and uncommitted changes |
| **`commit-daily-summary`** | A daily report grounded only in git commits | Workstream-grouped summary rewritten from commit evidence |

Triggers are built in (e.g. “wrap up this session”, 会话收尾, 项目日报), or address a skill by name.

## Install

**macOS / Linux / Git Bash / WSL**

```bash
git clone https://github.com/leonsong09/agent-session-closeout.git
cd agent-session-closeout
./install.sh
```

**Windows PowerShell 5.1+ / 7+**

```powershell
git clone https://github.com/leonsong09/agent-session-closeout.git
cd agent-session-closeout
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Default install copies all five skills to both `~/.codex/skills` and `~/.agents/skills`. Re-running is safe: owned copies are refreshed (`UPDATED`), links stay `UP-TO-DATE`. No Developer Mode? `-Link` falls back to a directory junction automatically. More options: [`docs/reference/advanced.md`](docs/reference/advanced.md#installer-options).

## Use it

```text
session-wrap: wrap up this session and give me the handoff
research-note-wrap: 总结一下这次调研，输出结论笔记
worktree-closeout: 工作树收口，扫描今天所有 repo
project-daily-summary: 项目日报
commit-daily-summary: 总结我今天做了什么
```

```text
session-wrap ──findings──► research-note-wrap
      │
      └─ end of day ─► worktree-closeout → project-daily-summary / commit-daily-summary
```

- **End of a work block** → `session-wrap`; paste the handoff into the next session.
- **Research or comparison** → `research-note-wrap`; say “today” or a topic to aggregate related sessions.
- **Many worktrees / branches** → `worktree-closeout`; it asks for date and scope, runs the read-only scanner, and returns a suggested closeout order plus ready-to-paste prompts.
- **Standup / end of day** → `project-daily-summary` (sessions + git) or `commit-daily-summary` (git only).

## Advanced

- **Installer options** — `--target`, `--copy`/`--link`, `--skills`, `--dry-run`, `--force`, `--uninstall`; exit codes `0`/`1`/`2`/`3`. Full table and examples → [reference](docs/reference/advanced.md#installer-options).
- **DSH plugin (optional)** — thin npm wrapper for DSH 0.3.x with three read-only tools and a lazy SkillProvider: [`packages/dsh-plugin`](packages/dsh-plugin).
- **Worktree scanner** — stdlib Python, read-only; `--scope repo|all`; artifact under `~/.codex/closeout/<date>/`. Usage and inputs → [reference](docs/reference/advanced.md#worktree-scanner).
- **Requirements** — an agent that loads `SKILL.md`; bash 3.2+ or PowerShell 5.1+; Python 3.9+ for the scanner (no third-party packages).
- **Tests** — `python tests/test_install.py` (sandboxed, never touches your real profile).
- **Background** — merged from five archived MIT repos; all content preserved. Details → [reference](docs/reference/advanced.md#migrated-from).

## 支持项目 / Support

If these skills save you time, the best support is free:

- **Star this repository** — <https://github.com/leonsong09/agent-session-closeout> — it helps others find it.
- **Open an issue** — <https://github.com/leonsong09/agent-session-closeout/issues> — bugs, ideas, or a skill you wish existed.
- Share the project with a teammate who still closes sessions by hand.

Still want to say thanks with coffee?

<p align="center">
  <img src="docs/sponsor/wechat.png" width="200" alt="WeChat sponsor QR code (docs/sponsor/wechat.png)">
  <img src="docs/sponsor/alipay.png" width="200" alt="Alipay sponsor QR code (docs/sponsor/alipay.png)">
</p>

<p align="center"><sub>WeChat · Alipay — scan to buy me a coffee. Thank you!</sub></p>

## License

MIT © leonsong09. See [LICENSE](LICENSE).
