# agent-session-closeout-dsh

Thin **DSH (DeepSeek Harness) 0.3+** plugin wrapper for the [Agent Session Closeout & Handoff](../../README.md) skill kit.

The universal skill kit in `../../skills/` stays the main product. This npm package only adds a small DSH surface: three read-only tools, a lazy SkillProvider for the five bundled skills (no skill text is injected into prompts), and a DSH Standard v0.15 manifest (`dsh-plugin.json`) plus Cordis bundle patch (`cordis.patch.yml`).

## Quick start

```bash
cd packages/dsh-plugin
pnpm install --ignore-workspace
pnpm pack
dsh plugin --profile desktop add ./agent-session-closeout-dsh-0.1.0.tgz
```

The `add` command forwards to `pnpm` in `~/.dsh/profiles/desktop`. Then add
`agent-session-closeout-dsh` to `dsh.profile.bundles` in that profile's `package.json` (or enable it in the DSH UI)
and restart DSH.

To verify without touching the desktop profile, use a scratch CLI profile:

```bash
dsh plugin --profile asc-p1-smoke add <tgz>
# add "agent-session-closeout-dsh" to dsh.profile.bundles in profiles/asc-p1-smoke/package.json
dsh --profile asc-p1-smoke --dump-config
```

## Configuration (`cordis.patch.yml`)

| Key | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Master switch; `false` registers nothing |
| `registerSkills` | `true` | Attach the lazy SkillProvider to DSH's `skills` registry (soft `ctx.inject`, never blocks tools) |
| `pythonPath` | `""` | Explicit Python 3.9+ executable; otherwise `CLOSEOUT_PYTHON`, `DSH_PYTHON`, `python3`, `python` |
| `codexHome` | `""` | Overrides `CODEX_HOME` for sessions and the closeout artifact directory |
| `timeoutMs` | `30000` | Scanner subprocess timeout (1000–120000) |
| `maxOutputBytes` | `262144` | Scanner stdout buffer cap (16384–2097152) |
| `allowedOutputRoots` | `[]` | Extra absolute directories allowed for the optional `output` argument |

## Tools (read-only)

| Tool | What it does | Safety |
|---|---|---|
| `worktree_closeout_scan` | Runs the bundled `worktree-closeout` Python scanner for one local date (`scope: repo\|all`); returns artifact path, frontmatter summary, bounded stdout and optional Markdown preview | `git`/Python subprocess with array args (no shell); repo must be a git work tree; `output` must stay inside `~/.codex/closeout`, the OS temp dir or `allowedOutputRoots`; preview capped at 32 KiB |
| `closeout_skills_list` | Lists the 5 bundled skills with metadata only (name, description, entry path, asset flags) | Never returns skill bodies |
| `closeout_skill_read` | Reads one bundled `SKILL.md` on demand (plus optional asset list) | Allowlisted skill names only; realpath containment; strict UTF-8; 64 KiB cap |

No merge, branch deletion, worktree removal, push or PR creation is exposed.

## Skills

- DSH Cordis entry (`lib/index.js`, `main`): registers tools through `ctx.tools.register`; attaches the SkillProvider
  softly via `ctx.inject(["skills"], ...)` when `registerSkills` is true.
- DSH Standard host facet (`lib/facet.js`, `facets.host.entry`): publishes the 3 Tool handlers through
  `extensions.publish` and the 5 Skill extensions (null publication marker) when the skills contract is agreed.
- Optional manual CLI (never automatic): `npx agent-session-closeout-dsh-skills --copy` (or `--link`, `--dry-run`,
  `--uninstall`) mirrors the 5 skills into `$DSH_HOME/skills` (`~/.dsh/skills`).

## Layout and development

```text
packages/dsh-plugin/
├── package.json, cordis.patch.yml, dsh-plugin.json
├── catalogs/closeout-tools.json   # single source for tool names/schemas/descriptions
├── lib/{index,facet,config,paths,catalog,skills,provider,scanner,tools}.js
├── scripts/sync-skills.mjs        # mirrors ../../skills + ../../LICENSE into the package
├── bin/sync-dsh-skills.mjs
├── test/*.test.mjs                # node:test, no external test deps
└── skills/, LICENSE               # generated, gitignored, mirrored at pretest/prepack
```

```bash
node scripts/sync-skills.mjs --check
node --test test/manifest.test.mjs test/catalog.test.mjs test/skills-sync.test.mjs test/facet.test.mjs test/scanner-tools.test.mjs
pnpm pack
```

Tarball contents: `lib/`, `catalogs/`, `bin/`, `skills/`, `cordis.patch.yml`, `dsh-plugin.json`, `README.md`, `LICENSE`.
Tests, scripts and temporary artifacts are excluded via `package.json#files`.

## Rollback

Quit DSH Desktop, restore `D:\Tools\dsh\profiles\desktop\package.json` from your backup (or remove
`agent-session-closeout-dsh` from `dependencies` and `dsh.profile.bundles`), then run
`dsh plugin --profile desktop remove agent-session-closeout-dsh`.
