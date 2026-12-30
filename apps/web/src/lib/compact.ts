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

/** Everything but the latest messages as one note, on top of the note so far. Nothing when there's too little to do. */
export async function compact(m: Picked, msgs: Said[], note: Note | undefined, signal: AbortSignal): Promise<Note | undefined> {
  const fresh = afterNote(msgs, note);
  // What's left has to start with something you said, or a model can refuse it.
  let cut = fresh.length - KEEP;
  while (cut > 0 && fresh[cut].who !== "You") cut--;
  if (cut <= 0) return;
  const before = noteFor(msgs, note);
  const all = fresh.slice(0, cut).map((x) => `${x.who}: ${x.text}`).join("\n\n");
  let text = before?.text ?? "";
  for (let i = 0; i < all.length; i += PIECE) {
    const ask = `Keep notes on a conversation so it can go on without the older messages. Keep what the person wants, facts, names, numbers, links, decisions, what is done and what is still open. Leave out small talk. Short bullet points, under 300 words, notes only.${text ? `\n\nNotes so far:\n${text}` : ""}\n\nWhat was said${text ? " since" : ""}:\n${all.slice(i, i + PIECE)}`;
    text = (await askModel(m, [{ role: "user", text: ask }], `once-compact-${crypto.randomUUID()}`, signal, undefined, false, "plan")).trim().slice(0, 6000) || text;
  }
  if (!text) return;
  return { text, upTo: fresh[cut - 1].id, count: (before?.count ?? 0) + cut, at: Date.now() };
}
