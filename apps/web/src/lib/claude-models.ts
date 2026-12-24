import { cacheLife } from "next/cache";
import { CLAUDE_CODE_MODELS, newestClaude } from "./claude-code-models";

/** Claude's newest Opus, Sonnet and Haiku, from OpenRouter's public model list (no key needed), refreshed hourly.
 * Claude Code has no command that lists models, and its own "opus" shortcut lags behind new releases. */
export async function latestClaudeModels() {
  "use cache";
  cacheLife("hours");
  const r = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r?.ok) return CLAUDE_CODE_MODELS;
  const { data } = (await r.json()) as { data?: { id: string }[] };
  return newestClaude((data ?? []).map((m) => m.id));
}
