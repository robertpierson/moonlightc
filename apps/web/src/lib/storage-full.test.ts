import { describe, expect, it } from "vitest";
import { slimForStorage, type State } from "./store";

describe("storage full", () => {
  it("drops only big inline files from chats; the conversation text is kept", () => {
    const big = `data:image/png;base64,${"A".repeat(60_000)}`;
    const small = "data:image/png;base64,AAAA";
    const s: State = {
      connections: [],
      favorites: [],
      modes: [],
      chats: [
        {
          id: "c1",
          title: "Photos",
          updatedAt: 1,
          messages: [
            {
              id: "m1",
              role: "user",
              parts: [
                { type: "text", text: "What is in this picture?" },
                { type: "file", mediaType: "image/png", filename: "beach.png", url: big },
                { type: "file", mediaType: "image/png", filename: "icon.png", url: small },
              ],
            },
          ],
        },
      ],
    };
    const parts = slimForStorage(s).chats[0].messages[0].parts;
    expect(parts[0]).toEqual({ type: "text", text: "What is in this picture?" });
    expect(parts[1]).toEqual({ type: "text", text: "(beach.png wasn't kept: this device's storage was full.)" });
    expect(parts[2]).toMatchObject({ type: "file", url: small });
    // The original stays whole for this session.
    expect(s.chats[0].messages[0].parts[1]).toMatchObject({ type: "file", url: big });
    expect(JSON.stringify(slimForStorage(s)).length).toBeLessThan(2_000);
  });
});
