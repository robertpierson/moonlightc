import { askModel, type Picked } from "./ask";

// Models read the whole conversation again for every message, so a long one gets slow and expensive. Compacting turns
// the older messages into one short note. The model gets the note and the latest messages. You still see everything.

export interface Note {
  text: string;
  /** The last message the note covers. */
  upTo: string;
  /** How many messages it stands for. */
  count: number;
  /** When it was written. */
  at?: number;
}
export interface Said {
  id: string;
  who: "You" | "AI";
  text: string;
}

/** The latest messages always go along word for word. */
export const KEEP = 8;
/** Longest piece summed up in one go, in letters. */
const PIECE = 48_000;

const spot = (msgs: { id: string }[], note?: Note) => (note ? msgs.findIndex((m) => m.id === note.upTo) : -1);
/** The note, if what it covers is still there (editing an older message drops it). */
export const noteFor = (msgs: { id: string }[], note?: Note) => (spot(msgs, note) >= 0 ? note : undefined);
/** The messages the note doesn't cover: these go to the model in full. */
export const afterNote = <T extends { id: string }>(msgs: T[], note?: Note) => msgs.slice(spot(msgs, note) + 1);

const letters = (msgs: Said[]) => msgs.reduce((n, m) => n + m.text.length, 0);
/** Worth compacting by itself: a lot of older text rides along with every message. */
export const tooLong = (msgs: Said[], note: Note | undefined, max: number) => letters(afterNote(msgs, note).slice(0, -KEEP)) > max;

/** What to keep when compacting to fit a small model: letters of recent messages kept word for word, the size of one
 * piece the model can sum up at once, and room for the latest version of what's being built. */
export interface FitOptions {
  keepLetters: number;
  pieceLetters: number;
  fileLetters: number;
}

/** A small model's memory, in letters, split into those three (the rest is the note, instructions and the answer). */
export const fitFor = (contextTokens: number): FitOptions => ({ keepLetters: contextTokens * 0.75, pieceLetters: contextTokens * 1.2, fileLetters: contextTokens * 0.6 });

/** Where the kept part starts: the latest messages that fit `letters`, beginning at something you said. */
function cutFor(fresh: Said[], letters?: number): number {
  let cut = fresh.length - KEEP;
  if (letters !== undefined) {
    let n = 0;
    cut = fresh.length;
    while (cut > 0 && n + fresh[cut - 1].text.length <= letters) n += fresh[--cut].text.length;
    // Always keep your latest message and what follows it, even when that alone is more.
    const lastYou = fresh.findLastIndex((x) => x.who === "You");
    if (lastYou >= 0) cut = Math.min(cut, lastYou);
  }
  // What's left has to start with something you said, or a model can refuse it.
  while (cut > 0 && fresh[cut].who !== "You") cut--;
  return cut;
}

const FENCE = /```[^\n]*\n[\s\S]*?```/g;
const HAS_FENCE = /```[^\n]*\n[\s\S]*?```/;
/** The latest version of what's being built (code, a page, a document in a code block), from the messages left out, when the
 * kept ones don't have a newer one. Kept word for word, so a website in progress isn't lost to a summary. */
export function latestWork(left: Said[], kept: Said[], letters: number): string {
  if (letters <= 0 || kept.some((x) => x.who === "AI" && HAS_FENCE.test(x.text))) return "";
  const from = left.findLast((x) => x.who === "AI" && (x.text.match(FENCE)?.length ?? 0) > 0);
  if (!from) return "";
  const blocks = from.text.match(FENCE) ?? [];
  let out = "";
  // The biggest block is usually the thing itself; put it first so it survives a tight fit.
  for (const b of [...blocks].sort((a, z) => z.length - a.length)) {
    if (out.length + b.length > letters) {
      if (!out) out = `${b.slice(0, Math.max(0, letters - 120))}\n[The rest of this file didn't fit in the model's memory.]\n\`\`\``;
      break;
    }
    out += (out ? "\n\n" : "") + b;
  }
  return out;
}

/** When the model can't write the notes: what you asked, in your own words, so the chat can still go on. */
const outline = (left: Said[]) =>
  left
    .filter((x) => x.who === "You")
    .map((x) => `- You asked: ${x.text.replace(/\s+/g, " ").slice(0, 240)}`)
    .join("\n")
    .slice(0, 3000);

/**
 * Everything but the latest messages as one note, on top of the note so far. Nothing when there's too little to do.
 * With `fit` (small models), the model decides what matters, the latest messages kept whole are sized to its memory, the
 * latest version of what's being built goes along word for word, and a failed summary falls back to your own words.
 */
export async function compact(m: Picked, msgs: Said[], note: Note | undefined, signal: AbortSignal, fit?: FitOptions): Promise<Note | undefined> {
  const fresh = afterNote(msgs, note);
  const cut = cutFor(fresh, fit?.keepLetters);
  if (cut <= 0) return;
  const before = noteFor(msgs, note);
  const left = fresh.slice(0, cut);
  const all = left.map((x) => `${x.who}: ${x.text}`).join("\n\n");
  const piece = Math.max(4000, Math.floor(fit?.pieceLetters ?? PIECE));
  // An earlier note's copy of the work is replaced by a newer one; the summary part carries on.
  const priorSummary = (before?.text ?? "").split(WORK_MARK)[0].trim();
  let text = priorSummary;
  try {
    for (let i = 0; i < all.length; i += piece) {
      const ask = `Keep notes on a conversation so it can go on without the older messages. You decide what matters for carrying on: what the person wants, facts, names, numbers, links, decisions, what is done and what is still open. If something is being built (a website, code, a document), say what it is, what it has so far and what was asked next. Leave out small talk. Short bullet points, under 300 words, notes only.${text ? `\n\nNotes so far:\n${text}` : ""}\n\nWhat was said${text ? " since" : ""}:\n${all.slice(i, i + piece)}`;
      text = (await askModel(m, [{ role: "user", text: ask }], `once-compact-${crypto.randomUUID()}`, signal, undefined, false, "plan")).trim().slice(0, 6000) || text;
    }
  } catch (e) {
    if (!fit) throw e;
    // The summary itself didn't work (the model is busy or too small for even one piece): keep your own words.
    text = [priorSummary, outline(left)].filter(Boolean).join("\n");
  }
  if (!text && !fit) return;
  const work = fit ? latestWork(left, fresh.slice(cut), fit.fileLetters) || (before?.text.includes(WORK_MARK) ? before.text.split(WORK_MARK)[1].trim() : "") : "";
  const full = [text || outline(left), work && `${WORK_MARK}\n${work}`].filter(Boolean).join("\n\n");
  return { text: full, upTo: fresh[cut - 1].id, count: (before?.count ?? 0) + cut, at: Date.now() };
}

/** Marks the part of a note that is the latest version of what's being built, word for word. */
export const WORK_MARK = "The latest version of what's being built, word for word:";
