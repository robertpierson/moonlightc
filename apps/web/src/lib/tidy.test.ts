import { describe, expect, it } from "vitest";
import { applyTidy, parseTidy } from "./tidy";
import type { Chat, State } from "./store";

const chat = (id: string, title: string): Chat => ({ id, title, messages: [], updatedAt: 1 });
const chats = [chat("a", "hi"), chat("b", "pasta recipe"), chat("c", "")];

describe("tidy", () => {
  it("keeps only valid steps for real chats", () => {
    const reply = 'Sure:\n```json\n[{"id":"a","action":"rename","title":"Greeting"},{"id":"zz","action":"trash"},{"id":"b","action":"move","folder":"Cooking"},{"id":"c","action":"trash","why":"empty"},{"id":"b","action":"explode"}]\n```';
    expect(parseTidy(reply, chats)).toEqual([
      { id: "a", action: "rename", title: "Greeting" },
      { id: "b", action: "move", folder: "Cooking" },
      { id: "c", action: "trash", why: "empty" },
    ]);
    expect(parseTidy("no json here", chats)).toEqual([]);
  });

  it("renames, moves into a new folder once, and trashes", () => {
    const s = { chats, projects: [], trash: [] } as unknown as State;
    const out = applyTidy(s, [
      { id: "a", action: "rename", title: "Greeting" },
      { id: "a", action: "move", folder: "Misc" },
      { id: "b", action: "move", folder: "misc" },
      { id: "c", action: "trash" },
    ], 5);
    expect(out.projects).toHaveLength(1);
    expect(out.chats.map((c) => [c.id, c.title, c.projectId])).toEqual([["a", "Greeting", out.projects![0].id], ["b", "pasta recipe", out.projects![0].id]]);
    expect(out.trash?.map((t) => [t.id, t.trashedAt])).toEqual([["c", 5]]);
  });
});
