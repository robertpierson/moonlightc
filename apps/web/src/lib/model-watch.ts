import { getProvider, type ModelInfo } from "@moonc/core";
import { getState, update, type SavedConnection } from "./store";

// Like Claude Code noticing a new model: every few hours, re-read each company's model list and say what's new.
const LAST = "moonc:model-check";
const EVERY = 6 * 3_600_000;

export type NewModels = { conn: SavedConnection; models: ModelInfo[] };

/** The models in `next` that weren't in `prev`. */
export function freshModels(prev: ModelInfo[], next: ModelInfo[]): ModelInfo[] {
  const had = new Set(prev.map((m) => m.id));
  return next.filter((m) => !had.has(m.id));
}

/** Checks each cloud company (at most every 6 hours unless forced), saves the new lists, returns what's new. */
export async function checkNewModels(force = false): Promise<NewModels[]> {
  const now = Date.now();
  if (!force && now - Number(localStorage.getItem(LAST) ?? 0) < EVERY) return [];
  localStorage.setItem(LAST, String(now));
  const conns = getState().connections.filter((c) => {
    const p = getProvider(c.providerId);
    return !p.local && !p.media && c.providerId !== "browser" && c.models.length > 0;
  });
  const found: NewModels[] = [];
  for (const c of conns) {
    try {
      const res = await fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providerId: c.providerId, apiKey: c.apiKey, baseURL: c.baseURL }) });
      const data = (await res.json().catch(() => ({}))) as { models?: ModelInfo[] };
      if (!res.ok || !data.models?.length) continue;
      const fresh = freshModels(c.models, data.models);
      update((s) => ({ ...s, connections: s.connections.map((x) => (x.id === c.id ? { ...x, models: data.models! } : x)) }));
      if (fresh.length) found.push({ conn: c, models: fresh });
    } catch {
      // Offline or the company is down: try again next time.
    }
  }
  return found;
}
