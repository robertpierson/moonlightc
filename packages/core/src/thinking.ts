// "How hard should it think?": the same six levels for every model. Each one becomes the closest setting the company's
// API really has. APIs refuse a level the model doesn't know, so only documented ones are sent, and where a model has no
// setting, or fewer steps than six, the level is said in words instead (note).
// Claude 4.6+: adaptive thinking + effort (newest Claude models reject "thinking off" and sampling settings).
// Gemini 3: thinkingLevel. Gemini 2.5: a thinking token budget. OpenAI reasoning models: reasoningEffort.

export const EFFORTS = [
  { id: "min", name: "Very low", hint: "Answers right away." },
  { id: "low", name: "Low", hint: "A quick look, then a short answer." },
  { id: "medium", name: "Medium", hint: "Good for most things." },
  { id: "high", name: "High", hint: "Thinks it through and checks itself." },
  { id: "xhigh", name: "Max", hint: "For hard problems. Slower." },
  { id: "max", name: "Ultra", hint: "Drafts, checks its own work, then answers. Slowest, uses the most." },
] as const;
export type Effort = (typeof EFFORTS)[number]["id"];

/** A saved level, also from before there were six ("off"). Undefined: the model decides. */
export const readEffort = (level?: string): Effort | undefined => (level === "off" ? "min" : EFFORTS.find((e) => e.id === level)?.id);

const SAY: Record<Effort, string> = {
  min: "Effort: very low. Answer right away with the shortest answer that is correct.",
  low: "Effort: low. Think briefly and keep the answer short.",
  medium: "",
  high: "Effort: high. Think it through before you answer and check your answer.",
  xhigh: "Effort: very high. Think deeply first, weigh more than one approach and check every step.",
  max: "Effort: maximum. Take all the time you need. Work through every part, compare approaches, draft an answer, then look for mistakes in it and fix them before you reply.",
};

const claudeAdaptive = (id: string) => /claude-(opus|sonnet|haiku|fable|mythos)-(4-[6-9]|[5-9])/.test(id);
const claudeNoXhigh = (id: string) => /claude-(opus|sonnet)-4-6/.test(id);
const gemini3 = (id: string) => /gemini-[3-9]/.test(id);
const gemini25 = (id: string) => /gemini-2\.5/.test(id);
const openaiReasoning = (id: string) => /^(gpt-[5-9]|o\d)/.test(id) && !/chat|-pro|^o1-(mini|preview)/.test(id);

/** The company's own value for a level, or undefined when the model has no such setting. */
function native(providerId: string, modelId: string, level: Effort): string | number | undefined {
  if (providerId === "anthropic" && claudeAdaptive(modelId)) return level === "min" ? "low" : level === "xhigh" && claudeNoXhigh(modelId) ? "high" : level;
  const three = level === "min" ? "low" : level === "xhigh" || level === "max" ? "high" : level;
  if (providerId === "google" && gemini3(modelId)) return three;
  if (providerId === "google" && gemini25(modelId))
    // Flash can think not at all; Pro always thinks a little.
    return { min: /flash/.test(modelId) ? 0 : 512, low: 1024, medium: 8192, high: 16384, xhigh: 24576, max: /pro/.test(modelId) ? 32768 : 24576 }[level];
  if (providerId === "openai" && openaiReasoning(modelId)) return three;
}

/** What to send for a chosen level: the company's setting, words where that isn't enough, and whether this model refuses temperature. */
export function thinkingOptions(providerId: string, modelId: string, chosen?: string): { providerOptions?: Record<string, Record<string, unknown>>; noTemperature: boolean; effort?: string; note?: string } {
  // Claude Code (on this PC or the home PC) takes the same effort levels as Claude itself.
  if (providerId === "claude-code" || (providerId === "home-pc" && modelId.startsWith("claude-code:"))) return thinkingOptions("anthropic", modelId.replace(/^claude-code:/, ""), chosen);
  const noTemperature = providerId === "anthropic" && claudeAdaptive(modelId) && !/4-6/.test(modelId);
  const level = readEffort(chosen);
  if (!level) return { noTemperature };
  const value = native(providerId, modelId, level);
  // The level next to it, toward the middle: when both send the same value, only the words tell them apart.
  const next = { min: "low", low: "medium", medium: "medium", high: "medium", xhigh: "high", max: "xhigh" } as const;
  // Ultra always gets its words too: the draft and the check are what set it apart.
  const note = level === "max" || value === undefined || value === native(providerId, modelId, next[level]) ? SAY[level] || undefined : undefined;
  if (value === undefined) return { noTemperature, note };
  if (providerId === "anthropic") return { noTemperature, note, effort: String(value), providerOptions: { anthropic: { thinking: { type: "adaptive" }, effort: value } } };
  if (providerId === "google") return { noTemperature, note, providerOptions: { google: { thinkingConfig: typeof value === "number" ? { thinkingBudget: value } : { thinkingLevel: value } } } };
  return { noTemperature, note, providerOptions: { openai: { reasoningEffort: value } } };
}
