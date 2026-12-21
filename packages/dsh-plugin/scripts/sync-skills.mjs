#!/usr/bin/env node
// Mirror the repository-level skills/ kit (and LICENSE) into packages/dsh-plugin/.
// Usage: node scripts/sync-skills.mjs [--check]
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(HERE, "..");
const REPO = path.resolve(PKG, "..", "..");
const SRC = path.join(REPO, "skills");
const DEST = path.join(PKG, "skills");
const LICENSE_SRC = path.join(REPO, "LICENSE");
const LICENSE_DEST = path.join(PKG, "LICENSE");
const IGNORE = new Set(["__pycache__", ".DS_Store", "Thumbs.db"]);

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(ent.name) || ent.name.endsWith(".pyc")) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, base, out);
    else if (ent.isFile()) out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out.sort();
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

const sourceFiles = walk(SRC);
if (sourceFiles.length === 0) {
  console.error(`ERROR: no skills found under ${SRC}`);
  process.exit(1);
}
const expected = new Map(sourceFiles.map((rel) => [rel, path.join(SRC, rel)]));
const destFiles = walk(DEST);
const check = process.argv.includes("--check");

if (check) {
  const issues = [];
  for (const [rel, src] of expected) {
    const dst = path.join(DEST, rel);
    if (!fs.existsSync(dst)) issues.push(`missing: ${rel}`);
    else if (sha256(src) !== sha256(dst)) issues.push(`stale: ${rel}`);
  }
  for (const rel of destFiles) if (!expected.has(rel)) issues.push(`extra: ${rel}`);
  if (!fs.existsSync(LICENSE_DEST)) issues.push("missing: LICENSE");
  else if (sha256(LICENSE_SRC) !== sha256(LICENSE_DEST)) issues.push("stale: LICENSE");
  if (issues.length) {
    console.error(`skills sync check FAILED (${issues.length}):\n` + issues.map((x) => `  - ${x}`).join("\n"));
    process.exit(1);
  }
  console.log(`skills sync check OK: ${expected.size} skill files + LICENSE match ${SRC}`);
  process.exit(0);
}

let copied = 0;
for (const [rel, src] of expected) {
  const dst = path.join(DEST, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (!fs.existsSync(dst) || sha256(src) !== sha256(dst)) {
    fs.copyFileSync(src, dst);
    copied++;
  }
}
let removed = 0;
for (const rel of destFiles) {
  if (!expected.has(rel)) {
    fs.rmSync(path.join(DEST, rel), { force: true });
    removed++;
  }
}
if (!fs.existsSync(LICENSE_DEST) || sha256(LICENSE_SRC) !== sha256(LICENSE_DEST)) {
  fs.copyFileSync(LICENSE_SRC, LICENSE_DEST);
  copied++;
}
console.log(`skills synced: ${expected.size} files (${copied} written, ${removed} removed) -> ${DEST}`);
