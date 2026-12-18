import { describe, expect, it } from "vitest";
import { groupSteps } from "./steps";

const t = (type: string) => ({ type });

describe("groupSteps", () => {
  it("groups a run of steps and keeps text apart", () => {
    const g = groupSteps([t("text"), t("tool-web_search"), t("step-start"), t("tool-fetch_url"), t("text")]);
    expect(g.map((x) => [x.steps, x.items.map(([, i]) => i)])).toEqual([
      [false, [0]],
      [true, [1, 3]],
      [false, [4]],
    ]);
  });

  it("leaves a single step on its own", () => {
    const g = groupSteps([t("tool-web_search"), t("text"), t("dynamic-tool")]);
    expect(g.every((x) => !x.steps)).toBe(true);
    expect(g).toHaveLength(3);
  });

  it("counts connector and mod tools as steps", () => {
    const g = groupSteps([t("tool-gmail_search"), t("dynamic-tool"), t("tool-mod_x__y")]);
    expect(g).toHaveLength(1);
    expect(g[0].steps).toBe(true);
    expect(g[0].items).toHaveLength(3);
  });
});
