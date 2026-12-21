import fs from "node:fs";
import path from "node:path";
import { PACKAGE_ROOT } from "./paths.js";

export const CATALOG_PATH = path.join(PACKAGE_ROOT, "catalogs", "closeout-tools.json");

function loadCatalog() {
  const raw = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  if (!raw || raw.version !== 1 || !Array.isArray(raw.tools)) {
    throw new Error(`invalid closeout tool catalog: ${CATALOG_PATH}`);
  }
  return Object.freeze(raw);
}

export const CATALOG = loadCatalog();
export const TOOLS = Object.freeze(CATALOG.tools);
export const TOOL_NAMES = Object.freeze(TOOLS.map((t) => t.name));

export function toolByName(name) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new Error(`unknown closeout tool: ${name}`);
  return tool;
}
