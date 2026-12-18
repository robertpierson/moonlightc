import { describe, expect, it } from "vitest";
import { parseDue } from "./parse-due";

// Wednesday 16 Dec 2026, 10:00 local time.
const now = new Date(2026, 11, 16, 10, 0);

describe("parseDue", () => {
  it("leaves plain tasks alone", () => expect(parseDue("buy milk", now)).toEqual({ text: "buy milk" }));
  it("reads tomorrow at a time", () => expect(parseDue("call mom tomorrow at 5pm", now)).toEqual({ text: "call mom", due: "2026-12-17T17:00" }));
  it("reads a time later today", () => expect(parseDue("gym 6:30pm", now)).toEqual({ text: "gym", due: "2026-12-16T18:30" }));
  it("moves a past time to tomorrow", () => expect(parseDue("standup 9am", now).due).toBe("2026-12-17T09:00"));
  it("reads weekdays", () => expect(parseDue("send report friday", now)).toEqual({ text: "send report", due: "2026-12-18T09:00" }));
  it("reads in N hours", () => expect(parseDue("check oven in 2 hours", now)).toEqual({ text: "check oven", due: "2026-12-16T12:00" }));
  it("reads tonight", () => expect(parseDue("watch film tonight", now).due).toBe("2026-12-16T20:00"));
});
