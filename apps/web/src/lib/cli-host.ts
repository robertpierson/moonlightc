import { allModels, askModel, pickModel, type Turn } from "./ask";
import type { MooncBridge } from "./desktop";

type Ask = { model?: string; messages?: Turn[]; session?: string };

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
    try {
      await askModel(m, p.messages ?? [], `cli-${String(p.session ?? id).slice(0, 60)}`, ctl.signal, (text) => reply({ text }));
      reply({ done: true });
    } catch (e) {
      reply({ error: e instanceof Error ? e.message : String(e), done: true });
    } finally {
      runs.delete(id);
    }
  });
  return () => {
    offAsk();
    offStop();
  };
}
