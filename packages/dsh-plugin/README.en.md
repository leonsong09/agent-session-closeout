[简体中文](https://github.com/leonsong09/agent-session-closeout/blob/main/packages/dsh-plugin/README.md) | English

# agent-session-closeout-dsh

**A thin DSH (DeepSeek Harness) 0.3.x wrapper for the [Agent Session Closeout & Handoff](https://github.com/leonsong09/agent-session-closeout) skill kit** — three read-only tools plus a lazy SkillProvider, with no skill text injected into prompts.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](https://github.com/leonsong09/agent-session-closeout/blob/main/LICENSE)
![DSH](https://img.shields.io/badge/DSH-0.3.x-111827.svg)

The skill kit in the root repository stays the main product. This npm package only adds a small DSH surface on top of it.

## Install

```bash
cd packages/dsh-plugin
pnpm install --ignore-workspace
pnpm pack
dsh plugin --profile desktop add ./agent-session-closeout-dsh-0.1.0.tgz
```

Requirements: DSH 0.3.x (Node 20+ per `engines`).

Then add `agent-session-closeout-dsh` to `dsh.profile.bundles` in that profile's `package.json` (or enable it in the DSH UI) and restart DSH. To verify without touching the desktop profile, use a scratch profile:

```bash
dsh plugin --profile asc-p1-smoke add <tgz>
dsh --profile asc-p1-smoke --dump-config
```

## Three read-only tools

| Tool | What it does | Safety |
|---|---|---|
| `worktree_closeout_scan` | Runs the bundled Python scanner and returns the artifact path, frontmatter summary, bounded stdout and an optional Markdown preview | git/Python subprocess with array args (no shell); the repo must be a git work tree; `output` must stay inside `~/.codex/closeout`, the OS temp dir or `allowedOutputRoots`; preview capped at 32 KiB |
| `closeout_skills_list` | Lists the 5 bundled skills with metadata only | Never returns skill bodies |
| `closeout_skill_read` | Reads one bundled `SKILL.md` on demand (plus an optional asset list) | Allowlisted skill names only; realpath containment; strict UTF-8; 64 KiB cap |

No merge, branch deletion, worktree removal, push or PR creation is exposed. Skills load only when read.

## Configuration (`cordis.patch.yml`)

| Key | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Master switch; `false` registers nothing |
| `registerSkills` | `true` | Attaches the lazy SkillProvider to DSH's `skills` registry (soft `ctx.inject`, never blocks tools) |
| `pythonPath` | `""` | Explicit Python 3.9+ executable; otherwise `CLOSEOUT_PYTHON`, `DSH_PYTHON`, `python3`, `python` |
| `codexHome` | `""` | Overrides `CODEX_HOME` for sessions and the closeout artifact directory |
| `timeoutMs` | `30000` | Scanner subprocess timeout (1000–120000) |

Other keys: `maxOutputBytes` (default 262144, scanner output buffer cap, 16384–2097152) and `allowedOutputRoots` (default `[]`, extra absolute-path allowlist for artifact output).

## Development and rollback

```bash
# run inside packages/dsh-plugin; skills/ and LICENSE are gitignored generated mirrors
node scripts/sync-skills.mjs
node --test test/*.test.mjs
node scripts/sync-skills.mjs --check
```

Rollback: quit DSH Desktop, restore your backup of `$DSH_HOME/profiles/desktop/package.json` (or remove `agent-session-closeout-dsh` from `dependencies` and `dsh.profile.bundles`), then run `dsh plugin --profile desktop remove agent-session-closeout-dsh`.

## 支持项目 / Support

If this plugin saves you time, the best support is free:

- **Star the repository** — <https://github.com/leonsong09/agent-session-closeout>
- **Open an issue** — <https://github.com/leonsong09/agent-session-closeout/issues>
- Share it with someone else using DSH.

Still want to say thanks with coffee?

<p align="center">
  <img src="https://raw.githubusercontent.com/leonsong09/agent-session-closeout/main/docs/sponsor/wechat.png" width="200" alt="WeChat sponsor QR code (docs/sponsor/wechat.png)">
  <img src="https://raw.githubusercontent.com/leonsong09/agent-session-closeout/main/docs/sponsor/alipay.png" width="200" alt="Alipay sponsor QR code (docs/sponsor/alipay.png)">
</p>

<p align="center"><sub>WeChat · Alipay — scan to buy me a coffee. Thank you!</sub></p>

## License

MIT © leonsong09. See [LICENSE](https://github.com/leonsong09/agent-session-closeout/blob/main/LICENSE).
