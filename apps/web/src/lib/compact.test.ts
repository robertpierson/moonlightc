import { describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => [] as string[]);
const failing = vi.hoisted(() => ({ on: false }));
vi.mock("./ask", () => ({
  askModel: async (_m: unknown, turns: { text: string }[]) => {
    if (failing.on) throw new Error("request exceeds the available context size (4096 tokens)");
    asked.push(turns[0].text);
    return `note ${asked.length}`;
  },
}));
const { afterNote, compact, fitFor, KEEP, noteFor, tooLong, WORK_MARK } = await import("./compact");

const talk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, who: i % 2 ? ("AI" as const) : ("You" as const), text: `text ${i}` }));
const go = (msgs: ReturnType<typeof talk>, note?: Parameters<typeof compact>[2]) => compact({} as never, msgs, note, new AbortController().signal);

describe("compacting a conversation", () => {
  it("turns the older messages into a note and keeps the latest, starting with yours", async () => {
    const msgs = talk(21);
    const note = (await go(msgs))!;
    const left = afterNote(msgs, note);
    expect(left[0].who).toBe("You");
    expect(left.length).toBeGreaterThanOrEqual(KEEP);
    expect(note.count + left.length).toBe(21);
    expect(asked.at(-1)).toContain("text 0");
    expect(asked.at(-1)).not.toContain("text 20");
  });
  it("adds to the note it already has instead of reading everything again", async () => {
    const note = (await go(talk(21)))!;
    const next = (await go(talk(41), note))!;
    expect(asked.at(-1)).toContain(note.text);
    expect(asked.at(-1)).not.toContain("text 2\n");
    expect(next.count).toBeGreaterThan(note.count);
  });
  it("leaves short conversations alone, and drops a note whose messages were changed", async () => {
    expect(await go(talk(6))).toBeUndefined();
    const note = { text: "n", upTo: "gone", count: 3 };
    expect(noteFor(talk(6), note)).toBeUndefined();
    expect(afterNote(talk(6), note)).toHaveLength(6);
    expect(tooLong(talk(40), undefined, 100)).toBe(true);
    expect(tooLong(talk(6), undefined, 100)).toBe(false);
  });

});

describe("compacting for a model on this PC", () => {
  const site = "```html\n<!doctype html><title>My site</title>" + "<p>section</p>".repeat(400) + "\n```";
  const chat = [
    { id: "a", who: "You" as const, text: "make me a one-page website" },
    { id: "b", who: "AI" as const, text: `Here it is:\n${site}` },
    ...Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, who: i % 2 ? ("AI" as const) : ("You" as const), text: `more talk ${i} ${"y".repeat(1500)}` })),
    { id: "z", who: "You" as const, text: "improve it" },
  ];
  const fit = fitFor(16_384);

  it("keeps only as many recent messages as fit, and the website word for word", async () => {
    failing.on = false;
    const note = (await compact({} as never, chat, undefined, new AbortController().signal, fit))!;
    const kept = afterNote(chat, note);
    expect(kept.at(-1)!.text).toBe("improve it");
    expect(kept[0].who).toBe("You");
    expect(kept.reduce((n, x) => n + x.text.length, 0)).toBeLessThanOrEqual(fit.keepLetters);
    expect(note.text).toContain(WORK_MARK);
    expect(note.text).toContain(site);
    // Each piece it sums up at once fits the small model.
    expect(Math.max(...asked.slice(-3).map((a) => a.length))).toBeLessThan(fit.pieceLetters + 2000);
  });

  it("when the summary itself fails, it still goes on with your own words and the website", async () => {
    failing.on = true;
    const note = (await compact({} as never, chat, undefined, new AbortController().signal, fit))!;
    failing.on = false;
    expect(note.text).toContain("You asked: make me a one-page website");
    expect(note.text).toContain(site);
  });

  it("a website too big for the memory keeps its start and says the rest didn't fit", async () => {
    const huge = "```html\n" + "<div>x</div>".repeat(3000) + "\n```";
    const note = (await compact({} as never, [chat[0], { id: "b", who: "AI", text: huge }, ...chat.slice(2)], undefined, new AbortController().signal, fit))!;
    expect(note.text).toContain("<div>x</div>");
    expect(note.text).toMatch(/didn't fit in the model's memory/);
    expect(note.text.length).toBeLessThan(fit.fileLetters + 8000);
  });

  it("the latest message alone stays, even when it is bigger than the room", async () => {
    const note = (await compact({} as never, [...chat.slice(0, -1), { id: "z", who: "You", text: "q".repeat(20_000) }], undefined, new AbortController().signal, fit))!;
    expect(afterNote(chat, note).at(-1)!.id).toBe("z");
  });
});
