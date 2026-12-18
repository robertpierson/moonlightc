"use client";

import { STUDIO_PROVIDERS, type MediaModel } from "@moonc/core";
import { addItem, type GalleryItem } from "./gallery";
import { getState } from "./store";

/** The first connection you have that can paint (OpenAI, Gemini, fal, xAI, Replicate). */
export function imageConnection() {
  return getState().connections.find((c) => STUDIO_PROVIDERS.find((p) => p.id === c.providerId)?.kinds.includes("image"));
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

/** Make a picture for the chat with your image model; it is kept in your Studio gallery. Returns its gallery id. */
export async function makeChatImage(prompt: string, aspectRatio?: string): Promise<{ id: string; model: string }> {
  const c = imageConnection();
  if (!c) throw new Error("No image model connected. Add an OpenAI, Google Gemini, fal, xAI or Replicate key in Models and keys.");
  const connection = { providerId: c.providerId, apiKey: c.apiKey, baseURL: c.baseURL };
  const { models } = await post<{ models: MediaModel[] }>("/api/studio/models", { connection, kind: "image" });
  const modelId = models[0]?.id;
  if (!modelId) throw new Error("Your image provider didn't list any image models.");
  const d = await post<{ base64: string; mediaType: string }>("/api/studio/generate", { connection, kind: "image", modelId, prompt, aspectRatio });
  const item: GalleryItem = {
    id: crypto.randomUUID(),
    kind: "image",
    prompt,
    providerId: c.providerId,
    modelId,
    mediaType: d.mediaType,
    blob: new Blob([Uint8Array.from(atob(d.base64), (ch) => ch.charCodeAt(0))], { type: d.mediaType }),
    createdAt: Date.now(),
  };
  await addItem(item);
  return { id: item.id, model: modelId };
}
