import { TOOLS, toolByName } from "./catalog.js";
import { ScanError, runScan } from "./scanner.js";
import { listSkills, readSkillDoc } from "./skills.js";

function err(code, message) {
  return { ok: false, error: { code, message: String(message) } };
}

function assertKeys(args, allowed) {
  if (!args || typeof args !== "object" || Array.isArray(args)) return err("INVALID_ARGUMENT", "arguments must be an object");
  for (const k of Object.keys(args)) {
    if (!allowed.includes(k)) return err("INVALID_ARGUMENT", `unknown argument: ${k}`);
  }
  return null;
}

const SCAN_KEYS = ["date", "scope", "repo", "output", "include_markdown"];

export const TOOL_EXECUTORS = Object.freeze({
  worktree_closeout_scan: async (args, config, signal) => {
    const bad = assertKeys(args, SCAN_KEYS);
    if (bad) return bad;
    try {
      const data = await runScan(args, config, signal);
      return { ok: true, data };
    } catch (e) {
      if (e instanceof ScanError) return err(e.code, e.message);
      return err("SCANNER_FAILED", e && e.message ? e.message : String(e));
    }
  },
  closeout_skills_list: async (args) => {
    const bad = assertKeys(args, []);
    if (bad) return bad;
    return { ok: true, data: { ok: true, skills: listSkills() } };
  },
  closeout_skill_read: async (args) => {
    const bad = assertKeys(args, ["name", "include_asset_list"]);
    if (bad) return bad;
    if (typeof args.name !== "string" || args.name === "") {
      return err("INVALID_ARGUMENT", "name is required");
    }
    if (args.include_asset_list !== undefined && typeof args.include_asset_list !== "boolean") {
      return err("INVALID_ARGUMENT", "include_asset_list must be boolean");
    }
    try {
      const data = readSkillDoc(args.name, { include_asset_list: args.include_asset_list === true });
      return { ok: true, data: { ok: true, ...data } };
    } catch (e) {
      const message = e && e.message ? e.message : String(e);
      return err(message.startsWith("unknown skill:") ? "SKILL_NOT_FOUND" : "SKILL_READ_FAILED", message);
    }
  },
});

export function toolResultText(name, data) {
  if (!data) return "";
  if (data.ok === false && data.error) return `${data.error.code}: ${data.error.message}`;
  if (name === "closeout_skills_list") {
    return `Bundled skills (${data.skills.length}):\n` + data.skills.map((s) => `- ${s.name}: ${s.description}`).join("\n");
  }
  if (name === "closeout_skill_read") {
    const assets = Array.isArray(data.assets) ? `\nassets: ${data.assets.join(", ") || "(none)"}` : "";
    return `Skill ${data.name} (${data.entry}, ${data.bytes} bytes)${assets}\n\n${data.content}`;
  }
  if (name === "worktree_closeout_scan") {
    const s = data.summary || {};
    return [
      `Closeout artifact: ${data.artifactPath}`,
      `status=${s.status ?? "?"} date=${s.date_scope ?? "?"} scope=${s.scan_scope ?? "?"}`,
      `safe_prune=${s.safe_prune_count ?? "?"} ready_to_merge=${s.ready_to_merge_count ?? "?"} blocked=${s.blocked_count ?? "?"} orphaned=${s.orphaned_count ?? "?"}`,
      data.markdownPreview ? `\n${data.markdownPreview}` : "",
    ].join("\n").trim();
  }
  return JSON.stringify(data);
}

export async function runTool(name, args, config, signal) {
  const tool = toolByName(name);
  const fn = TOOL_EXECUTORS[tool.executor];
  if (typeof fn !== "function") return { ok: false, data: err("TOOL_FAILED", `no executor: ${tool.executor}`), text: "" };
  const r = await fn(args ?? {}, config, signal);
  return { ok: r.ok === true, data: r.data ?? r, text: toolResultText(name, r.data ?? r) };
}

function isConcurrencySafe(tool) {
  return tool.name === "worktree_closeout_scan" ? () => false : () => true;
}

/** Publish the catalog tools on the DSH/Cordis host tools registry. Returns disposers. */
export function registerCordisTools(ctx, config) {
  const tools = ctx?.tools;
  if (!tools || typeof tools.register !== "function") {
    throw new Error("DSH tools service is unavailable (ctx.tools.register missing)");
  }
  const disposers = [];
  for (const tool of TOOLS) {
    const registered = tools.register({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
      output: {
        schema: tool.output,
        render: (_args, value) => [{ type: "text", text: toolResultText(tool.name, value) }],
      },
      isConcurrencySafe: isConcurrencySafe(tool),
      async execute(args = {}, execCtx = {}) {
        const r = await runTool(tool.name, args, config, execCtx?.signal);
        return r.data;
      },
    });
    const dispose =
      typeof registered === "function"
        ? registered
        : registered && typeof registered.dispose === "function"
          ? () => registered.dispose()
          : () => {};
    disposers.push(dispose);
  }
  return disposers;
}

/** Build the portable dsh-std ExecutableToolDefinition for one catalog tool. */
export function executableToolDefinition(tool, config) {
  if (!tool || typeof tool.name !== "string") throw new Error("catalog tool required");
  return Object.freeze({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
    output: tool.output,
    isConcurrencySafe: isConcurrencySafe(tool),
    async execute(input = {}, context = {}) {
      const r = await runTool(tool.name, input, config, context?.signal);
      return { data: r.data, content: [{ type: "text", text: r.text }] };
    },
  });
}
