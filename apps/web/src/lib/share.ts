"use client";

import { useEffect, useState } from "react";
import { track } from "./analytics";
import { desktop } from "./desktop";
import type { Chat } from "./store";
import { supabase } from "./supabase/client";

const SITE = "https://moonlightc.netlify.app";

/** A read-only copy of a chat's text (no files) at a link anyone can open. Returns the link. */
export async function shareChat(c: Chat): Promise<string> {
  const sb = supabase();
  if (!(await sb.auth.getUser()).data.user) throw new Error("Sign in to share chats.");
  const id = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const messages = c.messages.flatMap((m) => {
    const text = m.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n").trim();
    return (m.role === "user" || m.role === "assistant") && text ? [{ role: m.role, text }] : [];
  });
  if (!messages.length) throw new Error("There's nothing to share in this chat yet.");
  const { error } = await sb.from("shared_chats").insert({ id, title: c.title.slice(0, 200) || "Chat", messages });
  if (error) throw new Error(/check/i.test(error.message) ? "This chat is too long to share." : error.message);
  return `${desktop() ? SITE : location.origin}/share/${id}`;
}

export type SharedLink = { id: string; title: string; created_at: string };
export const sharedLinks = async () => ((await supabase().from("shared_chats").select("id, title, created_at").order("created_at", { ascending: false })).data ?? []) as SharedLink[];
export const unshare = async (id: string) => void (await supabase().from("shared_chats").delete().eq("id", id));
export const shareUrl = (id: string) => `${desktop() ? SITE : location.origin}/share/${id}`;

// ---- Sharing one answer, no account needed ----

type MyShare = { id: string; token: string; title: string; at: number; kind?: "class" };
const MINE = "moonc:my-shares";
const BROWSER = "moonc:share-browser";
const randomKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function browserKey() {
  let k = localStorage.getItem(BROWSER);
  if (!k || !/^[A-Za-z0-9_-]{16,40}$/.test(k)) {
    k = randomKey();
    localStorage.setItem(BROWSER, k);
  }
  return k;
}

const myShares = (): MyShare[] => {
  try {
    return JSON.parse(localStorage.getItem(MINE) ?? "[]") as MyShare[];
  } catch {
    return [];
  }
};

/** The secret this browser kept for a link it made, if any (it lets you stop sharing it). */
export const shareToken = (id: string) => myShares().find((s) => s.id === id)?.token;

/** Strip text files that were pasted into a question; the link keeps only what was typed. */
export const typedPart = (text: string) => text.replace(/<file name="[^"]*">\n[\s\S]*?\n<\/file>\n\n/g, "").trim();

/** A short name for a shared answer: the start of its question. */
export function shareTitle(question: string) {
  const q = question.replace(/\s+/g, " ").trim();
  return q ? (q.length > 80 ? `${q.slice(0, 79)}…` : q) : "Shared answer";
}

async function makeLink(title: string, fields: Record<string, unknown>, api = "/api/share"): Promise<string> {
  const token = randomKey();
  const r = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...fields, title, browser: browserKey(), token }) });
  const d = (await r.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!r.ok || !d.id) throw new Error(d.error ?? "Couldn't make the link. Try again.");
  const mine: MyShare = { id: d.id, token, title, at: Date.now(), ...(api === "/api/class" ? { kind: "class" as const } : {}) };
  localStorage.setItem(MINE, JSON.stringify([mine, ...myShares()].slice(0, 200)));
  return d.id;
}

/** Put one question and its answer at a link anyone can open. Works signed out. Returns the link. */
export async function shareAnswer(question: string, answer: string): Promise<string> {
  const q = typedPart(question);
  return shareUrl(await makeLink(shareTitle(q), { question: q, answer: answer.trim() }));
}

/** Put a Compare showdown (one question, two or three models' answers) at a link. Returns the link. */
export async function shareShowdown(question: string, answers: { model: string; text: string }[]): Promise<string> {
  const q = typedPart(question);
  return shareUrl(await makeLink(shareTitle(q), { question: q, answers: answers.map((a) => ({ model: a.model, text: a.text.trim() })) }));
}

