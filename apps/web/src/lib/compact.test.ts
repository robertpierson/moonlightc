import { describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => [] as string[]);
vi.mock("./ask", () => ({
  askModel: async (_m: unknown, turns: { text: string }[]) => (asked.push(turns[0].text), `note ${asked.length}`),
}));
const { afterNote, compact, KEEP, noteFor, tooLong } = await import("./compact");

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
