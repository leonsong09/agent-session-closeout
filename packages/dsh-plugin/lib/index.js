import { normalizeConfig } from "./config.js";
import { installSkillProvider } from "./provider.js";
import { registerCordisTools } from "./tools.js";

export const name = "agent-session-closeout-dsh";
// Only "tools" is required. "skills" is attached softly via ctx.inject so a
// profile without a skills service never leaves this plugin pending.
export const inject = ["tools"];

function warn(message, error) {
  try {
    console.warn(`[agent-session-closeout-dsh] ${message}:`, error && error.message ? error.message : String(error ?? ""));
  } catch {
    /* ignore logging failures */
  }
}

export function apply(ctx, rawConfig = {}) {
  const config = normalizeConfig(rawConfig && typeof rawConfig === "object" ? rawConfig : {});
  if (!config.enabled) return;

  let toolDisposers = [];
  try {
    toolDisposers = registerCordisTools(ctx, config);
  } catch (e) {
    warn("tools registration failed", e);
  }

  if (config.registerSkills && typeof ctx.inject === "function") {
    try {
      ctx.inject(["skills"], (skillCtx) => {
        try {
          const dispose = installSkillProvider(skillCtx?.skills);
          if (typeof dispose !== "function") {
            warn("skills service has no registerProvider; skill tools remain available", null);
            return;
          }
          // Cordis effect(setup) runs setup() immediately and treats its return
          // value as the disposer; pass a function that RETURNS the disposer.
          if (typeof skillCtx.effect === "function") skillCtx.effect(() => dispose);
          else if (typeof skillCtx.on === "function") skillCtx.on("dispose", dispose);
          else if (typeof ctx.on === "function") ctx.on("dispose", dispose);
        } catch (e) {
          warn("skills provider registration failed", e);
        }
      });
    } catch (e) {
      warn("skills injection failed", e);
    }
  }

  if (typeof ctx.effect === "function") {
    for (const dispose of toolDisposers) ctx.effect(() => dispose);
  } else if (typeof ctx.on === "function") {
    for (const dispose of toolDisposers) ctx.on("dispose", dispose);
  }
}
