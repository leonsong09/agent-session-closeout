[English](README.md) | 简体中文

# Agent Session Closeout & Handoff

**五个 Agent 技能，帮你干净利落地收尾 AI 编程会话** —— 收尾当前会话、把调研沉淀成可复用的笔记、跨会话梳理 worktree 与分支、写出值得看的日报。

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Skills](https://img.shields.io/badge/skills-5-blue.svg)
![Format](https://img.shields.io/badge/format-agent%20SKILL.md-111827.svg)

![Agent Session Closeout & Handoff 演示](docs/demo.gif)

纯 `SKILL.md` 文件，外加一个标准库 Python 扫描脚本。适用于 Codex、Claude Code，以及任何会从 `~/.codex/skills` 或 `~/.agents/skills` 加载 Markdown 技能的 agent。这里不会自动合并、自动删除、自动 push 或自动清理 worktree —— 有风险的 git 操作始终由你确认。

## 五个技能

| 技能 | 最适合 | 产出 |
|---|---|---|
| **`session-wrap`** | 收尾**当前**会话，留下可续接的总结 | 已完成工作、未完成事项、决策、经验、下一步 |
| **`research-note-wrap`** | 把调研或分析变成可直接进 Obsidian 的笔记 | 围绕问题、对比与决策组织的结论笔记 |
| **`worktree-closeout`** | 跨会话梳理 worktree 与分支 | 只读扫描 + 有序计划（`safe_prune → ready_to_merge → blocked → orphaned`）+ 交接提示词 |
| **`project-daily-summary`** | 「我今天按项目做了什么？」 | 基于当日会话、计划、提交与未提交改动的分项目日报 |
| **`commit-daily-summary`** | 只以 git 提交为依据的日报 | 按工作流分组、从提交证据重写的总结 |

触发词已内置（如“wrap up this session”“会话收尾”“项目日报”），也可以直接点名技能。

## 安装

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

默认把五个技能同时复制到 `~/.codex/skills` 和 `~/.agents/skills`。重复执行是安全的：自有副本会刷新（`UPDATED`），链接保持 `UP-TO-DATE`。没有开发者模式？`-Link` 会自动退化为目录联接（junction）。更多参数见 [`docs/reference/advanced.md`](docs/reference/advanced.md#installer-options)（英文）。

## 使用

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
      └─ 一天结束 ─► worktree-closeout → project-daily-summary / commit-daily-summary
```

- **一段工作结束** → `session-wrap`；把交接内容粘贴到下一段会话即可续接。
- **调研或方案对比** → `research-note-wrap`；默认只处理当前会话，说“今天”或某个主题可聚合当天相关会话。
- **worktree / 分支很多** → `worktree-closeout`；它会询问日期与范围，运行只读扫描，给出建议收尾顺序和可直接粘贴的提示词。
- **站会 / 下班前** → `project-daily-summary`（会话 + git）或 `commit-daily-summary`（仅 git）。

## 进阶

- **安装参数** —— `--target`、`--copy`/`--link`、`--skills`、`--dry-run`、`--force`、`--uninstall`；退出码 `0`/`1`/`2`/`3`。完整表格与示例见 [参考文档](docs/reference/advanced.md#installer-options)（英文）。
- **DSH 插件（可选）** —— 面向 DSH 0.3.x 的 npm 薄包装，含 3 个只读工具与懒加载 SkillProvider：[`packages/dsh-plugin`](packages/dsh-plugin)。
- **worktree 扫描器** —— 标准库 Python、只读；`--scope repo|all`；产物写入 `~/.codex/closeout/<date>/`。用法与输入见 [参考文档](docs/reference/advanced.md#worktree-scanner)（英文）。
- **环境要求** —— 能加载 `SKILL.md` 的 agent；bash 3.2+ 或 PowerShell 5.1+；扫描器需要 Python 3.9+（无第三方依赖）。
- **测试** —— `python tests/test_install.py`（沙箱运行，不碰你的真实用户目录）。
- **来历** —— 由五个已归档的 MIT 仓库合并而来，内容完整保留。详见 [参考文档](docs/reference/advanced.md#migrated-from)（英文）。

## 支持项目 / Support

如果这些技能帮你省下了时间，最好的支持都是免费的：

- **给仓库点个 Star** —— <https://github.com/leonsong09/agent-session-closeout> —— 能让更多人找到它。
- **提 Issue** —— <https://github.com/leonsong09/agent-session-closeout/issues> —— 报 bug、提想法，或说出你想要的技能。
- 把它转给还在手工收尾会话的同事。

如果想请我喝杯咖啡：

<p align="center">
  <img src="docs/sponsor/wechat.png" width="200" alt="微信打赏码（docs/sponsor/wechat.png）">
  <img src="docs/sponsor/alipay.png" width="200" alt="支付宝打赏码（docs/sponsor/alipay.png）">
</p>

<p align="center"><sub>微信 · 支付宝 —— 扫码请我喝杯咖啡，谢谢！</sub></p>

## License

MIT © leonsong09. 见 [LICENSE](LICENSE)。
