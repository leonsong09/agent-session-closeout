import os from "node:os";
import path from "node:path";

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  registerSkills: true,
  pythonPath: "",
  codexHome: "",
  timeoutMs: 30000,
  maxOutputBytes: 262144,
  allowedOutputRoots: Object.freeze([]),
});

function clampInt(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function stringList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((v) => typeof v === "string" && path.isAbsolute(v));
}

export function normalizeConfig(raw = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const merged = { ...DEFAULT_CONFIG, ...src };
  return Object.freeze({
    enabled: Boolean(merged.enabled),
    registerSkills: Boolean(merged.registerSkills),
    pythonPath: typeof merged.pythonPath === "string" ? merged.pythonPath.trim() : "",
    codexHome: typeof merged.codexHome === "string" ? merged.codexHome.trim() : "",
    timeoutMs: clampInt(merged.timeoutMs, DEFAULT_CONFIG.timeoutMs, 1000, 120000),
    maxOutputBytes: clampInt(merged.maxOutputBytes, DEFAULT_CONFIG.maxOutputBytes, 16384, 2097152),
    allowedOutputRoots: Object.freeze(stringList(merged.allowedOutputRoots)),
  });
}

export function homeDir(env = process.env) {
  return env.HOME || env.USERPROFILE || os.homedir();
}
