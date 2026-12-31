"use client";

import { desktop } from "./desktop";
import { toast } from "sonner";
import { ensureOllama } from "./ollama";
import { getState, updateNow } from "./store";

// Stjarna's own engine for models on this PC (desktop app). Its models show in the model menu as
// "On this PC (Stjarna)": ones downloaded in Stjarna, plus ones Ollama already has (run here, no Ollama needed).
export const ENGINE_CONN = "engine-local";

/** Keep the model menu in step with the models on this PC. Writes nothing when nothing changed. */
export async function syncEngineConnection() {
  const b = desktop();
  if (!b?.engine) return;
  const st = await b.engine.status();
  // Models another program on this PC downloaded have their own entry already, and run in this engine too (runHere).
  const listed = new Set(getState().connections.find((c) => c.providerId === "ollama")?.models.map((m) => `ollama/${m.id}`));
  const list = st.installed ? (await b.engine.models()).filter((m) => !listed.has(m.id)) : [];
  const models = list.map((m) => ({ id: m.id, name: m.name }));
  const now = getState().connections.find((c) => c.id === ENGINE_CONN);
  const same = now && now.models.map((m) => `${m.id}|${m.name}`).join("\n") === models.map((m) => `${m.id}|${m.name}`).join("\n");
  if (same || (!now && !models.length)) return;
  updateNow((s) => {
    if (!models.length) return { ...s, connections: s.connections.filter((c) => c.id !== ENGINE_CONN) };
    const existing = s.connections.find((c) => c.id === ENGINE_CONN);
    if (existing) return { ...s, connections: s.connections.map((c) => (c === existing ? { ...c, models } : c)) };
    const conn = { id: ENGINE_CONN, providerId: "engine", apiKey: "", label: "On this PC (Stjarna)", models, addedAt: Date.now() };
    return { ...s, connections: [...s.connections, conn] };
  });
}

/** Loads a model, and says why it takes a while when another one is still writing. */
async function load(id: string) {
  const { engine } = desktop()!;
  const now = await engine.status();
  const wait = now.writing && now.model !== id ? toast.loading("Another model on this PC is still writing. Yours starts when it's done.") : undefined;
  try {
    await engine.ensure(id);
  } finally {
    if (wait !== undefined) toast.dismiss(wait);
  }
}

/** The models loaded that way, so their requests go to this engine. */
const here = new Set<string>();
/** A model another program downloaded (Ollama) runs in Stjarna's own engine, which is fetched the first time. Without internet for that, the other program still can. */
export async function runHere(id: string) {
  const b = desktop();
  here.delete(id);
  if (!b?.engine) return ensureOllama();
  if (!(await b.engine.status()).installed) {
    const t = toast.loading("Getting the engine for models on this PC. Only the first time.");
    try {
      await b.engine.install((pct, stage) => toast.loading(`${stage}: ${pct}%`, { id: t }));
      toast.success("Ready. Models on this PC now run inside Stjarna.", { id: t });
    } catch {
      toast.dismiss(t);
      return ensureOllama();
    }
  }
  try {
    await load(`ollama/${id}`);
    here.add(id);
  } catch (e) {
    // A kind of model only the other program knows still runs there. One that's too big won't fit there either.
    if (/more memory/.test(String(e))) throw e;
    await ensureOllama().catch(() => {
      throw e;
    });
  }
}
export const ranHere = (id: string) => here.has(id);
/** The request for a model that runHere loaded goes to this engine. */
export function viaEngine<T extends object>(body: T): T {
  const b = body as { connection?: { providerId?: string }; modelId?: string };
  return b.connection?.providerId === "ollama" && ranHere(b.modelId ?? "") ? { ...body, connection: { ...b.connection, providerId: "engine" }, modelId: `ollama/${b.modelId}` } : body;
}

/** Load the model in the engine before a message goes to it (starts quietly, no other window). */
export async function ensureEngineModel(id: string) {
  const b = desktop();
  if (!b?.engine) throw new Error("Models on this PC work in the Stjarna desktop app.");
  await load(id);
}

/**
 * `onProgress` also gets the name to pause the download with.
 * Download a model by name (an Ollama library name or any Hugging Face GGUF) into Stjarna, getting the engine
 * first if this PC doesn't have it yet. Returns the model's id in the menu.
 */
export async function engineDownload(name: string, onProgress: (text: string, pct?: number, download?: string) => void): Promise<string> {
  const b = desktop();
  if (!b?.engine) throw new Error("Downloads to this PC work in the Stjarna desktop app.");
  if (!(await b.engine.status()).installed) {
    onProgress("Getting Stjarna's engine for this PC");
    await b.engine.install((pct, stage) => onProgress(stage, pct));
  }
  const r = await b.engine.download(name, (p) => onProgress("Downloading", p.total ? Math.round((p.got / p.total) * 100) : undefined, p.name));
  await syncEngineConnection();
  return r.id;
}
