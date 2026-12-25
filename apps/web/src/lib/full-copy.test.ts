import { describe, expect, it } from "vitest";
import { restoreFiles } from "./full-copy";
import { slimForStorage, type State } from "./store";

const big = `data:image/png;base64,${"A".repeat(60_000)}`;
const chat = (id: string, text = "What is this?") => ({
  id,
  title: id,
  updatedAt: 1,
  messages: [
    {
      id: "m1",
      role: "user" as const,
      parts: [
        { type: "text" as const, text },
        { type: "file" as const, mediaType: "image/png", filename: "beach.png", url: big },
      ],
    },
  ],
});
const base: State = { connections: [], favorites: [], modes: [], chats: [chat("c1"), chat("c2")] };

describe("restoreFiles", () => {
  it("puts back the pictures the small copy left out", () => {
    const small = slimForStorage(base);
    expect(small.chats[0].messages[0].parts[1].type).toBe("text");
    const back = restoreFiles(small, base);
    expect(back.chats[0].messages[0].parts[1]).toMatchObject({ type: "file", url: big });
    expect(back.chats[1].messages[0].parts[1]).toMatchObject({ type: "file", url: big });
  });

  it("keeps changes made since, and leaves chats the full copy doesn't have", () => {
    const small = slimForStorage(base);
    const now: State = { ...small, chats: [{ ...small.chats[0], title: "Renamed" }, chat("c3")] };
    const back = restoreFiles(now, base);
    expect(back.chats[0].title).toBe("Renamed");
    expect(back.chats[0].messages[0].parts[1]).toMatchObject({ type: "file" });
    expect(back.chats[1]).toBe(now.chats[1]);
  });

  it("restores into the Trash too", () => {
    const withTrash: State = { ...base, trash: [{ ...chat("t1"), trashedAt: 5 }] };
    const back = restoreFiles(slimForStorage(withTrash), withTrash);
    expect(back.trash?.[0].messages[0].parts[1]).toMatchObject({ type: "file", url: big });
  });
});
