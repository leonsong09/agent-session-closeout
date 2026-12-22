[English](https://github.com/leonsong09/agent-session-closeout/blob/main/packages/dsh-plugin/README.en.md) | 简体中文

# agent-session-closeout-dsh

**给 [Agent Session Closeout & Handoff](https://github.com/leonsong09/agent-session-closeout) 技能套件的 DSH（DeepSeek Harness）0.3.x 薄包装**：3 个只读工具 + 懒加载 SkillProvider，不把技能正文塞进提示词。

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](https://github.com/leonsong09/agent-session-closeout/blob/main/LICENSE)
![DSH](https://img.shields.io/badge/DSH-0.3.x-111827.svg)

主产品仍是根仓的五个 `SKILL.md`；本 npm 包只增加一层很小的 DSH 接口。

## 安装

```bash
cd packages/dsh-plugin
pnpm install --ignore-workspace
pnpm pack
dsh plugin --profile desktop add ./agent-session-closeout-dsh-0.1.0.tgz
```

要求：DSH 0.3.x（`engines` 要求 Node 20+）。

然后在该 profile 的 `package.json` 里把 `agent-session-closeout-dsh` 加入 `dsh.profile.bundles`（或在 DSH UI 中启用），重启 DSH。想先验证、不碰桌面配置，可新建一个 scratch profile：

```bash
dsh plugin --profile asc-p1-smoke add <tgz>
dsh --profile asc-p1-smoke --dump-config
```

## 三个只读工具

| 工具 | 作用 | 安全边界 |
|---|---|---|
| `worktree_closeout_scan` | 跑内置 Python 扫描器，返回产物路径、frontmatter 摘要、受限 stdout 与可选 Markdown 预览 | 数组参数调用 git/Python，不经 shell；必须是 git worktree；`output` 仅限 `~/.codex/closeout`、系统临时目录或 `allowedOutputRoots`；预览上限 32 KiB |
| `closeout_skills_list` | 列出 5 个内置技能的元数据 | 永不返回技能正文 |
| `closeout_skill_read` | 按需读取一个 `SKILL.md`（可附资源清单） | 仅白名单技能名；realpath 包含校验；严格 UTF-8；上限 64 KiB |

不暴露合并、删分支、删 worktree、push 或建 PR；技能只在被读取时加载。

## 配置（`cordis.patch.yml`）

| 键 | 默认 | 含义 |
|---|---|---|
| `enabled` | `true` | 总开关；`false` 时不注册任何东西 |
| `registerSkills` | `true` | 把懒加载 SkillProvider 挂到 DSH 的 `skills` 注册表（软 `ctx.inject`，不阻塞工具） |
| `pythonPath` | `""` | 指定 Python 3.9+；否则依次尝试 `CLOSEOUT_PYTHON`、`DSH_PYTHON`、`python3`、`python` |
| `codexHome` | `""` | 覆盖 `CODEX_HOME`（会话与收尾产物目录） |
| `timeoutMs` | `30000` | 扫描子进程超时（1000–120000） |

其余键：`maxOutputBytes`（默认 262144，扫描输出缓冲上限，16384–2097152）、`allowedOutputRoots`（默认 `[]`，额外允许写入产物的绝对路径白名单）。

## 开发与回滚

```bash
# 在 packages/dsh-plugin 目录下；skills/ 与 LICENSE 是 gitignore 的生成镜像
node scripts/sync-skills.mjs
node --test test/*.test.mjs
node scripts/sync-skills.mjs --check
```

回滚：退出 DSH Desktop，恢复 `$DSH_HOME/profiles/desktop/package.json` 备份（或从 `dependencies` 与 `dsh.profile.bundles` 移除本包），再执行 `dsh plugin --profile desktop remove agent-session-closeout-dsh`。

## 支持项目 / Support

如果这个插件省了你的时间，最好的支持都是免费的：

- **给仓库点个 Star** —— <https://github.com/leonsong09/agent-session-closeout>
- **提 Issue** —— <https://github.com/leonsong09/agent-session-closeout/issues>
- 把它转给同样在用 DSH 的人。

想请我喝杯咖啡：

<p align="center">
  <img src="https://raw.githubusercontent.com/leonsong09/agent-session-closeout/main/docs/sponsor/wechat.png" width="200" alt="微信打赏码（docs/sponsor/wechat.png）">
  <img src="https://raw.githubusercontent.com/leonsong09/agent-session-closeout/main/docs/sponsor/alipay.png" width="200" alt="支付宝打赏码（docs/sponsor/alipay.png）">
</p>

<p align="center"><sub>微信 · 支付宝 —— 扫码请我喝杯咖啡，谢谢！</sub></p>

## License

MIT © leonsong09. 见 [LICENSE](https://github.com/leonsong09/agent-session-closeout/blob/main/LICENSE)。
