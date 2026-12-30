import { desktop } from "./desktop";
import { getState, updateNow } from "./store";

// Talks to Ollama's own API on this computer. Only used inside the desktop app.
const API = "http://127.0.0.1:11434";

export interface LocalModel {
  name: string;
  size: number;
  modified_at: string;
}

export async function listLocal(): Promise<LocalModel[]> {
  const res = await fetch(`${API}/api/tags`);
  if (!res.ok) throw new Error("The models on this PC aren't answering. Try again.");
  return ((await res.json()) as { models: LocalModel[] }).models;
}

export async function removeFromOllama(name: string) {
  await ensureOllama();
  const res = await fetch(`${API}/api/delete`, { method: "DELETE", body: JSON.stringify({ model: name }) });
  if (!res.ok) throw new Error(`Couldn't delete ${name}.`);
  await syncOllamaConnection();
}

/** Keep the models Ollama downloaded in the model picker, as "On this PC". */
export async function syncOllamaConnection() {
  const models = (await listLocal()).map((m) => ({ id: m.name, name: m.name }));
  const now = getState().connections.find((c) => c.providerId === "ollama");
  if (now?.label === "On this PC" && now.models.map((m) => m.id).join("\n") === models.map((m) => m.id).join("\n")) return; // nothing new
  if (!now && !models.length) return;
  updateNow((s) => {
    const existing = s.connections.find((c) => c.providerId === "ollama");
    if (!models.length) return { ...s, connections: s.connections.filter((c) => c.providerId !== "ollama") };
    if (existing) return { ...s, connections: s.connections.map((c) => (c === existing ? { ...c, label: "On this PC", models } : c)) };
    const conn = { id: "ollama-local", providerId: "ollama", apiKey: "", label: "On this PC", models, addedAt: Date.now() };
    return { ...s, connections: [...s.connections, conn], lastModel: s.lastModel ?? { connectionId: conn.id, modelId: models[0].id } };
  });
}

/** Desktop: make sure Ollama's engine is running in the background (no Ollama window), starting it if needed. */
export async function ensureOllama() {
  const b = desktop();
  if (!b) return;
  const st = await b.ollama.status();
  if (st.running) return;
  if (!st.installed) throw new Error("This model can't run on this PC yet. Get the engine in Settings > Local models.");
  await b.ollama.start();
}
