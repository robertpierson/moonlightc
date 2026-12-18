"use client";

import { readyKit, SHARED_ID, type Kit } from "./kit-data";
import { update, type Mode } from "./store";

export { KITS, readyKit, kitAppHref, type Kit } from "./kit-data";

/** A ready-made kit, or a shared one from the server. Undefined when the link doesn't work. */
export async function loadKit(id: string): Promise<Kit | undefined> {
  const ready = readyKit(id);
  if (ready) return ready;
  if (!SHARED_ID.test(id)) return undefined;
  const r = await fetch(`/api/kit/${encodeURIComponent(id)}`).catch(() => undefined);
  if (!r?.ok) return undefined;
  const d = (await r.json().catch(() => null)) as Omit<Kit, "id"> | null;
  return d?.name && d.instructions ? { ...d, id } : undefined;
}

export const kitModeId = (k: Pick<Kit, "id">) => `kit-${k.id}`;

/** Turn a kit into one of your modes (or refresh it if you already have it). Returns the mode's id. */
export function addKit(k: Kit) {
  const id = kitModeId(k);
  const m: Mode = { id, name: k.name.slice(0, 40), instructions: k.instructions, temperature: k.temperature };
  update((s) => ({ ...s, modes: s.modes.some((x) => x.id === id) ? s.modes.map((x) => (x.id === id ? m : x)) : [...s.modes, m] }));
  return id;
}

