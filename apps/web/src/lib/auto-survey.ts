import type { AutoPicks, TaskKind } from "./auto-model";

// Auto model's three-question setup: guess good picks from model names, since providers don't label tiers.
// ponytail: name keywords, refine if people report odd picks.

export type Goal = "quality" | "balanced" | "cheap";
type M = { id: string; name: string; connectionId: string; local?: boolean };

const TOP = /\b(opus|gpt-5(?![\w.-]*(mini|nano))|o3(?!-mini)|gemini[\w.-]*pro|grok-4|deepseek-r1|sonnet)\b/i;
const MID = /\b(sonnet|gpt-4\.1(?!-(mini|nano))|gpt-4o(?!-mini)|gemini[\w.-]*flash(?!-lite)|grok-3|mistral-large|deepseek-(v3|chat)|llama-3\.3-70b|qwen[\w.-]*(72b|max))\b/i;
const CHEAP = /\b(haiku|mini|nano|flash-lite|lite|small|8b|7b|3b|1b|instant)\b/i;
const CODE = /\b(coder|codex|code|devstral|codestral)\b/i;
const VISION = /\b(vision|vl|gpt-4o|gpt-4\.1|gpt-5|claude|sonnet|opus|haiku|gemini|llava|pixtral|grok-4)\b/i;

const text = (m: M) => `${m.id} ${m.name}`;
const tier = (m: M) => (CHEAP.test(text(m)) ? 0 : TOP.test(text(m)) ? 2 : MID.test(text(m)) ? 1 : 0.5);

function best(models: M[], score: (m: M) => number) {
  return models.reduce<M | undefined>((a, m) => (!a || score(m) > score(a) ? m : a), undefined);
}

/** Picks per task for a goal. Quick answers always get a fast model; pictures need one that sees images. */
export function suggestPicks(models: M[], goal: Goal, code: boolean): AutoPicks {
  if (!models.length) return {};
  const want = goal === "quality" ? 2 : goal === "balanced" ? 1 : 0;
  const near = (m: M) => -Math.abs(tier(m) - want) + (m.local && goal === "cheap" ? 0.3 : 0);
  const ref = (m?: M) => m && { connectionId: m.connectionId, modelId: m.id };
  const picks: Partial<Record<TaskKind, ReturnType<typeof ref>>> = {
    everyday: ref(best(models, near)),
    thinking: ref(best(models, (m) => tier(m) + (goal === "cheap" ? near(m) : 0))),
    quick: ref(best(models, (m) => -tier(m))),
    coding: ref(best(models, (m) => near(m) + (code && CODE.test(text(m)) ? 1.5 : 0) + (/sonnet|opus|gpt-5/i.test(text(m)) ? 0.5 : 0))),
    vision: ref(best(models.filter((m) => VISION.test(text(m))), near)),
  };
  return picks as AutoPicks;
}
