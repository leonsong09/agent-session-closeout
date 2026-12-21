import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { normalizeConfig } from "../lib/config.js";
import { runTool, registerCordisTools, executableToolDefinition } from "../lib/tools.js";
import { TOOLS } from "../lib/catalog.js";

function git(cwd, ...args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@e", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@e" },
  }).trim();
}

function setupRepo() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "asc-dsh-test-"));
  const repo = path.join(base, "repo");
  fs.mkdirSync(repo);
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@e");
  fs.writeFileSync(path.join(repo, "a.txt"), "one\n");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "init");
  git(repo, "worktree", "add", "-b", "wt-feature", path.join(base, "wt-feature"));
  const codexHome = path.join(base, "codex");
  fs.mkdirSync(codexHome, { recursive: true });
  return { base, repo, codexHome };
}

test("worktree_closeout_scan runs the real bundled Python scanner and returns artifact summary", async (t) => {
  const { base, repo, codexHome } = setupRepo();
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const config = normalizeConfig({ codexHome });
  const r = await runTool("worktree_closeout_scan", { date: "2026-12-22", scope: "repo", repo, include_markdown: true }, config);
  assert.equal(r.ok, true, r.text);
  assert.equal(r.data.ok, true);
  assert.ok(fs.existsSync(r.data.artifactPath));
  assert.ok(r.data.artifactPath.startsWith(path.join(codexHome, "closeout", "2026-12-22")));
  assert.equal(r.data.summary.date_scope, "2026-12-22");
  assert.ok(Number(r.data.summary.worktree_count) >= 2);
  assert.ok(Number(r.data.summary.repo_count) >= 1);
  assert.ok(r.data.markdownPreview.includes("Worktree Closeout"));
  assert.match(r.text, /Closeout artifact:/);
});

test("worktree_closeout_scan rejects bad input with stable error codes", async (t) => {
  const { base, repo, codexHome } = setupRepo();
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const config = normalizeConfig({ codexHome });
  const code = async (args, tool = "worktree_closeout_scan") => {
    const r = await runTool(tool, args, config);
    assert.equal(r.data.ok, false, JSON.stringify(args));
    return r.data.error.code;
  };
  assert.equal(await code({ date: "2026-02-30", scope: "repo", repo }), "INVALID_ARGUMENT");
  assert.equal(await code({ scope: "all", repo }), "INVALID_ARGUMENT");
  const notRepo = path.join(base, "not-a-repo");
  fs.mkdirSync(notRepo);
  assert.equal(await code({ scope: "repo", repo: notRepo }), "NOT_A_GIT_REPO");
  assert.equal(await code({ scope: "repo", repo, output: path.join(os.homedir(), "evil.md") }), "OUTPUT_PATH_DENIED");
  assert.equal(await code({ scope: "repo", repo, output: path.join(os.homedir(), ".closeout-outside-test.md") }), "OUTPUT_PATH_DENIED");
  assert.equal(await code({ scope: "repo", repo, output: path.join(codexHome, "closeout", "x.txt") }), "INVALID_ARGUMENT");
  assert.equal(await code({ scope: "repo", repo, bogus: 1 }), "INVALID_ARGUMENT");
  await assert.rejects(() => runTool("unknown_tool", {}, config), /unknown closeout tool/);
  const ok = await runTool("worktree_closeout_scan", { scope: "repo", repo, output: path.join(codexHome, "closeout", "custom.md") }, config);
  assert.equal(ok.ok, true, ok.text);
  assert.equal(ok.data.artifactPath, path.join(codexHome, "closeout", "custom.md"));
});

test("skill tools list/read lazily and validate arguments", async () => {
  const config = normalizeConfig({});
  const list = await runTool("closeout_skills_list", {}, config);
  assert.equal(list.ok, true);
  assert.equal(list.data.skills.length, 5);
  assert.match(list.text, /Bundled skills \(5\)/);
  assert.equal(list.data.skills.every((s) => !("content" in s)), true);
  const badArgs = await runTool("closeout_skills_list", { x: 1 }, config);
  assert.equal(badArgs.ok, false);
  assert.equal(badArgs.data.error.code, "INVALID_ARGUMENT");
  const read = await runTool("closeout_skill_read", { name: "worktree-closeout", include_asset_list: true }, config);
  assert.equal(read.ok, true);
  assert.ok(read.data.assets.includes("scripts/scan_closeout.py"));
  assert.match(read.text, /^Skill worktree-closeout/);
  const missing = await runTool("closeout_skill_read", { name: "missing" }, config);
  assert.equal(missing.data.error.code, "SKILL_NOT_FOUND");
  const noName = await runTool("closeout_skill_read", {}, config);
  assert.equal(noName.data.error.code, "INVALID_ARGUMENT");
});

