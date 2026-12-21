import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PACKAGE_ROOT, realpath, SKILL_NAMES } from "../lib/paths.js";

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, rel), "utf8"));
const manifest = readJson("dsh-plugin.json");
const pkg = readJson("package.json");

const ID_RE = /^[a-z][a-z0-9]*(?:[.-][a-z0-9][a-z0-9-]*)+$/;
const API_RE = /^[a-z][a-z0-9.-]*\/v[1-9][0-9]*(?:(?:alpha|beta)[1-9][0-9]*)?$/;
const KIND_RE = /^[A-Z][A-Za-z0-9]*$/;

test("package.json carries DSH bundle metadata", () => {
  assert.equal(pkg.name, "agent-session-closeout-dsh");
  assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml");
  assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, "cordis.patch.yml")));
  assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, pkg.main)));
  assert.equal(pkg.type, "module");
  assert.ok(pkg.files.includes("skills"));
  assert.ok(pkg.files.includes("catalogs"));
  assert.ok(pkg.engines.dsh.includes("0.3.0"));
  const patch = fs.readFileSync(path.join(PACKAGE_ROOT, "cordis.patch.yml"), "utf8");
  assert.match(patch, /id:\s*agent-session-closeout-dsh/);
  assert.match(patch, /name:\s*agent-session-closeout-dsh/);
});

test("manifest v0.15 core fields and facets.host", () => {
  assert.equal(manifest.$schema, "https://raw.githubusercontent.com/T-Auto/dsh-std/8a15541117cb3c13ddb8f2468308691b6051d162/packages/manifest/schema/dsh-plugin-0.15.schema.json");
  assert.equal(manifest.manifestVersion, "0.15");
  assert.match(manifest.id, ID_RE);
  assert.equal(manifest.name, "agent-session-closeout-dsh");
  assert.equal(typeof manifest.version, "string");
  assert.deepEqual(Object.keys(manifest.facets), ["host"]);
  assert.equal(manifest.facets.host.entry, "lib/facet.js");
  assert.equal(manifest.facets.host.apiVersion, "v1alpha1");
  assert.ok(fs.existsSync(path.join(PACKAGE_ROOT, "lib", "facet.js")));

  const allowed = new Set(["$schema", "manifestVersion", "id", "name", "version", "facets", "requires", "permissions", "contributes", "subscriptions", "license", "source", "artifact", "compat", "overrides"]);
  for (const key of Object.keys(manifest)) {
    assert.ok(allowed.has(key) || key.startsWith("x-"), `unexpected manifest key: ${key}`);
  }
  const contracts = manifest.requires.contracts;
  assert.equal(contracts.some((c) => c.apiVersion === "tools.dsh/v1alpha1"), false);
  assert.ok(contracts.some((c) => c.apiVersion === "skills.dsh/v1alpha1" && c.kind === "Skill" && c.optional === true));
  for (const c of contracts) {
    assert.match(c.apiVersion, API_RE);
    assert.match(c.kind, KIND_RE);
    assert.deepEqual(Object.keys(c).sort().filter((k) => !["apiVersion", "kind", "optional", "fallback"].includes(k)), []);
  }
  assert.ok(Array.isArray(manifest.permissions) && manifest.permissions.length >= 1);
  for (const p of manifest.permissions) {
    assert.equal(typeof p.scope, "string");
    assert.match(p.name, ID_RE);
  }
});

test("contributes keys obey schema: commands/panels or x-* arrays only", () => {
  for (const [key, value] of Object.entries(manifest.contributes)) {
    assert.ok(key === "commands" || key === "panels" || key.startsWith("x-"), `bad contributes key: ${key}`);
    assert.ok(Array.isArray(value), `contributes.${key} must be an array`);
  }
  assert.equal(manifest.contributes.panels, undefined);
});

test("declared Tool extensions validate Tool spec (title/description only) and names", () => {
  const tools = manifest.contributes["x-dsh-std.tools"];
  assert.equal(tools.length, 3);
  const names = new Set();
  for (const ext of tools) {
    assert.match(ext.id, ID_RE);
    assert.equal(ext.apiVersion, "tools.dsh/v1alpha1");
    assert.equal(ext.kind, "Tool");
    assert.equal(typeof ext.name, "string");
    names.add(ext.name);
    assert.deepEqual(Object.keys(ext.spec).sort(), ["description", "title", "titles"]);
    assert.equal(typeof ext.spec.title, "string");
    assert.equal(typeof ext.spec.description, "string");
    assert.equal(ext.spec.parameters, undefined, "parameters must not be static in Tool spec");
  }
  assert.equal(names.size, 3);
  assert.deepEqual([...names].sort(), ["closeout_skill_read", "closeout_skills_list", "worktree_closeout_scan"]);
});

test("declared Skill extensions use allowed entries inside the package", () => {
  const skills = manifest.contributes["x-dsh-std.skills"];
  assert.equal(skills.length, 5);
  assert.deepEqual(skills.map((s) => s.name).sort(), [...SKILL_NAMES].sort());
  const root = realpath(PACKAGE_ROOT);
  for (const ext of skills) {
    assert.match(ext.id, ID_RE);
    assert.equal(ext.kind, "Skill");
    assert.equal(ext.apiVersion, "skills.dsh/v1alpha1");
    assert.equal(ext.spec.entry, `skills/${ext.name}/SKILL.md`);
    assert.ok(!ext.spec.entry.includes(".."));
    const entry = path.resolve(PACKAGE_ROOT, ...ext.spec.entry.split("/"));
    const real = realpath(entry);
    const rel = path.relative(root, real);
    assert.ok(rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel), "skill entry escapes package");
    assert.ok(fs.statSync(real).size > 0);
    assert.equal(ext.spec.invocation.model, true);
    assert.equal(ext.spec.invocation.user, true);
  }
});

test("facet module exports the FacetModule activation shape", async () => {
  const mod = await import("../lib/facet.js");
  const facet = mod.default;
  assert.equal(typeof facet.activate, "function");
  assert.equal(typeof facet.deactivate, "function");
  assert.equal(typeof facet.snapshot, "function");
  assert.match(mod.TOOL_API.apiVersion, API_RE);
  assert.match(mod.SKILL_API.apiVersion, API_RE);
});
