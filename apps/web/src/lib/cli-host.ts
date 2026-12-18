import { DefaultChatTransport, type UIMessage } from "ai";
import { matchModel } from "./commands";
import type { MooncBridge } from "./desktop";
import { routeLocal } from "./local-transport";
import { findModel, getState } from "./store";

type Turn = { role: "user" | "assistant"; text: string };
type Ask = { model?: string; messages?: Turn[]; session?: string };

const allModels = () => getState().connections.flatMap((conn) => conn.models.map((m) => ({ ...m, conn })));

/** The model a terminal asked for by name, or the one last used in the app, or the first one there is. */
export function pickModel(query?: string) {
  const all = allModels();
  if (query) return matchModel(query, all);
  const last = findModel(getState().lastModel);
  return last ? { ...last.model, conn: last.conn } : all[0];
}

// Route errors arrive as JSON bodies; show just the message.
const plain = (msg: string) => {
  try {
    return (JSON.parse(msg) as { error?: string }).error ?? msg;
  } catch {
    return msg;
  }
};

/** Answers `moonlightc` in a terminal (desktop/src/cli.mjs) with the same models, keys and Claude Code as the app. */
export function serveCli(b: MooncBridge) {
  if (!b.cli) return;
  const cli = b.cli;
  const runs = new Map<string, AbortController>();
  const offStop = cli.onStop((id) => runs.get(id)?.abort());
  const offAsk = cli.onAsk(async (id, kind, p: Ask) => {
    const reply = (c: Record<string, unknown>) => void cli.reply(id, c);
    if (kind === "models") return reply({ models: allModels().map((m) => ({ id: m.id, name: m.name, company: m.conn.label })), current: pickModel()?.name, done: true });
    const m = pickModel(p.model);
    if (!m) return reply({ error: p.model ? `No model matching "${p.model}". See them with: moonlightc --models` : "No models yet. Open MoonlightC > Models and keys to add one.", done: true });
    reply({ model: `${m.name} · ${m.conn.label}` });
    const ctl = new AbortController();
    runs.set(id, ctl);
    const messages: UIMessage[] = (p.messages ?? []).slice(-100).map((t, i) => ({ id: `${id}-${i}`, role: t.role === "assistant" ? "assistant" : "user", parts: [{ type: "text", text: String(t.text).slice(0, 200_000) }] }));
    const body = { connection: { apiKey: m.conn.apiKey, providerId: m.conn.providerId, baseURL: m.conn.baseURL }, modelId: m.id };
    try {
      const stream = await routeLocal(new DefaultChatTransport({ api: "/api/chat" }), () => body).sendMessages({ trigger: "submit-message", chatId: `cli-${String(p.session ?? id).slice(0, 60)}`, messageId: undefined, messages, abortSignal: ctl.signal, body });
      const reader = stream.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value.type === "text-delta") reply({ text: value.delta });
        else if (value.type === "error") reply({ error: plain(value.errorText) });
      }
      reply({ done: true });
    } catch (e) {
      reply({ error: ctl.signal.aborted ? "Stopped." : plain(e instanceof Error ? e.message : String(e)), done: true });
    } finally {
      runs.delete(id);
    }
  });
  return () => {
    offAsk();
    offStop();
  };
}
