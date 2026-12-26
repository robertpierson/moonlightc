import { describe, expect, it } from "vitest";
import { dueReminders, isPast, type HubTask } from "./hub-tasks";

const at = (iso: string) => new Date(iso).getTime();

describe("hub reminders", () => {
  const tasks: HubTask[] = [
    { id: "a", text: "Past, open", due: "2026-12-18T09:00", createdAt: 0 },
    { id: "b", text: "Past, done", due: "2026-12-18T09:00", done: true, createdAt: 0 },
    { id: "c", text: "Past, already reminded", due: "2026-12-18T09:00", reminded: true, createdAt: 0 },
    { id: "d", text: "Later", due: "2026-12-18T18:00", createdAt: 0 },
    { id: "e", text: "No time", createdAt: 0 },
  ];
  it("picks only open, unreminded tasks whose time has come", () => {
    expect(dueReminders(tasks, at("2026-12-18T12:00")).map((t) => t.id)).toEqual(["a"]);
  });
  it("treats a missing time as never due", () => {
    expect(isPast(undefined)).toBe(false);
    expect(isPast("2026-12-18T09:00", at("2026-12-18T09:00"))).toBe(true);
  });
});

describe("where a task stands", async () => {
  const { taskState } = await import("./hub-tasks");
  it("sorts jobs and to-dos into the Tasks sections", () => {
    expect(taskState({ id: "a", text: "x", createdAt: 0 })).toBe("todo");
    expect(taskState({ id: "a", text: "x", createdAt: 0, done: true, job: { brief: "", state: "working" } })).toBe("done");
    expect(taskState({ id: "a", text: "x", createdAt: 0, job: { brief: "", state: "working" } })).toBe("working");
    expect(taskState({ id: "a", text: "x", createdAt: 0, job: { brief: "", state: "done" }, result: "r" })).toBe("needs_you");
    expect(taskState({ id: "a", text: "x", createdAt: 0, result: "old first pass" })).toBe("needs_you");
    expect(taskState({ id: "a", text: "x", createdAt: 0, job: { brief: "", state: "needs_you", question: "Which city?" } })).toBe("needs_you");
  });
});
