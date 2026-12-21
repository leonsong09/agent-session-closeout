import { listSkills, readSkillDoc } from "./skills.js";

export const PROVIDER_NAME = "agent-session-closeout-dsh";
export const BUNDLED_SKILL_RANK = 600;

function abortCheck(options, control) {
  if (options && typeof options.signal?.throwIfAborted === "function") options.signal.throwIfAborted();
  if (control && typeof control.signal?.throwIfAborted === "function") control.signal.throwIfAborted();
}

/** Read-only DSH SkillProvider: metadata on list(), SKILL.md body only when get() is called. */
export function createSkillProvider(control) {
  const entries = new Map(listSkills().map((s) => [s.name, s]));
  return {
    name: PROVIDER_NAME,
    async list(options = {}) {
      abortCheck(options, control);
      return Object.freeze(
        [...entries.values()].map((e) =>
          Object.freeze({
            name: e.name,
            description: e.description,
            invocation: Object.freeze({ modelInvocable: e.invocation.model, userInvocable: e.invocation.user }),
            source: "bundled",
            provider: PROVIDER_NAME,
            rank: BUNDLED_SKILL_RANK,
            locator: Object.freeze({ name: e.name }),
          }),
        ),
      );
    },
    async get(candidate, options = {}) {
      abortCheck(options, control);
      const name = candidate?.locator?.name ?? candidate?.name;
      if (typeof name !== "string" || !entries.has(name)) return undefined;
      const meta = entries.get(name);
      const doc = readSkillDoc(name);
      abortCheck(options, control);
      return Object.freeze({
        name: meta.name,
        description: meta.description,
        invocation: Object.freeze({ modelInvocable: meta.invocation.model, userInvocable: meta.invocation.user }),
        source: "bundled",
        provider: PROVIDER_NAME,
        path: doc.path,
        content: doc.content,
      });
    },
  };
}

/** Register the provider on DSH's native skills registry. Returns the disposer. */
export function installSkillProvider(registry) {
  if (!registry || typeof registry.registerProvider !== "function") return null;
  let provider;
  const dispose = registry.registerProvider((control) => {
    provider = createSkillProvider(control);
    return provider;
  });
  if (!provider) {
    if (typeof dispose === "function") dispose();
    throw new Error("DSH Skill registry did not create the provider synchronously");
  }
  return () => {
    if (typeof dispose === "function") dispose();
  };
}
