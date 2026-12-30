import type { UIMessage } from "ai";
import { unzipSync, strFromU8 } from "fflate";
import { getState, updateNow, type Chat } from "./store";

// Chats from ChatGPT or Claude data exports (Settings > Data controls > Export, in either app). Read in the browser;
// nothing is uploaded. Re-importing the same export doesn't make duplicates (each chat keeps its original id).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idFor = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v.toLowerCase() : crypto.randomUUID());
const msg = (role: "user" | "assistant", text: string, i: number, chat: string): UIMessage => ({ id: `${chat}-${i}`, role, parts: [{ type: "text", text }] });
const time = (v: unknown) => (typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : typeof v === "string" ? Date.parse(v) || Date.now() : Date.now());

type GptNode = { message?: { author?: { role?: string }; content?: { parts?: unknown[] } } | null; parent?: string | null };
type GptChat = { id?: string; conversation_id?: string; title?: string; update_time?: number; create_time?: number; mapping?: Record<string, GptNode>; current_node?: string };
type ClaudeChat = { uuid?: string; name?: string; updated_at?: string; created_at?: string; chat_messages?: { sender?: string; text?: string; content?: { type?: string; text?: string }[] }[] };

function fromChatGpt(c: GptChat): Chat | undefined {
  if (!c.mapping) return undefined;
  const id = idFor(c.conversation_id ?? c.id);
  // The conversation as you last saw it: from the current message back to the start.
  const path: GptNode[] = [];
  let at = c.current_node ?? Object.keys(c.mapping).at(-1);
  for (let guard = 0; at && c.mapping[at] && guard < 20_000; guard++) {
    path.unshift(c.mapping[at]);
    at = c.mapping[at].parent ?? undefined;
  }
  const messages = path.flatMap((n, i) => {
    const role = n.message?.author?.role;
    if (role !== "user" && role !== "assistant") return [];
    const text = (n.message?.content?.parts ?? []).filter((p): p is string => typeof p === "string").join("\n").trim();
    return text ? [msg(role, text, i, id)] : [];
  });
  return messages.length ? { id, title: (c.title || "Imported chat").slice(0, 200), messages, updatedAt: time(c.update_time ?? c.create_time), titled: true } : undefined;
}

function fromClaude(c: ClaudeChat): Chat | undefined {
  if (!Array.isArray(c.chat_messages)) return undefined;
  const id = idFor(c.uuid);
  const messages = c.chat_messages.flatMap((m, i) => {
    const role = m.sender === "human" ? "user" : m.sender === "assistant" ? "assistant" : undefined;
    const text = (m.text || (m.content ?? []).filter((p) => p.type === "text").map((p) => p.text ?? "").join("\n")).trim();
    return role && text ? [msg(role, text, i, id)] : [];
  });
  return messages.length ? { id, title: (c.name || "Imported chat").slice(0, 200), messages, updatedAt: time(c.updated_at ?? c.created_at), titled: true } : undefined;
}

/** Chats in Stjarna's own export (Settings > Privacy & data > Export), so they can move to another device. */
function fromMoonlightC(json: { chats: unknown[] }): Chat[] {
  return json.chats.flatMap((c) => {
    if (!c || typeof c !== "object") return [];
    const chat = c as Partial<Chat>;
    if (typeof chat.id !== "string" || !Array.isArray(chat.messages) || !chat.messages.length) return [];
    // Projects aren't imported, and a lock needs this device's PIN, so neither comes along.
    // The file may come from someone else, so only what was said comes in: words and attached files. A hidden note, a mode
    // or a made-up tool result would steer the model without showing in the chat.
    const id = chat.id;
    const messages = chat.messages.flatMap((m, i): UIMessage[] => {
      if ((m?.role !== "user" && m?.role !== "assistant") || !Array.isArray(m.parts)) return [];
      const parts = m.parts.flatMap((p): UIMessage["parts"] =>
        p?.type === "text" && typeof p.text === "string"
          ? [{ type: "text", text: p.text }]
          : p?.type === "file" && typeof p.url === "string" && p.url.startsWith("data:")
            ? [{ type: "file", url: p.url, mediaType: String(p.mediaType), ...(typeof p.filename === "string" ? { filename: p.filename } : {}) }]
            : [],
      );
      return parts.length ? [{ id: typeof m.id === "string" ? m.id : `${id}-${i}`, role: m.role, parts }] : [];
    });
    if (!messages.length) return [];
    return [{ id, messages, titled: chat.titled === true, pinned: chat.pinned === true, ...(chat.workspace === "cowork" ? { workspace: "cowork" as const } : {}), title: typeof chat.title === "string" ? chat.title : "Imported chat", updatedAt: typeof chat.updatedAt === "number" ? chat.updatedAt : Date.now() }];
  });
}

/** Chats in an export's conversations.json (ChatGPT or Claude), or in a Stjarna export. */
export function parseExport(json: unknown): { from: "ChatGPT" | "Claude" | "Stjarna"; chats: Chat[] } {
  if (json && typeof json === "object" && !Array.isArray(json) && Array.isArray((json as { chats?: unknown }).chats)) {
    return { from: "Stjarna", chats: fromMoonlightC(json as { chats: unknown[] }) };
  }
  const list = Array.isArray(json) ? json : [];
  const claude = list.some((c) => c && typeof c === "object" && "chat_messages" in c);
  const chats = list.flatMap((c) => (c && typeof c === "object" ? [claude ? fromClaude(c as ClaudeChat) : fromChatGpt(c as GptChat)] : [])).filter((c): c is Chat => !!c);
  return { from: claude ? "Claude" : "ChatGPT", chats };
}

/** The export as you downloaded it: the .zip, or conversations.json taken out of it. */
export async function readExport(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const files = unzipSync(bytes, { filter: (f) => /(^|\/)conversations\.json$/.test(f.name) });
    const name = Object.keys(files)[0];
    if (!name) throw new Error("This zip has no conversations.json. Use the export from ChatGPT or Claude.");
    return parseExport(JSON.parse(strFromU8(files[name])));
  }
  return parseExport(JSON.parse(strFromU8(bytes)));
}

/**
 * Reads exports and adds their chats, newest first, as many as this browser's storage holds (about 5 MB in all).
 * Says in words what happened. `scanned`: files the app found by itself, where only ChatGPT and Claude exports count.
 */
export async function importChats(files: File[], scanned = false) {
  const names = new Set<string>();
  const found = new Map<string, Chat>();
  for (const f of files) {
    const { from, chats } = await readExport(f);
    if (scanned && from === "Stjarna") continue;
    names.add(from);
    for (const c of chats) if (!found.has(c.id)) found.set(c.id, c);
  }
  const have = new Set(getState().chats.map((c) => c.id));
  const fresh = [...found.values()].filter((c) => !have.has(c.id)).sort((a, b) => b.updatedAt - a.updatedAt);
  let room = 4_500_000 - JSON.stringify(getState()).length;
  const add = fresh.filter((c) => (room -= JSON.stringify(c).length) > 0);
  const from = [...names].join(" and ");
  if (add.length) updateNow((st) => ({ ...st, chats: [...st.chats, ...add].sort((a, b) => b.updatedAt - a.updatedAt) }));
  if (!fresh.length) return `Those ${from} chats are already here.`;
  const left = fresh.length - add.length;
  return `Imported ${add.length} chat${add.length === 1 ? "" : "s"} from ${from}.${left ? ` ${left} older ones didn't fit in this browser's storage.` : ""}`;
}
