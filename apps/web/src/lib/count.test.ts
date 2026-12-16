import { describe, expect, it } from "vitest";
import { count } from "./count";

describe("count", () => {
  it("uses the singular word for one", () => expect(count(1, "file")).toBe("1 file"));
  it("adds an s for zero and many", () => {
    expect(count(0, "file")).toBe("0 files");
    expect(count(4, "tool")).toBe("4 tools");
  });
  it("takes an irregular plural", () => expect(count(2, "person", "people")).toBe("2 people"));
});
