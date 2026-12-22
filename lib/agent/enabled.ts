import "server-only";

export function skillAgentEnabled() {
  return process.env.ENABLE_SKILL_AGENT === "true";
}
