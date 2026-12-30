import { describe, expect, it } from "vitest";
import { takeSentences } from "./listen";

describe("takeSentences", () => {
  it("says finished sentences and keeps the rest", () => {
    expect(takeSentences("It costs 3.50 dollars. Want me to")).toEqual({ say: ["It costs 3.50 dollars."], rest: " Want me to" });
  });
  it("never says TASK lines, even half-written ones", () => {
    expect(takeSentences("Sure.\nTASK: call mom at 5 p.m. tom")).toEqual({ say: ["Sure."], rest: "\nTASK: call mom at 5 p.m. tom" });
    expect(takeSentences("On it.\nJOB: Sell monitor :: 27 inch. MSI.\n")).toEqual({ say: ["On it."], rest: "" });
    expect(takeSentences("Sure.\nTASK: call mom at 5 p.m. tomorrow\nAnything else?\n")).toEqual({ say: ["Sure.", "Anything else?"], rest: "" });
  });
});
