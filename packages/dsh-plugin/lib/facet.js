import { normalizeConfig } from "./config.js";
import { TOOLS } from "./catalog.js";
import { listSkills } from "./skills.js";
import { executableToolDefinition } from "./tools.js";

export const TOOL_API = Object.freeze({ apiVersion: "tools.dsh/v1alpha1", kind: "Tool" });
export const SKILL_API = Object.freeze({ apiVersion: "skills.dsh/v1alpha1", kind: "Skill" });

/** DSH Standard v0.15 host facet: publishes catalog tools as ToolHandler extensions. */
export function createFacet() {
  let state = { active: false, tools: [], skills: [] };
  let disposers = [];

  async function activate(context) {
    const config = normalizeConfig(context?.config && typeof context.config === "object" ? context.config : {});
    if (!config.enabled) return () => {};
    const published = { tools: [], skills: [] };
    const local = [];
    const publish = (reference, name, handler) => {
      const dispose = context.extensions.publish(reference, name, handler);
      if (typeof dispose === "function") local.push(dispose);
    };

    for (const tool of TOOLS) {
      const handler = Object.freeze({ resolve: () => executableToolDefinition(tool, config) });
      publish(TOOL_API, tool.name, handler);
      published.tools.push(tool.name);
    }

    const agreed =
      typeof context.protocols?.agreement === "function" ? context.protocols.agreement(SKILL_API) : undefined;
    if (agreed) {
      for (const skill of listSkills()) {
        publish(SKILL_API, skill.name, null);
        published.skills.push(skill.name);
      }
    }

    disposers = local;
    state = { active: true, ...published };
    const disposeAll = () => {
      for (const d of disposers.splice(0).reverse()) {
        try {
          d();
        } catch {
          /* ignore */
        }
      }
      state = { active: false, tools: [], skills: [] };
    };
    if (context.scope && typeof context.scope.add === "function") context.scope.add(disposeAll);
    return disposeAll;
  }

  async function deactivate() {
    for (const d of disposers.splice(0).reverse()) {
      try {
        d();
      } catch {
        /* ignore */
      }
    }
    state = { active: false, tools: [], skills: [] };
  }

  function snapshot() {
    const extensions = [
      ...state.tools.map((name) => ({ apiVersion: TOOL_API.apiVersion, kind: "Tool", name, status: { state: "available" } })),
      ...state.skills.map((name) => ({ apiVersion: SKILL_API.apiVersion, kind: "Skill", name, status: { state: "available" } })),
    ];
    return { state: state.active ? "active" : "degraded", extensions };
  }

  return { activate, deactivate, snapshot };
}

export const facet = createFacet();
export default facet;
