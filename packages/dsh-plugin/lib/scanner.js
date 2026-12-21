import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { defaultScanDir, realpath, skillsRoot } from "./paths.js";

const execFileP = promisify(execFile);
const PY_MIN = [3, 9];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PREVIEW_LIMIT = 32 * 1024;
const STDOUT_LIMIT = 4096;
const INPUT_KEYS = ["date", "scope", "repo", "output", "include_markdown"];
let pythonCache = null;

export class ScanError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ScanError";
    this.code = code;
  }
}

function todayLocal() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isValidDate(text) {
  if (typeof text !== "string" || !DATE_RE.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function checkPython(cand) {
  try {
    const out = execFileSync(
      cand,
      ["-c", "import sys; print('%d.%d' % sys.version_info[:2])"],
      { encoding: "utf8", timeout: 5000, windowsHide: true, shell: false, stdio: ["ignore", "pipe", "ignore"] },
    );
    const m = /^(\d+)\.(\d+)/.exec(out.trim());
    if (!m) return null;
    const major = Number(m[1]);
    const minor = Number(m[2]);
    if (major > PY_MIN[0] || (major === PY_MIN[0] && minor >= PY_MIN[1])) return true;
  } catch {
    /* candidate missing or unusable */
  }
  return false;
}

export function findPython(config) {
  const candidates = [
    config.pythonPath,
    process.env.CLOSEOUT_PYTHON,
    process.env.DSH_PYTHON,
    "python3",
    "python",
  ].filter((v) => typeof v === "string" && v.trim() !== "");
  const key = candidates.join("\u0000");
  if (pythonCache && pythonCache.key === key) return pythonCache.bin;
  for (const cand of candidates) {
    if (checkPython(cand)) {
      pythonCache = { key, bin: cand };
      return cand;
    }
  }
  throw new ScanError(
    "PYTHON_NOT_FOUND",
    "No Python 3.9+ interpreter found. Install Python 3.9+, or set config.pythonPath / CLOSEOUT_PYTHON.",
  );
}

function validateRepo(repo) {
  if (typeof repo !== "string" || repo.trim() === "" || repo.includes("\u0000")) {
    throw new ScanError("INVALID_ARGUMENT", "repo must be a non-empty absolute path without NUL bytes");
  }
  if (!path.isAbsolute(repo)) throw new ScanError("INVALID_ARGUMENT", `repo must be an absolute path: ${repo}`);
  let st;
  try {
    st = fs.statSync(repo);
  } catch {
    throw new ScanError("NOT_A_GIT_REPO", `repo path does not exist: ${repo}`);
  }
  if (!st.isDirectory()) throw new ScanError("NOT_A_GIT_REPO", `repo path is not a directory: ${repo}`);
  try {
    execFileSync("git", ["-C", repo, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      timeout: 5000,
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    throw new ScanError("NOT_A_GIT_REPO", `not a Git repository: ${repo}`);
  }
}

function withinRoot(root, target) {
  let r = root;
  let t = target;
  if (process.platform === "win32") { r = r.toLowerCase(); t = t.toLowerCase(); }
  const rel = path.relative(r, t);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
function hasGitSegment(p) {
  return p.split(path.sep).some((seg) => seg.replace(/[. ]+$/, "").toLowerCase() === ".git");
}
function realOrResolved(p) {
  try { return realpath(p); } catch { return path.resolve(p); }
}
function validateOutput(output, config) {
  if (typeof output !== "string" || output.trim() === "" || output.includes("\u0000")) {
    throw new ScanError("INVALID_ARGUMENT", "output must be a non-empty absolute .md path without NUL bytes");
  }
  if (!path.isAbsolute(output)) throw new ScanError("INVALID_ARGUMENT", `output must be an absolute path: ${output}`);
  if (path.extname(output).toLowerCase() !== ".md") {
    throw new ScanError("INVALID_ARGUMENT", `output must end with .md: ${output}`);
  }
  const resolved = path.resolve(output);
  if (hasGitSegment(resolved)) {
    throw new ScanError("OUTPUT_PATH_DENIED", `output must not be inside .git: ${output}`);
  }
  let st = null;
  try { st = fs.lstatSync(resolved); }
  catch (e) { if (e.code !== "ENOENT") throw new ScanError("OUTPUT_PATH_DENIED", `cannot stat output: ${output}`); }
  if (st && st.isSymbolicLink()) {
    throw new ScanError("OUTPUT_PATH_DENIED", `output must not be a symbolic link: ${output}`);
  }
  const roots = [defaultScanDir(config), os.tmpdir(), ...config.allowedOutputRoots].map(realOrResolved);
  let anc = path.dirname(resolved);
  while (anc !== path.dirname(anc) && !fs.existsSync(anc)) anc = path.dirname(anc);
  const ancestorReal = realOrResolved(anc);
  const projected = path.join(ancestorReal, path.relative(anc, resolved));
  const targetReal = st ? realOrResolved(resolved) : projected;
  if (hasGitSegment(targetReal)) throw new ScanError("OUTPUT_PATH_DENIED", `output must not be inside .git: ${output}`);
  if (!roots.some((r) => withinRoot(r, targetReal))) {
    throw new ScanError(
      "OUTPUT_PATH_DENIED",
      `output must stay under ${defaultScanDir(config)}, the system temp dir, or config.allowedOutputRoots: ${output}`,
    );
  }
  return resolved;
}

function unquote(v) {
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) return v.slice(1, -1);
  return v;
}

export function parseArtifactFrontmatter(text) {
  const out = {};
  if (!text.startsWith("---")) return out;
  const end = text.indexOf("\n---", 3);
  if (end < 0) return out;
  for (const line of text.slice(3, end).split(/\r?\n/)) {
    const m = /^([A-Za-z0-9_-]+):\s?(.*)$/.exec(line.trim());
    if (!m) continue;
    let v = unquote(m[2].trim());
    if (/^-?\d+$/.test(v)) v = Number(v);
    else if (v === "true") v = true;
    else if (v === "false") v = false;
    out[m[1]] = v;
  }
  return out;
}

function bound(text, n) {
  const s = String(text ?? "");
  return s.length > n ? s.slice(0, n) : s;
}

export async function runScan(input, config, signal) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ScanError("INVALID_ARGUMENT", "arguments must be an object");
  }
  for (const key of Object.keys(input)) {
    if (!INPUT_KEYS.includes(key)) throw new ScanError("INVALID_ARGUMENT", `unknown argument: ${key}`);
  }
  if (input.date !== undefined && !isValidDate(input.date)) {
    throw new ScanError("INVALID_ARGUMENT", `date must be a real calendar date in YYYY-MM-DD form: ${input.date}`);
  }
  const date = input.date ?? todayLocal();
  if (input.scope !== "repo" && input.scope !== "all") {
    throw new ScanError("INVALID_ARGUMENT", 'scope must be "repo" or "all"');
  }
  if (input.scope === "repo") {
    if (!input.repo) throw new ScanError("INVALID_ARGUMENT", "repo is required when scope=repo");
    validateRepo(input.repo);
  } else if (input.repo !== undefined) {
    throw new ScanError("INVALID_ARGUMENT", "repo must not be provided when scope=all");
  }
  let outputPath = null;
  if (input.output !== undefined) outputPath = validateOutput(input.output, config);

  const script = path.join(skillsRoot(), "worktree-closeout", "scripts", "scan_closeout.py");
  if (!fs.existsSync(script)) throw new ScanError("SCANNER_FAILED", `bundled scanner missing: ${script}`);
  const python = findPython(config);

  const argv = ["-X", "utf8", script, "--date", date, "--scope", input.scope];
  if (input.scope === "repo") argv.push("--repo", input.repo);
  if (outputPath) argv.push("--output", outputPath);
  const env = { ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" };
  if (config.codexHome) env.CODEX_HOME = config.codexHome;

  let res;
  try {
    res = await execFileP(python, argv, {
      encoding: "utf8",
      timeout: config.timeoutMs,
      maxBuffer: config.maxOutputBytes,
      windowsHide: true,
      shell: false,
      env,
      signal,
    });
  } catch (err) {
    if (err && (err.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" || err.code === "ERR_CHILD_PROCESS_STDIO_BUFFER_MAX")) {
      throw new ScanError("SCANNER_OUTPUT_LIMIT", `scanner output exceeded ${config.maxOutputBytes} bytes`);
    }
    if (err && (err.name === "AbortError" || err.signal === "SIGTERM" || err.killed)) {
      const code = err.name === "AbortError" ? "SCANNER_ABORTED" : "SCANNER_TIMEOUT";
      throw new ScanError(code, `scanner stopped (${code}) after ${config.timeoutMs} ms`);
    }
    const detail = bound(String(err && (err.stderr || err.message || err)), 1500);
    throw new ScanError("SCANNER_FAILED", `scan_closeout.py failed: ${detail}`);
  }

  const stdoutFull = String(res.stdout ?? "");
  const stderr = String(res.stderr ?? "");
  const m = /Wrote closeout artifact:\s*(.+)$/m.exec(stdoutFull.replace(/\r/g, ""));
  let artifactPath = m ? m[1].trim() : outputPath;
  if (!artifactPath) {
    throw new ScanError("ARTIFACT_MISSING", `scanner did not report an artifact path. stdout=${bound(stdoutFull, 300)} stderr=${bound(stderr, 300)}`);
  }
  artifactPath = path.resolve(artifactPath);
  if (!fs.existsSync(artifactPath)) {
    throw new ScanError("ARTIFACT_MISSING", `scanner reported an artifact that does not exist: ${artifactPath}`);
  }
  const markdown = fs.readFileSync(artifactPath, "utf8");
  const includeMarkdown = input.include_markdown === true;
  return {
    ok: true,
    artifactPath,
    summary: parseArtifactFrontmatter(markdown),
    stdout: bound(stdoutFull, STDOUT_LIMIT),
    markdownPreview: includeMarkdown ? bound(markdown, PREVIEW_LIMIT) : "",
    truncated: stdoutFull.length > STDOUT_LIMIT || (includeMarkdown && markdown.length > PREVIEW_LIMIT),
  };
}
