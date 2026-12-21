#!/usr/bin/env node
// Optional manual sync of the bundled skills into $DSH_HOME/skills/<name>.
// Never runs automatically on install. Usage:
//   npx agent-session-closeout-dsh-skills [--copy|--link] [--dry-run] [--uninstall]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SKILL_NAMES, skillsRoot } from "../lib/paths.js";

const args = process.argv.slice(2);
const MODE = args.includes("--link") ? "link" : "copy";
const DRY = args.includes("--dry-run");
const UNINSTALL = args.includes("--uninstall");
const MARKER = ".agent-session-closeout-managed";
const dshHome = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const destRoot = path.join(dshHome, "skills");
const srcRoot = skillsRoot();
let done = 0;
let skipped = 0;

function owned(dst, src) {
  try { if (fs.statSync(path.join(dst, MARKER)).isFile()) return true; } catch {}
  try { return fs.realpathSync(dst) === fs.realpathSync(src); } catch { return false; }
}

function removeOwned(dst) {
  try { fs.unlinkSync(dst); return; } catch (e) {}
  try { fs.rmdirSync(dst); return; } catch (e) {}
  fs.rmSync(dst, { recursive: true, force: true });
}

for (const name of SKILL_NAMES) {
  const src = path.join(srcRoot, name);
  const dst = path.join(destRoot, name);
  const exists = fs.existsSync(dst) || (() => { try { return fs.lstatSync(dst).isSymbolicLink(); } catch { return false; } })();
  if (UNINSTALL) {
    if (exists && owned(dst, src)) {
      if (!DRY) removeOwned(dst);
      console.log(`${DRY ? "WOULD-REMOVE" : "REMOVED"} ${dst}`);
      done++;
    } else if (exists) {
      console.log(`SKIPPED (unmanaged) ${dst}`);
      skipped++;
    }
    continue;
  }
  if (exists && !owned(dst, src)) {
    console.log(`SKIPPED (unmanaged; remove it or use a manual move) ${dst}`);
    skipped++;
    continue;
  }
  if (DRY) {
    console.log(`WOULD-${MODE.toUpperCase()} ${name} -> ${dst}`);
    done++;
    continue;
  }
  if (exists) removeOwned(dst);
  fs.mkdirSync(destRoot, { recursive: true });
  if (MODE === "link") {
    fs.symlinkSync(src, dst, "junction");
  } else {
    fs.cpSync(src, dst, { recursive: true });
    fs.writeFileSync(path.join(dst, MARKER), "repo=leonsong09/agent-session-closeout\n", "utf8");
  }
  console.log(`${MODE.toUpperCase()} ${name} -> ${dst}`);
  done++;
}

console.log(`done: ${done}, skipped: ${skipped}`);
process.exit(skipped > 0 ? 3 : 0);
