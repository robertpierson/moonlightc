import type { Chat, Project, State } from "./store";
import { chatText } from "./summarize";

// Everything tab: the agent reads your chats and proposes a cleanup. Nothing changes until you approve each step.

export type TidyStep =
  | { id: string; action: "rename"; title: string }
  | { id: string; action: "move"; folder: string }
  | { id: string; action: "trash"; why?: string };

/** What the model sees: one short line per chat (id, title, folder, opening text). */
export function tidyPrompt(chats: Chat[], projects: Project[], ask: string) {
  const folder = (id?: string) => projects.find((p) => p.id === id)?.name ?? "";
  const lines = chats.map((c) => JSON.stringify({ id: c.id, title: c.title, folder: folder(c.projectId), messages: c.messages.length, start: chatText(c).slice(0, 240) }));
  return `You manage someone's chat list. Their request: "${ask}".
Existing folders: ${JSON.stringify(projects.map((p) => p.name))}.
Chats (one JSON per line):
${lines.join("\n")}

Reply with only a JSON array of steps. Each step is one of:
{"id": "...", "action": "rename", "title": "short clear title"}
{"id": "...", "action": "move", "folder": "folder name (existing or new)"}
{"id": "...", "action": "trash", "why": "a few words"}
Only use ids from the list. Only trash chats that are empty, duplicates or clearly throwaway. Leave chats alone when unsure.`;
}

/** Reads the model's reply into steps for chats that exist. Anything malformed is dropped. */
export function parseTidy(reply: string, chats: Chat[]): TidyStep[] {
  const m = reply.match(/\[[\s\S]*\]/);
  if (!m) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(m[0]);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const ids = new Set(chats.map((c) => c.id));
  const out: TidyStep[] = [];
  for (const s of raw as Record<string, unknown>[]) {
    const id = String(s?.id ?? "");
    if (!ids.has(id)) continue;
    if (s.action === "rename" && typeof s.title === "string" && s.title.trim()) out.push({ id, action: "rename", title: s.title.trim().slice(0, 80) });
    else if (s.action === "move" && typeof s.folder === "string" && s.folder.trim()) out.push({ id, action: "move", folder: s.folder.trim().slice(0, 60) });
    else if (s.action === "trash") out.push({ id, action: "trash", why: typeof s.why === "string" ? s.why.slice(0, 80) : undefined });
  }
  return out.slice(0, 300);
}

/** Applies approved steps: renames, moves (making folders that don't exist yet) and trash. */
export function applyTidy(s: State, steps: TidyStep[], now = Date.now()): State {
  const projects = [...(s.projects ?? [])];
  const folderId = (name: string) => {
    const hit = projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (hit) return hit.id;
    const p: Project = { id: crypto.randomUUID(), name, instructions: "", files: [], createdAt: now };
    projects.push(p);
    return p.id;
  };
  const trashIds = new Set(steps.filter((x) => x.action === "trash").map((x) => x.id));
  const chats = s.chats.map((c) => {
    let next = c;
    for (const st of steps) {
      if (st.id !== c.id) continue;
      if (st.action === "rename") next = { ...next, title: st.title, titled: true };
      if (st.action === "move") next = { ...next, projectId: folderId(st.folder) };
    }
    return next;
  });
  const trashed = chats.filter((c) => trashIds.has(c.id)).map((c) => ({ ...c, trashedAt: now }));
  return { ...s, projects, chats: chats.filter((c) => !trashIds.has(c.id)), trash: [...trashed, ...(s.trash ?? [])] };
}
