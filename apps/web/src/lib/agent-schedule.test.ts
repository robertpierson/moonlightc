import { beforeEach, describe, expect, it, vi } from "vitest";

// A small stand-in for the browser's storage.
const mem = new Map<string, string>();
globalThis.localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear(), key: () => null, length: 0 } as Storage;

const started: string[] = [];
vi.mock("./hub-worker", () => ({ startJob: (title: string) => (started.push(title), `job-${started.length}`) }));
vi.mock("./store", () => ({ getState: () => ({ connections: [] }) }));
const { addRepeat, briefText, parseRepeat, readRepeats, tick, writeBrief } = await import("./agent-schedule");
const { readInbox, writeInbox } = await import("./inbox");

beforeEach(() => {
  localStorage.clear();
  started.length = 0;
  writeInbox([]);
});

describe("repeating jobs", () => {
  it("reads how often from plain words", () => {
    expect(parseRepeat("every weekday at 9am")).toEqual({ kind: "daily", time: "09:00", weekdaysOnly: true });
    expect(parseRepeat("every morning")).toEqual({ kind: "daily", time: "08:00" });
    expect(parseRepeat("daily at 6:30pm")).toEqual({ kind: "daily", time: "18:30" });
    expect(parseRepeat("every 3 hours")).toEqual({ kind: "hourly", every: 3 });
    expect(parseRepeat("sometime")).toBeUndefined();
  });

  it("starts a job when its time comes, then waits for the next time", () => {
    const now = new Date(2026, 11, 26, 7, 0);
    writeBrief({ on: false });
    const r = addRepeat("News summary", "Summarize today's AI news", "every day at 8am", now)!;
    expect(new Date(r.next)).toEqual(new Date(2026, 11, 26, 8, 0));
    tick(new Date(2026, 11, 26, 7, 30));
    expect(started).toEqual([]);
    tick(new Date(2026, 11, 26, 8, 0, 30));
    expect(started).toEqual(["News summary"]);
    expect(new Date(readRepeats()[0].next)).toEqual(new Date(2026, 11, 27, 8, 0));
    expect(readInbox().at(-1)).toMatchObject({ kind: "started", taskId: "job-1" });
    tick(new Date(2026, 11, 26, 9, 0));
    expect(started).toHaveLength(1);
  });
});

describe("the morning brief", () => {
  it("comes once a day, at its time or the first open after", () => {
    writeBrief({ on: true, time: "08:00" });
    tick(new Date(2026, 11, 26, 7, 0));
    expect(readInbox()).toHaveLength(0);
    tick(new Date(2026, 11, 26, 10, 0));
    expect(readInbox().map((m) => m.kind)).toEqual(["brief"]);
    tick(new Date(2026, 11, 26, 11, 0));
    expect(readInbox()).toHaveLength(1);
  });
  it("says what's ready, being worked on and due today", () => {
    const text = briefText(
      [
        { id: "1", text: "Car search", createdAt: 0, job: { brief: "", state: "done" }, result: "r" },
        { id: "2", text: "Trip plan", createdAt: 0, job: { brief: "", state: "working" } },
        { id: "3", text: "Call mom", createdAt: 0, due: "2026-12-26T17:00" },
        { id: "4", text: "Pay rent", createdAt: 0, due: "2026-12-20T09:00" },
      ],
      new Date(2026, 11, 26, 8),
    );
    expect(text).toMatch(/^Good morning\. Ready for you: Car search\. I'm working on Trip plan\. Due today: Call mom at 5:00\s?PM\. Overdue: Pay rent\.$/);
    expect(briefText([], new Date(2026, 11, 26, 8))).toBe("Good morning. Nothing is waiting on you today.");
  });
});
