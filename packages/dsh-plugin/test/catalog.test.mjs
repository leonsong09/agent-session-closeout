import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PACKAGE_ROOT } from "../lib/paths.js";
import { CATALOG, TOOLS, TOOL_NAMES, toolByName } from "../lib/catalog.js";
import { TOOL_EXECUTORS } from "../lib/tools.js";

const manifest = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "dsh-plugin.json"), "utf8"));
const catalogFile = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "catalogs", "closeout-tools.json"), "utf8"));

test("catalog file and exported catalog are identical", () => {
  assert.deepEqual(catalogFile, JSON.parse(JSON.stringify(CATALOG)));
  assert.equal(CATALOG.version, 1);
  assert.equal(CATALOG.namespace, "agent-session-closeout-dsh");
});

test("tool names agree across catalog, manifest, namespaces, components, executors", () => {
  const fromCatalog = TOOL_NAMES;
  const fromManifest = manifest.contributes["x-dsh-std.tools"].map((t) => t.name);
  const fromNamespace = manifest.contributes["x-tool-namespaces"][0].tools;
  const fromComponent = manifest.contributes["x-components"][0].tools;
  const fromExecutors = Object.keys(TOOL_EXECUTORS);
  assert.deepEqual(fromManifest, fromCatalog);
  assert.deepEqual(fromNamespace, fromCatalog);
  assert.deepEqual(fromComponent, fromCatalog);
  assert.deepEqual([...fromExecutors].sort(), [...fromCatalog].sort());
  assert.equal(manifest.contributes["x-tool-namespaces"][0].namespace, CATALOG.namespace);
});

test("tool title/titles/description are identical between catalog and manifest", () => {
  for (const tool of TOOLS) {
    const ext = manifest.contributes["x-dsh-std.tools"].find((t) => t.name === tool.name);
    assert.ok(ext, `manifest missing tool ${tool.name}`);
    assert.equal(ext.spec.title, tool.title);
    assert.deepEqual(ext.spec.titles, tool.titles);
    assert.equal(ext.spec.description, tool.description);
  }
});

test("parameters and output schemas are strict JSON Schema objects", () => {
  for (const tool of TOOLS) {
    for (const [label, schema] of [["parameters", tool.parameters], ["output", tool.output]]) {
      assert.equal(schema.type, "object", `${tool.name}.${label}.type`);
      assert.equal(schema.additionalProperties, false, `${tool.name}.${label}.additionalProperties`);
      assert.ok(schema.properties && typeof schema.properties === "object");
      JSON.stringify(schema, (k, v) => {
        assert.notEqual(typeof v, "function", `${tool.name}.${label} contains a function`);
        return v;
      });
    }
    assert.equal(tool.readOnly, true);
    assert.equal(typeof tool.executor, "string");
    assert.equal(toolByName(tool.name).name, tool.name);
  }
});

test("unknown tool lookup throws", () => {
  assert.throws(() => toolByName("nope"), /unknown closeout tool/);
});
