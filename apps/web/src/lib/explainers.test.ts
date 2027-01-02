import { describe, expect, it } from "vitest";
import { EXPLAINERS, HOW_THEY_FIT, tabHint } from "./explainers";

describe("tab explainers", () => {
  it("say what each tab is for, with its shortcut on the tab", () => {
    expect(tabHint("cowork", "2")).toBe(`Cloud: ${EXPLAINERS.cowork.line} (Ctrl+2)`);
    expect(Object.values(EXPLAINERS).map((e) => e.name)).toEqual(["Chat", "Cloud", "Orbit"]);
  });
  it("follow the house style: short, no dashes or semicolons", () => {
    for (const text of [HOW_THEY_FIT, ...Object.values(EXPLAINERS).flatMap((e) => [e.line, ...e.points])]) {
      expect(text).not.toMatch(/[;\u2013\u2014]| - /);
      expect(text.length).toBeLessThan(130);
    }
  });
});
