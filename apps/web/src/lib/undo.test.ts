import { describe, expect, it } from "vitest";
import { withoutItem } from "./undo";

describe("withoutItem", () => {
  it("removes the item and puts it back at the same spot", () => {
    const { rest, putBack } = withoutItem(["a", "b", "c"], (x) => x === "b");
    expect(rest).toEqual(["a", "c"]);
    expect(putBack(rest)).toEqual(["a", "b", "c"]);
  });
  it("doesn't add it twice", () => {
    const { putBack } = withoutItem(["a", "b"], (x) => x === "b");
    expect(putBack(["a", "b"])).toEqual(["a", "b"]);
  });
});
