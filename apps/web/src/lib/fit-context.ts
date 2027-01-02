// Models on this PC have a small memory (the engine starts them with 16k or 32k tokens). A long chat, or a turn whose web
// pages and tool results pile up, can go past it, and then the engine refuses the whole request. Before each request,
// and before each step of a turn, this makes what goes to the model fit, oldest and bulkiest first:
//   1. older tool results (web pages, file reads) shrink to their start
//   2. the newest tool results shrink to what fits
//   3. long text in older messages keeps its start and end
//   4. the oldest messages are left out (whole turns, so tool calls stay with their results)
//   5. a single message bigger than everything else keeps its start and end
// The person still sees everything; only the copy sent to the model is cut, and the model is told where.

import type { ModelMessage } from "ai";

/** Tokens are counted roughly from letters. Code and markup run about 3 letters a token, so 3 errs on the safe side. */
export const LETTERS_PER_TOKEN = 3;
export const tokensOf = (v: unknown) => Math.ceil((typeof v === "string" ? v.length : JSON.stringify(v ?? "").length) / LETTERS_PER_TOKEN);

const CUT = (n: number) => `\n[Cut here to fit the model's memory: ${n} more letters left out.]\n`;

/** Keeps the start (and, for text that ends on what matters, the end) of a long text. */
export function shorten(text: string, letters: number, keepEnd = false): string {
  if (text.length <= letters) return text;
  const room = Math.max(200, letters - 80);
  if (!keepEnd) return text.slice(0, room) + CUT(text.length - room);
  const head = Math.ceil(room * 0.6);
  const tail = room - head;
  return text.slice(0, head) + CUT(text.length - room) + text.slice(text.length - tail);
}

type Part = { type: string; [k: string]: unknown };

/** The text inside one tool result's output, shortened, in the same shape. Pictures stay as they are. */
function shrinkOutput(output: unknown, letters: number): unknown {
  const o = output as { type?: string; value?: unknown } | undefined;
  if (!o || typeof o !== "object") return output;
  if (o.type === "text" || o.type === "error-text") return { ...o, value: shorten(String(o.value ?? ""), letters) };
  if (o.type === "json" || o.type === "error-json") {
    const s = JSON.stringify(o.value ?? null);
    return s.length <= letters ? o : { type: "text", value: shorten(s, letters) };
  }
  if (o.type === "content" && Array.isArray(o.value)) {
    const texts = (o.value as Part[]).filter((p) => p.type === "text").length || 1;
    return { ...o, value: (o.value as Part[]).map((p) => (p.type === "text" ? { ...p, text: shorten(String(p.text ?? ""), Math.floor(letters / texts)) } : p)) };
  }
  return output;
}

const lettersOf = (v: unknown) => (typeof v === "string" ? v.length : JSON.stringify(v ?? "").length);

function shrinkTools(m: ModelMessage, letters: number): ModelMessage {
  if (m.role !== "tool" || !Array.isArray(m.content)) return m;
  return { ...m, content: m.content.map((p) => (p.type === "tool-result" && lettersOf(p.output) > letters ? { ...p, output: shrinkOutput(p.output, letters) as typeof p.output } : p)) } as ModelMessage;
}

function shrinkText(m: ModelMessage, letters: number): ModelMessage {
  if (typeof m.content === "string") return { ...m, content: shorten(m.content, letters, true) } as ModelMessage;
  if (!Array.isArray(m.content)) return m;
  return { ...m, content: (m.content as Part[]).map((p) => (p.type === "text" ? { ...p, text: shorten(String(p.text ?? ""), letters, true) } : p)) } as ModelMessage;
}

/** Where each whole turn starts: a message of the person's (tool calls stay with their results). */
const turnStarts = (msgs: ModelMessage[]) => msgs.flatMap((m, i) => (m.role === "user" ? [i] : []));

export interface Fit {
  messages: ModelMessage[];
  /** Something was cut or left out. */
  cut: boolean;
}

/**
 * Makes messages fit in `budget` tokens. `fixed` is what goes along anyway (instructions and tool descriptions).
 * The person's latest message always stays, and so does everything after it, at least in part.
 */
