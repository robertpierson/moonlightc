import { getProvider } from "@moonc/core";
import { DefaultChatTransport, type UIMessage } from "ai";
import { matchModel } from "./commands";
import { routeLocal } from "./local-transport";
import { freePool, isFree } from "./free-models";
import { findModel, getState } from "./store";
import { desktop } from "./desktop";

/** What Claude Code may do by itself on this PC. */
export type ClaudePermission = NonNullable<ReturnType<typeof getState>["codePermission"]>;
/** `images`: pictures (or PDFs) shown with this turn, as data URLs. */
export type Turn = { role: "user" | "assistant"; text: string; images?: string[] };
export type Picked = NonNullable<ReturnType<typeof pickModel>>;

export const allModels = () => getState().connections.flatMap((conn) => conn.models.map((m) => ({ ...m, conn })));

/** A model by name, or the one last used in the app, or the first one there is. `skip` leaves out some companies. */
export function pickModel(query?: string, skip: string[] = []) {
  const all = allModels().filter((m) => !skip.includes(m.conn.providerId));
  if (query) return matchModel(query, all);
  // Free stands for the free models; work outside a chat uses the first one.
  const s = getState();
  const last = findModel(isFree(s.lastModel) ? freePool(s.connections, s.freePicks)[0] : s.lastModel);
  return last && !skip.includes(last.conn.providerId) ? { ...last.model, conn: last.conn } : all[0];
}

// Route errors arrive as JSON bodies; show just the message.
export const plainError = (msg: string) => {
  try {
    return (JSON.parse(msg) as { error?: string }).error ?? msg;
  } catch {
    return msg;
  }
};

/**
 * One answer from a model outside a chat screen (the terminal command, Hub's background work), through the same path
 * a chat uses. A chatId starting with "once-" never continues or keeps a Claude Code session. With `web` it can read pages (and search, with a search key). `permission` replaces the Code permission when Claude Code answers. Calls onText as it's written; resolves with the whole text, or rejects with the model's error.
 */
export async function askModel(m: Picked, turns: Turn[], chatId: string, signal: AbortSignal, onText: (t: string) => void = () => {}, web = false, permission?: ClaudePermission, mail?: unknown) {
  const messages: UIMessage[] = turns.slice(-100).map((t, i) => ({ id: `${chatId}-${i}`, role: t.role === "assistant" ? "assistant" : "user", parts: [...(t.images ?? []).map((url) => ({ type: "file" as const, mediaType: url.slice(5, url.indexOf(";")), url })), { type: "text", text: String(t.text).slice(0, 200_000) }] }));
  // Reading pages and searching run on the server. Models on this PC get them in the desktop app, whose server runs
  // here too; elsewhere a model on this device can't be reached by the server, so it gets none.
  const local = getProvider(m.conn.providerId).local;
  const tools = web && (!local || !!desktop()) ? { search: getState().searchKey, serverOnly: true } : undefined;
  const body = { tools, mail, connection: { apiKey: m.conn.apiKey, providerId: m.conn.providerId, baseURL: m.conn.baseURL }, modelId: m.id, permission, thinking: chatId.startsWith("once-compact") ? undefined : getState().thinking };
  let text = "";
  try {
    const stream = await routeLocal(new DefaultChatTransport({ api: "/api/chat" }), () => body).sendMessages({ trigger: "submit-message", chatId, messageId: undefined, messages, abortSignal: signal, body });
    const reader = stream.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.type === "text-delta") {
        text += value.delta;
        onText(value.delta);
      }
      else if (value.type === "error") throw new Error(value.errorText);
    }
  } catch (e) {
    throw new Error(signal.aborted ? "Stopped." : plainError(e instanceof Error ? e.message : String(e)));
  }
  return text;
}
