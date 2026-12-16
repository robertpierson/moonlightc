import { describe, expect, it } from "vitest";
import { isOutdated } from "./update-notice";

describe("isOutdated", () => {
  it("is true only when both releases are known and differ", () => {
    expect(isOutdated("abc", "def")).toBe(true);
    expect(isOutdated("abc", "abc")).toBe(false);
    expect(isOutdated("", "def")).toBe(false);
    expect(isOutdated("abc", undefined)).toBe(false);
  });
});
