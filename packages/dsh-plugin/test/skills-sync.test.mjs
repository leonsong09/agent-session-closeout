import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PACKAGE_ROOT, SKILL_NAMES, REPO_ROOT, skillsRoot } from "../lib/paths.js";
import { listSkills, readSkillDoc } from "../lib/skills.js";
import { createSkillProvider, installSkillProvider, PROVIDER_NAME, BUNDLED_SKILL_RANK } from "../lib/provider.js";

const sha = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

test("packaged skills mirror repository skills byte-for-byte", () => {
  const out = execFileSync(process.execPath, [path.join(PACKAGE_ROOT, "scripts", "sync-skills.mjs"), "--check"], { cwd: PACKAGE_ROOT, encoding: "utf8" });
  assert.match(out, /skills sync check OK/);
  for (const name of SKILL_NAMES) {
    assert.equal(sha(path.join(REPO_ROOT, "skills", name, "SKILL.md")), sha(path.join(PACKAGE_ROOT, "skills", name, "SKILL.md")), name);
  }
  assert.equal(sha(path.join(REPO_ROOT, "LICENSE")), sha(path.join(PACKAGE_ROOT, "LICENSE")));
});

test("listSkills returns metadata only for five skills", () => {
  const skills = listSkills();
  assert.equal(skills.length, 5);
  assert.deepEqual(skills.map((s) => s.name).sort(), [...SKILL_NAMES].sort());
  for (const s of skills) {
    assert.equal(s.entry, `skills/${s.name}/SKILL.md`);
    assert.ok(s.description.length > 20);
    assert.deepEqual(s.invocation, { model: true, user: true });
    assert.equal("content" in s, false);
  }
  const byName = Object.fromEntries(skills.map((s) => [s.name, s]));
  assert.equal(byName["worktree-closeout"].hasScripts, true);
  assert.equal(byName["session-wrap"].hasReferences, true);
  assert.equal(byName["research-note-wrap"].hasExamples, true);
});

test("readSkillDoc enforces allowlist and returns exact bytes", () => {
  for (const name of SKILL_NAMES) {
    const doc = readSkillDoc(name);
    assert.equal(doc.name, name);
    assert.ok(doc.content.startsWith("---"));
    assert.ok(doc.content.includes(`name: ${name}`));
    assert.equal(doc.bytes, fs.statSync(doc.path).size);
    assert.ok(doc.path.startsWith(fs.realpathSync(skillsRoot())));
  }
  assert.throws(() => readSkillDoc("../../etc/passwd"), /unknown skill/);
  const wt = readSkillDoc("worktree-closeout", { include_asset_list: true });
  assert.ok(wt.assets.includes("scripts/scan_closeout.py"));
  assert.ok(wt.assets.includes("references/artifact-format.md"));
  const sw = readSkillDoc("session-wrap", { include_asset_list: true });
  assert.ok(sw.assets.includes("references/multi-agent-patterns.md"));
});

test("skill provider is lazy and reports bundled metadata", async () => {
  let created;
  const registry = {
    registerProvider(factory) {
      created = factory({ signal: { throwIfAborted() {} } });
      return () => { created = null; };
    },
  };
  const dispose = installSkillProvider(registry);
  assert.equal(typeof dispose, "function");
  assert.ok(created);
  assert.equal(created.name, PROVIDER_NAME);
  const list = await created.list({});
  assert.equal(list.length, 5);
  for (const c of list) {
    assert.equal(c.source, "bundled");
    assert.equal(c.provider, PROVIDER_NAME);
    assert.equal(c.rank, BUNDLED_SKILL_RANK);
    assert.deepEqual(c.invocation, { modelInvocable: true, userInvocable: true });
    assert.equal("content" in c, false);
    assert.equal("path" in c, false);
  }
  const first = list.find((c) => c.name === "session-wrap");
  const def = await created.get(first, {});
  assert.equal(def.name, "session-wrap");
  assert.ok(def.content.startsWith("---"));
  assert.ok(def.path.endsWith("SKILL.md"));
  assert.equal(await created.get({ locator: { name: "nope" } }, {}), undefined);
  dispose();
  assert.equal(created, null);
  const aborted = createSkillProvider({ signal: { throwIfAborted() { throw new Error("aborted"); } } });
  await assert.rejects(() => aborted.list({}), /aborted/);
});
