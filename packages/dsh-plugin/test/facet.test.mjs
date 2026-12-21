import test from "node:test";
import assert from "node:assert/strict";
import { createFacet, SKILL_API, TOOL_API } from "../lib/facet.js";

function mockCtx({ skillsAgreed = true, config = {} } = {}) {
  const published = [];
  let removed = 0;
  let scopeFn;
  const ctx = {
    config,
    protocols: { agreement: (ref) => (skillsAgreed && ref.kind === "Skill" ? { apiVersion: ref.apiVersion, kind: ref.kind } : undefined) },
    extensions: {
      publish(ref, name, handler) {
        published.push({ ref, name, handler });
        return () => { removed++; };
      },
    },
    scope: { add(fn) { scopeFn = fn; } },
  };
  return { ctx, published, disposeScope: () => scopeFn(), removed: () => removed };
}

test("host facet publishes read-only tools and null-handler skills", async () => {
  const m = mockCtx();
  const facet = createFacet();
  await facet.activate(m.ctx);
  assert.equal(m.published.length, 8);
  const tools = m.published.filter((p) => p.ref === TOOL_API);
  const skills = m.published.filter((p) => p.ref === SKILL_API);
  assert.deepEqual(tools.map((p) => p.name).sort(), ["closeout_skill_read", "closeout_skills_list", "worktree_closeout_scan"]);
  assert.equal(skills.length, 5);
  for (const s of skills) assert.equal(s.handler, null);
  assert.equal(m.published.every((p) => Object.keys(p.ref).sort().join(",") === "apiVersion,kind"), true);
  const snap = facet.snapshot();
  assert.equal(snap.state, "active");
  assert.equal(snap.extensions.length, 8);
  assert.deepEqual(snap.extensions.filter((e) => e.kind === "Tool").map((e) => e.name), tools.map((p) => p.name));

  const listTool = tools.find((p) => p.name === "closeout_skills_list");
  const def = listTool.handler.resolve();
  assert.equal(def.name, "closeout_skills_list");
  assert.equal(def.parameters.type, "object");
  assert.equal(def.output.type, "object");
  assert.equal(typeof def.execute, "function");
  assert.equal(def.isConcurrencySafe({}), true);
  const res = await def.execute({}, {});
  assert.equal(res.data.skills.length, 5);
  assert.equal(res.content[0].type, "text");
  assert.match(res.content[0].text, /session-wrap/);

  const readTool = tools.find((p) => p.name === "closeout_skill_read");
  const readRes = await readTool.handler.resolve().execute({ name: "session-wrap" }, {});
  assert.match(readRes.data.content, /^---/);
  const badRes = await readTool.handler.resolve().execute({ name: "../README" }, {});
  assert.equal(badRes.data.ok, false);

  const scanDef = tools.find((p) => p.name === "worktree_closeout_scan").handler.resolve();
  assert.equal(scanDef.isConcurrencySafe({}), false);

  m.disposeScope();
  assert.equal(m.removed(), 8);
  assert.equal(facet.snapshot().state, "degraded");
  await facet.deactivate();
  assert.equal(m.removed(), 8, "deactivate must be idempotent");
});

test("host facet honours missing skill agreement and disabled config", async () => {
  const noSkills = mockCtx({ skillsAgreed: false });
  const f1 = createFacet();
  await f1.activate(noSkills.ctx);
  assert.equal(noSkills.published.length, 3);
  assert.equal(noSkills.published.every((p) => p.ref === TOOL_API), true);
  noSkills.disposeScope();

  const disabled = mockCtx({ config: { enabled: false } });
  const f2 = createFacet();
  const out = await f2.activate(disabled.ctx);
  assert.equal(typeof out, "function");
  out();
  assert.equal(disabled.published.length, 0);
  assert.equal(f2.snapshot().state, "degraded");
  await f2.deactivate();
});
