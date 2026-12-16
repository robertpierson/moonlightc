import { describe, expect, it, vi } from "vitest";
import { keepDataWhenInstalled } from "./persist-storage";

const fake = (installed: boolean, already = false) => {
  const persist = vi.fn(async () => true);
  return {
    persist,
    win: {
      matchMedia: (q: string) => ({ matches: installed && q.includes("standalone") }) as MediaQueryList,
      navigator: { storage: { persist, persisted: async () => already } },
    },
  };
};

describe("keeping saved data in the installed app", () => {
  it("asks when running as the installed app", async () => {
    const { win, persist } = fake(true);
    expect(await keepDataWhenInstalled(win)).toBe(true);
    expect(persist).toHaveBeenCalledOnce();
  });
  it("doesn't ask in a normal browser tab", async () => {
    const { win, persist } = fake(false);
    expect(await keepDataWhenInstalled(win)).toBe(false);
    expect(persist).not.toHaveBeenCalled();
  });
  it("doesn't ask again once granted", async () => {
    const { win, persist } = fake(true, true);
    expect(await keepDataWhenInstalled(win)).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });
  it("does nothing where the browser lacks it", async () => {
    expect(await keepDataWhenInstalled({ matchMedia: () => ({ matches: true }) as MediaQueryList, navigator: {} })).toBe(false);
  });
});
