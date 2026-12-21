import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_ROOT = path.resolve(PACKAGE_ROOT, "..", "..");
export const SKILL_NAMES = Object.freeze([
  "session-wrap",
  "research-note-wrap",
  "worktree-closeout",
  "project-daily-summary",
  "commit-daily-summary",
]);
export const SKILLS_PACKAGED = path.join(PACKAGE_ROOT, "skills");
export const SKILLS_REPO = path.join(REPO_ROOT, "skills");

export function realpath(p) {
  return typeof fs.realpathSync.native === "function" ? fs.realpathSync.native(p) : fs.realpathSync(p);
}

/** Packaged skills/ (mirrored at prepack/pretest) wins; monorepo checkout falls back to ../skills. */
export function skillsRoot() {
  const probe = (root) => fs.existsSync(path.join(root, "worktree-closeout", "SKILL.md"));
  if (probe(SKILLS_PACKAGED)) return SKILLS_PACKAGED;
  if (probe(SKILLS_REPO)) return SKILLS_REPO;
  return SKILLS_PACKAGED;
}

export function isContained(root, target) {
  let r;
  let t;
  try {
    r = realpath(root);
    t = realpath(target);
  } catch {
    return false;
  }
  const rel = path.relative(r, t);
  return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export function codexHomePath(config) {
  return path.resolve(config.codexHome || process.env.CODEX_HOME || path.join(os.homedir(), ".codex"));
}

export function defaultScanDir(config) {
  return path.join(codexHomePath(config), "closeout");
}