test("Cordis registration and dsh-std executable definitions expose all tools", async () => {
  const config = normalizeConfig({});
  const defs = [];
  let disposed = 0;
  const ctx = { tools: { register(d) { defs.push(d); return () => { disposed++; }; } } };
  const disposers = registerCordisTools(ctx, config);
  assert.equal(defs.length, 3);
  assert.equal(disposers.length, 3);
  assert.deepEqual(defs.map((d) => d.name).sort(), ["closeout_skill_read", "closeout_skills_list", "worktree_closeout_scan"]);
  disposers[0]();
  assert.equal(disposed, 1);
  const listDef = defs.find((d) => d.name === "closeout_skills_list");
  const data = await listDef.execute({}, {});
  assert.equal(data.skills.length, 5);
  const blocks = listDef.output.render({}, data);
  assert.equal(blocks[0].type, "text");
  assert.match(blocks[0].text, /session-wrap/);
  assert.equal(defs.find((d) => d.name === "worktree_closeout_scan").isConcurrencySafe(0), false);
  assert.equal(listDef.isConcurrencySafe(0), true);
  assert.throws(() => registerCordisTools({}, config), /tools service is unavailable/);

  const facetDef = executableToolDefinition(TOOLS.find((t) => t.name === "closeout_skill_read"), config);
  assert.equal(facetDef.name, "closeout_skill_read");
  const res = await facetDef.execute({ name: "session-wrap" }, {});
  assert.equal(res.data.name, "session-wrap");
  assert.equal(res.content[0].type, "text");
  assert.match(res.content[0].text, /session-wrap/);
});

test("output validation handles first-run CODEX_HOME outside tmpdir and rejects .GIT", async (t) => {
  const root = fs.mkdtempSync(path.join(process.cwd(), ".asc-nontmp-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo");
  fs.mkdirSync(repo);
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@e");
  fs.writeFileSync(path.join(repo, "a.txt"), "x\n");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "init");
  const codexHome = path.join(root, "codex-not-yet");
  const config = normalizeConfig({ codexHome });
  const out = path.join(codexHome, "closeout", "2026-12-22", "custom.md");
  const r = await runTool("worktree_closeout_scan", { scope: "repo", repo, output: out }, config);
  assert.equal(r.ok, true, r.text);
  assert.equal(r.data.artifactPath, out);
  assert.ok(fs.existsSync(out));

  const gitDirOut = path.join(root, ".GIT", "x.md");
  const bad = await runTool("worktree_closeout_scan", { scope: "repo", repo, output: gitDirOut }, config);
  assert.equal(bad.ok, false);
  assert.equal(bad.data.error.code, "OUTPUT_PATH_DENIED");
});

test("dangling output symlink is rejected when the platform allows creating one", async (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "asc-link-out-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const link = path.join(base, "dangling.md");
  const outside = path.join(os.homedir(), ".agent-session-closeout-dangling-test.md");
  try { fs.symlinkSync(outside, link, "file"); }
  catch (e) { t.skip(`symlink privilege unavailable: ${e.code}`); return; }
  const repo = path.join(base, "repo");
  fs.mkdirSync(repo);
  git(repo, "init", "-b", "main");
  git(repo, "config", "user.name", "t");
  git(repo, "config", "user.email", "t@e");
  fs.writeFileSync(path.join(repo, "a.txt"), "x\n");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "init");
  const config = normalizeConfig({ codexHome: path.join(base, "codex") });
  const r = await runTool("worktree_closeout_scan", { scope: "repo", repo, output: link }, config);
  assert.equal(r.ok, false);
  assert.equal(r.data.error.code, "OUTPUT_PATH_DENIED");
  assert.equal(fs.existsSync(outside), false);
});