/** Stop sharing a link this browser made. */
export async function unshareAnswer(id: string) {
  const token = shareToken(id);
  if (!token) return false;
  const r = await fetch(`/api/share/${id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  if (r.ok) localStorage.setItem(MINE, JSON.stringify(myShares().filter((s) => s.id !== id)));
  return r.ok;
}

// ---- Study kits: a set of instructions at a link that opens the app with it on ----

export const kitUrl = (id: string) => `${desktop() ? SITE : location.origin}/kits/${id}`;

/** Put a kit (a name and its instructions) at a link anyone can open. Works signed out. Returns the link. */
export async function shareKit(k: { name: string; about?: string; instructions: string; temperature?: number }): Promise<string> {
  const name = k.name.replace(/\s+/g, " ").trim().slice(0, 60);
  return kitUrl(await makeLink(name, { name, about: (k.about ?? "").trim().slice(0, 200), instructions: k.instructions.trim(), temperature: k.temperature }, "/api/kit"));
}

/** Stop sharing a kit this browser made. */
export async function unshareKit(id: string) {
  const token = shareToken(id);
  if (!token) return false;
  const r = await fetch(`/api/kit/${id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  if (r.ok) localStorage.setItem(MINE, JSON.stringify(myShares().filter((s) => s.id !== id)));
  return r.ok;
}

// ---- Class links: a class name and starter kits, for a teacher to give students ----

export const classUrl = (id: string) => `${desktop() ? SITE : location.origin}/class/${id}`;

/** Make a class link from ready-made kit ids. Works signed out. Returns the link. */
export async function shareClass(c: { name: string; kits: string[] }): Promise<string> {
  const name = c.name.replace(/\s+/g, " ").trim().slice(0, 80);
  return classUrl(await makeLink(name, { name, kits: c.kits }, "/api/class"));
}

/** Class links this browser made, newest first. */
export const myClassLinks = () => myShares().filter((s) => s.kind === "class").map((s) => ({ id: s.id, name: s.title, url: classUrl(s.id) }));

/** Stop sharing a class link this browser made. */
export async function unshareClass(id: string) {
  const token = shareToken(id);
  if (!token) return false;
  const r = await fetch(`/api/class/${id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
  if (r.ok) localStorage.setItem(MINE, JSON.stringify(myShares().filter((s) => s.id !== id)));
  return r.ok;
}

// ---- Counting who opened a link (no names, just a number) ----

const OPENED = "moonc:opened";
type ShareKind = "answer" | "kit" | "class";

/** Count one open of someone else's shared link, once per browser. Your own links don't count. */
export function countOpen(kind: ShareKind, id: string) {
  if (shareToken(id)) return;
  try {
    const seen = JSON.parse(localStorage.getItem(OPENED) ?? "[]") as string[];
    if (seen.includes(id)) return;
    localStorage.setItem(OPENED, JSON.stringify([...seen.slice(-199), id]));
  } catch {
    return;
  }
  track("share.opened", { kind, id });
}

/** How many people opened a link this browser made, or null if it isn't yours or the number can't be read. */
export async function opensOf(kind: ShareKind, id: string): Promise<number | null> {
  const token = shareToken(id);
  if (!token) return null;
  const r = await fetch("/api/opens", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, id, token }) }).catch(() => null);
  if (!r?.ok) return null;
  const d = (await r.json().catch(() => ({}))) as { opens?: unknown };
  return typeof d.opens === "number" ? d.opens : null;
}

/** "Opened by 3 people" for the person who made the link. */
export const opensLine = (n: number) => (n === 0 ? "Nobody has opened it yet" : `Opened by ${n} ${n === 1 ? "person" : "people"}`);

/** Hand a link on: the phone's share sheet where there is one, else copy it. Says which happened. */
export async function handOn(url: string, title: string): Promise<"shared" | "copied" | "shown"> {
  if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title, url });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "shown";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "shown";
  }
}

let canShare: Promise<boolean> | undefined;
/** Whether this server can make share links. Asked once per page load. */
export function sharingOn(): Promise<boolean> {
  canShare ??= fetch("/api/share")
    .then((r): Promise<{ on?: boolean }> | { on?: boolean } => (r.ok ? r.json() : {}))
    .then((d) => d.on === true)
    .catch(() => false);
  return canShare;
}

/** True once we know this server can make share links. */
export const useSharingOn = () => useSharing() === true;
/** Like useSharingOn, but undefined until the server has answered, so nothing flickers while it loads. */
export function useSharing() {
  const [on, setOn] = useState<boolean>();
  useEffect(() => {
    let live = true;
    void sharingOn().then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  return on;
}
