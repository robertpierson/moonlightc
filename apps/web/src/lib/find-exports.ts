"use client";

import { toast } from "sonner";
import { desktop } from "./desktop";

type Found = { id: string; name: string };
const SEEN = "moonc:exports-seen";
const seen = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(SEEN) ?? "[]");
  } catch {
    return [];
  }
};
const markSeen = (found: Found[]) => {
  try {
    localStorage.setItem(SEEN, JSON.stringify([...new Set([...seen(), ...found.map((f) => f.id)])].slice(-50)));
  } catch {}
};

/** Brings in the chat exports the PC app found, and says how it went. */
export async function bringIn(found: Found[]) {
  const pc = desktop()!.exports!;
  markSeen(found);
  try {
    const bytes = await Promise.all(found.map((f) => pc.read(f.id)));
    const { importChats } = await import("./import-chats");
    toast.success(await importChats(found.flatMap((f, i) => (bytes[i] ? [new File([bytes[i]], f.name)] : [])), true));
  } catch (err) {
    toast.error(err instanceof Error && !(err instanceof SyntaxError) ? err.message : "That file isn't a ChatGPT or Claude export.");
  }
}

/** PC app: a ChatGPT or Claude export that was just downloaded is offered once, at the start and when you come back. */
export function offerExports() {
  const pc = desktop()?.exports;
  if (!pc) return () => {};
  let last = 0;
  const look = async () => {
    if (Date.now() - last < 30_000) return;
    last = Date.now();
    const old = seen();
    const found = (await pc.find().catch(() => [])).filter((f) => !old.includes(f.id));
    if (!found.length) return;
    markSeen(found);
    toast("Your ChatGPT or Claude chats are on this PC.", { id: "exports", description: found[0].name, duration: 30_000, closeButton: true, action: { label: "Bring them in", onClick: () => void bringIn(found) } });
  };
  void look();
  addEventListener("focus", look);
  return () => removeEventListener("focus", look);
}
