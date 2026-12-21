import test from "node:test";
import assert from "node:assert/strict";
import { apply, inject, name } from "../lib/index.js";

test("index apply registers 3 tools and keeps the skill provider alive until dispose", () => {
  const defs = [];
  const disposers = [];
  let providerDisposed = 0;
  let provider = null;
  const skillCtx = {
    skills: {
      registerProvider(factory) {
        provider = factory({});
        return () => { providerDisposed++; };
      },
    },
    effect(setup) { const ret = setup(); if (typeof ret === "function") disposers.push(ret); },
  };
  const ctx = {
    tools: { register(d) { defs.push(d); return () => {}; } },
    effect(setup) { const ret = setup(); if (typeof ret === "function") disposers.push(ret); },
    inject(deps, cb) { assert.deepEqual(deps, ["skills"]); cb(skillCtx); },
  };
  assert.equal(name, "agent-session-closeout-dsh");
  assert.deepEqual(inject, ["tools"]);
  apply(ctx, {});
  assert.equal(defs.length, 3);
  assert.ok(provider);
  assert.equal(providerDisposed, 0, "provider must not be disposed immediately after registration");
  assert.equal(disposers.length, 4, "3 tools + skill provider hook");
  for (const d of disposers) d();
  assert.equal(providerDisposed, 1);
});

test("index apply falls back to on(dispose) when skillCtx has no effect", () => {
  let providerDisposed = 0;
  let onCb = null;
  const skillCtx = {
    skills: { registerProvider(factory) { factory({}); return () => { providerDisposed++; }; } },
    on(ev, fn) { if (ev === "dispose") onCb = fn; },
  };
  const ctx = { tools: { register() { return () => {}; } }, inject(deps, cb) { cb(skillCtx); } };
  apply(ctx, {});
  assert.ok(onCb);
  assert.equal(providerDisposed, 0);
  onCb();
  assert.equal(providerDisposed, 1);
});

test("index apply honors enabled:false", () => {
  let touched = 0;
  const ctx = {
    tools: { register() { touched++; return () => {}; } },
    effect(setup) { touched++; setup(); },
    inject() { touched++; },
  };
  apply(ctx, { enabled: false });
  assert.equal(touched, 0);
});
