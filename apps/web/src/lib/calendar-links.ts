"use client";

import { useEffect } from "react";
import { kept } from "./kept";
import { readSecret, writeSecret } from "./keychain";

/** Another calendar shown in Orbit's, by its private link. Anyone with the link can read that calendar, so the link is in the keychain. */
export interface CalendarLink {
  id: string;
  name: string;
}
export interface CalendarEvent {
  id: string;
  title: string;
  /** ISO time, or "YYYY-MM-DD" when it lasts all day. */
  start: string;
  end: string;
  allDay?: boolean;
  where?: string;
  /** Its video call (Meet, Zoom, Teams…). */
  join?: string;
  /** Which linked calendar it's from. */
  from?: string;
}

const links = kept<CalendarLink[]>("moonc:calendar-links", []);
/** The last look at each calendar, so events show straight away and Orbit knows them offline. */
const seen = kept<Record<string, { at: number; events: CalendarEvent[] }>>("moonc:calendar-events", {});
export const useCalendarLinks = links.use;
export const readCalendarLinks = links.read;

async function look(url: string) {
  const res = await fetch("/api/calendar-feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) }).catch(() => undefined);
  const d = (await res?.json().catch(() => ({}))) as { name?: string; events?: CalendarEvent[]; error?: string } | undefined;
  if (!res?.ok || !d?.events) throw new Error(d?.error ?? "That calendar couldn't be reached. Check your internet.");
  return { name: d.name, events: d.events };
}

export async function addCalendarLink(url: string) {
  const { name, events } = await look(url.trim());
  const id = crypto.randomUUID();
  await writeSecret(`cal:${id}`, url.trim());
  seen.write({ ...seen.read(), [id]: { at: Date.now(), events } });
  links.write([...links.read(), { id, name: name?.slice(0, 60) || "Calendar" }]);
}
export async function removeCalendarLink(id: string) {
  links.write(links.read().filter((l) => l.id !== id));
  seen.write(Object.fromEntries(Object.entries(seen.read()).filter(([k]) => k !== id)));
  await writeSecret(`cal:${id}`, null);
}

const EVERY = 15 * 60_000;
let looking = false;
/** Looks at each linked calendar again once its last look is a quarter of an hour old. */
export async function refreshCalendars(now = Date.now()) {
  if (looking) return;
  looking = true;
  try {
    for (const l of links.read()) {
      if (now - (seen.read()[l.id]?.at ?? 0) < EVERY) continue;
      const got = await look(await readSecret(`cal:${l.id}`)).catch(() => undefined);
      // Still linked after the wait? A calendar that can't be reached keeps what it showed and is tried again later.
      if (got && links.read().some((x) => x.id === l.id)) seen.write({ ...seen.read(), [l.id]: { at: now, events: got.events } });
    }
  } finally {
    looking = false;
  }
}

const all = (list: CalendarLink[], from: Record<string, { events: CalendarEvent[] }>) => list.flatMap((l) => (from[l.id]?.events ?? []).map((e) => ({ ...e, from: l.name })));
export function useCalendarEvents(): CalendarEvent[] {
  const list = links.use();
  const from = seen.use();
  useEffect(() => {
    void refreshCalendars();
    const t = setInterval(() => void refreshCalendars(), 60_000);
    return () => clearInterval(t);
  }, []);
  return all(list, from);
}

/** What's on in the next days, for Orbit and the morning brief. */
export function comingUp(now: Date, days = 7, events = all(links.read(), seen.read())) {
  const until = now.getTime() + days * 86_400_000;
  const when = (iso: string, allDay?: boolean) => new Date(allDay ? `${iso}T00:00` : iso).getTime();
  return events
    .filter((e) => when(e.end, e.allDay) > now.getTime() && when(e.start, e.allDay) < until)
    .sort((a, b) => when(a.start, a.allDay) - when(b.start, b.allDay));
}
export const eventLine = (e: CalendarEvent) =>
  `${e.title.slice(0, 80)} (${e.allDay ? `${new Date(`${e.start}T12:00`).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}, all day` : new Date(e.start).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })})`;

/** Google Calendar's own "new event" page, filled in. Works for anyone signed in to Google, with nothing to connect. */
export function googleEventLink(title: string, start: Date, minutes = 60) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${stamp(start)}/${stamp(new Date(start.getTime() + minutes * 60_000))}` })}`;
}
