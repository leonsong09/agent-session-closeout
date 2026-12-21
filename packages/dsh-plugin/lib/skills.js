import fs from "node:fs";
import path from "node:path";
import { SKILL_NAMES, isContained, realpath, skillsRoot } from "./paths.js";

export const MAX_SKILL_BYTES = 64 * 1024;
const ASSET_DIRS = ["references", "examples", "scripts"];
const utf8 = new TextDecoder("utf-8", { fatal: true });

export function parseFrontmatter(text) {
  const out = {};
  if (!text.startsWith("---")) return out;
  const end = text.indexOf("\n---", 3);
  if (end < 0) return out;
  const block = text.slice(3, end).split(/\r?\n/);
  for (const line of block) {
    const m = /^([A-Za-z0-9_-]+):\s?(.*)$/.exec(line.trim());
    if (!m) continue;
    let v = m[2].trim();
    if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1).replace(/''/g, "'");
    else if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

function skillDir(name) {
  return path.join(skillsRoot(), name);
}

function statDir(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

export function listSkills() {
  return SKILL_NAMES.map((name) => {
    const dir = skillDir(name);
    const file = path.join(dir, "SKILL.md");
    let meta = {};
    try {
      meta = parseFrontmatter(utf8.decode(fs.readFileSync(file)));
    } catch {
      meta = {};
    }
    return Object.freeze({
      name,
      description: String(meta.description || "").trim(),
      entry: `skills/${name}/SKILL.md`,
      invocation: Object.freeze({ model: true, user: true }),
      hasScripts: statDir(path.join(dir, "scripts")),
      hasReferences: statDir(path.join(dir, "references")),
      hasExamples: statDir(path.join(dir, "examples")),
    });
  });
}

function assetList(dir) {
  const out = [];
  for (const sub of ASSET_DIRS) {
    const base = path.join(dir, sub);
    if (!statDir(base)) continue;
    const stack = [base];
    while (stack.length && out.length < 200) {
      const cur = stack.pop();
      for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
        const p = path.join(cur, ent.name);
        if (ent.isDirectory()) stack.push(p);
        else if (ent.isFile()) out.push(path.relative(dir, p).split(path.sep).join("/"));
      }
    }
  }
  return out.sort();
}

export function readSkillDoc(name, options = {}) {
  if (!SKILL_NAMES.includes(name)) throw new Error(`unknown skill: ${String(name)}`);
  const root = skillsRoot();
  const dir = path.join(root, name);
  const file = path.join(dir, "SKILL.md");
  if (!isContained(root, file)) throw new Error(`skill entry escapes package containment: ${name}`);
  const real = realpath(file);
  const st = fs.statSync(real);
  if (st.size > MAX_SKILL_BYTES) throw new Error(`skill ${name} SKILL.md exceeds ${MAX_SKILL_BYTES} bytes`);
  const content = utf8.decode(fs.readFileSync(real));
  const result = {
    name,
    entry: `skills/${name}/SKILL.md`,
    path: real,
    content,
    bytes: st.size,
  };
  if (options.include_asset_list) result.assets = assetList(dir);
  return result;
}