export function fitMessages(messages: ModelMessage[], budget: number, fixed = 0): Fit {
  const room = Math.max(256, budget - fixed);
  const total = (ms: ModelMessage[]) => tokensOf(ms);
  let msgs = messages;
  if (total(msgs) <= room) return { messages: msgs, cut: false };
  const lastUser = msgs.findLastIndex((m) => m.role === "user");
  const L = (t: number) => Math.max(600, Math.floor(t * LETTERS_PER_TOKEN));

  // 1. Tool results before the latest message of the person: a short start is enough to remember what came back.
  msgs = msgs.map((m, i) => (i < lastUser ? shrinkTools(m, L(Math.min(400, room * 0.03))) : m));
  // 2. Tool results in this turn: oldest first, down to a share of the room that still leaves space for the answer.
  for (let share = 0.35; share >= 0.05 && total(msgs) > room; share /= 2) {
    const tools = msgs.flatMap((m, i) => (i > lastUser && m.role === "tool" ? [i] : [])).length || 1;
    msgs = msgs.map((m, i) => (i > lastUser ? shrinkTools(m, L((room * share) / tools)) : m));
  }
  // 3. Long text in older messages keeps its start and end.
  for (let share = 0.2; share >= 0.02 && total(msgs) > room; share /= 2) msgs = msgs.map((m, i) => (i < lastUser ? shrinkText(m, L(room * share)) : m));
  // 4. The oldest turns are left out, whole.
  let dropped = 0;
  while (total(msgs) > room) {
    const starts = turnStarts(msgs);
    if (starts.length < 2) break;
    dropped += starts[1];
    msgs = msgs.slice(starts[1]);
  }
  if (dropped) {
    const first = msgs[0];
    const note = `[${dropped} earlier message${dropped === 1 ? " was" : "s were"} left out to fit the model's memory.]\n\n`;
    msgs = [typeof first.content === "string" ? ({ ...first, content: note + first.content } as ModelMessage) : ({ ...first, content: [{ type: "text", text: note }, ...(first.content as Part[])] } as ModelMessage), ...msgs.slice(1)];
  }
  // 5. What's left is one turn that is still too big: its text keeps its start and end.
  for (let share = 0.5; share >= 0.05 && total(msgs) > room; share /= 2) msgs = msgs.map((m) => shrinkTools(shrinkText(m, L(room * share)), L(room * share * 0.5)));
  return { messages: msgs, cut: true };
}

// ---- How big the model's memory is ----

const known = new Map<string, number>();
const keyOf = (providerId: string, modelId: string) => `${providerId}:${modelId}`;

/** The size an engine or server said it has, in an error like "exceeds the available context size (16384 tokens)". */
export function sizeFromError(message: string): number | undefined {
  const m = /available context size \((\d+) tokens?\)|context (?:length|window|size)(?: of| is)? (\d+)|maximum context length is (\d+)/i.exec(message);
  const n = Number(m?.[1] ?? m?.[2] ?? m?.[3]);
  return n > 0 ? n : undefined;
}
export const isOverflow = (message: string) => /exceeds the available context size|context (length|window) (exceeded|is exceeded)|maximum context length|too many tokens|prompt is too long|context size exceeded/i.test(message);

export function rememberSize(providerId: string, modelId: string, size: number) {
  known.set(keyOf(providerId, modelId), size);
}

/** How many tokens the engine said the refused request had, as in "request (22403 tokens) exceeds ...". */
export function requestFromError(message: string): number | undefined {
  const m = /request \((\d+) tokens?\)|prompt (?:is|has|of) (\d+) tokens|(\d+) tokens? (?:in|for) (?:the|your) (?:prompt|request|messages)|requested (\d+) tokens/i.exec(message);
  const n = Number(m?.[1] ?? m?.[2] ?? m?.[3] ?? m?.[4]);
  return n > 0 ? n : undefined;
}

// Counting by letters is a guess: a model's own tokenizer, its chat template and the way it lays out tools can make
// the real count higher. Until a model says otherwise, assume a quarter more than the guess. When an engine refuses a
// request and says how big it really was, the guess for that model is corrected from then on.
export const DEFAULT_RATIO = 1.25;
const ratios = new Map<string, number>();
export const tokenRatio = (providerId: string, modelId: string) => ratios.get(keyOf(providerId, modelId)) ?? DEFAULT_RATIO;

/** `real` tokens were counted by the engine for a request guessed at `guessed`: guess bigger next time, never smaller. */
export function learnRatio(providerId: string, modelId: string, real: number, guessed: number) {
  if (!(real > 0 && guessed > 0)) return;
  const next = Math.min(4, Math.max(tokenRatio(providerId, modelId), (real / guessed) * 1.1));
  ratios.set(keyOf(providerId, modelId), next);
}

/** The budget, in guessed tokens, for what goes to a model with `size` tokens of memory. */
export const guessedBudget = (size: number, ratio: number) => Math.floor((size - answerRoom(size)) / ratio);

/** The memory the running model really has. Stjarna's engine and Ollama say; otherwise what was learned from an error. */
export async function contextSize(providerId: string, modelId: string, fetchFn: typeof fetch = fetch): Promise<number | undefined> {
  const got = known.get(keyOf(providerId, modelId));
  const ask = async (url: string, init?: RequestInit) => (await fetchFn(url, { ...init, signal: AbortSignal.timeout(1500) })).json();
  try {
    if (providerId === "engine") {
      const p = (await ask("http://127.0.0.1:39391/props")) as { n_ctx?: number; default_generation_settings?: { n_ctx?: number } };
      const n = Number(p.default_generation_settings?.n_ctx ?? p.n_ctx);
      if (n > 0) return n;
    }
    if (providerId === "ollama") {
      const ps = (await ask("http://127.0.0.1:11434/api/ps")) as { models?: { name?: string; model?: string; context_length?: number }[] };
      const m = ps.models?.find((x) => x.name === modelId || x.model === modelId);
      if (m?.context_length) return m.context_length;
    }
  } catch {
    // The model isn't running yet or doesn't say; fall back to what's known.
  }
  return got ?? (providerId === "engine" || providerId === "ollama" ? 16_384 : undefined);
}

/** Room for the answer itself, kept free when fitting. */
export const answerRoom = (size: number) => Math.min(4096, Math.max(1024, Math.floor(size * 0.2)));
