"use client";

import { desktop, type EngineModel } from "./desktop";
import { getState, updateNow } from "./store";

// MoonlightC's own engine for models on this PC (desktop app). Its models show in the model menu as
// "On this PC (MoonlightC)": ones downloaded in MoonlightC, plus ones Ollama already has (run here, no Ollama needed).
export const ENGINE_CONN = "engine-local";

const label = (m: EngineModel) => (m.source === "ollama" ? `${m.name} (from Ollama)` : m.name);

/** Keep the model menu in step with the models on this PC. Writes nothing when nothing changed. */
export async function syncEngineConnection() {
  const b = desktop();
  if (!b?.engine) return;
  const st = await b.engine.status();
  const list = st.installed ? await b.engine.models() : [];
  const models = list.map((m) => ({ id: m.id, name: label(m) }));
  const now = getState().connections.find((c) => c.id === ENGINE_CONN);
  const same = now && now.models.map((m) => `${m.id}|${m.name}`).join("\n") === models.map((m) => `${m.id}|${m.name}`).join("\n");
  if (same || (!now && !models.length)) return;
  updateNow((s) => {
    if (!models.length) return { ...s, connections: s.connections.filter((c) => c.id !== ENGINE_CONN) };
    const existing = s.connections.find((c) => c.id === ENGINE_CONN);
    if (existing) return { ...s, connections: s.connections.map((c) => (c === existing ? { ...c, models } : c)) };
    const conn = { id: ENGINE_CONN, providerId: "engine", apiKey: "", label: "On this PC (MoonlightC)", models, addedAt: Date.now() };
    return { ...s, connections: [...s.connections, conn] };
  });
}

/** Load the model in the engine before a message goes to it (starts quietly, no other window). */
export async function ensureEngineModel(id: string) {
  const b = desktop();
  if (!b?.engine) throw new Error("Models on this PC work in the MoonlightC desktop app.");
  await b.engine.ensure(id);
}

/**
 * Download a model by name (an Ollama library name or any Hugging Face GGUF) into MoonlightC, getting the engine
 * first if this PC doesn't have it yet. Returns the model's id in the menu.
 */
export async function engineDownload(name: string, onProgress: (text: string, pct?: number) => void): Promise<string> {
  const b = desktop();
  if (!b?.engine) throw new Error("Downloads to this PC work in the MoonlightC desktop app.");
  if (!(await b.engine.status()).installed) {
    onProgress("Getting MoonlightC's engine for this PC");
    await b.engine.install((pct, stage) => onProgress(stage, pct));
  }
  const r = await b.engine.download(name, (p) => onProgress("Downloading", p.total ? Math.round((p.got / p.total) * 100) : undefined));
  await syncEngineConnection();
  return r.id;
}
