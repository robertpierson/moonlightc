"use client";

import { useSyncExternalStore } from "react";
import { describe as describeSchedule, inZone, nextRun, type Schedule } from "./schedule";
import { readHubTasks, taskState, writeHubTasks, type HubTask } from "./hub-tasks";
import { postInbox, readInbox } from "./inbox";
import { startJob } from "./hub-worker";
import { comingUp, refreshCalendars, type CalendarEvent } from "./calendar-links";
import { readUnread, refreshUnread } from "./mail";
import { onOtherWindow } from "./other-windows";

// What the Agent does on its own, while Stjarna is open: jobs that repeat, and a brief each morning.

export interface Repeat {
  id: string;
  title: string;
  brief: string;
  schedule: Schedule;
  /** Only a reminder: it goes on your list at that time instead of starting a job. */
  remind?: boolean;
  /** When it runs next (ms). */
  next: number;
}
export interface BriefSetting {
  on: boolean;
  /** "HH:MM", local. */
  time: string;
  /** The day of the last brief, "YYYY-MM-DD". */
  last?: string;
}

const REPEATS = "moonc:agent-repeats";
const BRIEF = "moonc:agent-brief";
const ZONE = "moonc:time-zone";
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
let repeatsCache: Repeat[] | undefined;
let briefCache: BriefSetting | undefined;
const EMPTY: Repeat[] = [];
const DEFAULT_BRIEF: BriefSetting = { on: true, time: "08:00" };

export function readRepeats(): Repeat[] {
  if (repeatsCache) return repeatsCache;
  try {
    repeatsCache = (JSON.parse(localStorage.getItem(REPEATS) ?? "[]") as Repeat[]) ?? [];
  } catch {
    repeatsCache = [];
  }
  return repeatsCache;
}
function writeRepeats(r: Repeat[]) {
  repeatsCache = r;
  try {
    localStorage.setItem(REPEATS, JSON.stringify(r));
  } catch {}
  changed();
}
export const useRepeats = () => useSyncExternalStore(subscribe, readRepeats, () => EMPTY);

export function readBrief(): BriefSetting {
  if (briefCache) return briefCache;
  try {
    briefCache = { ...DEFAULT_BRIEF, ...(JSON.parse(localStorage.getItem(BRIEF) ?? "{}") as Partial<BriefSetting>) };
  } catch {
    briefCache = DEFAULT_BRIEF;
  }
  return briefCache;
}
export function writeBrief(p: Partial<BriefSetting>) {
  briefCache = { ...readBrief(), ...p };
  try {
    localStorage.setItem(BRIEF, JSON.stringify(briefCache));
  } catch {}
  changed();
}
export const useBrief = () => useSyncExternalStore(subscribe, readBrief, () => DEFAULT_BRIEF);

onOtherWindow(REPEATS, () => {
  repeatsCache = undefined;
  changed();
});
onOtherWindow(BRIEF, () => {
  briefCache = undefined;
  changed();
});

const pad = (n: number) => String(n).padStart(2, "0");

/** The time zone the calendar runs on. Undefined is this computer's own. */
export function readZone(): string | undefined {
  try {
    return localStorage.getItem(ZONE) || undefined;
  } catch {}
}
/** Changes the calendar's time zone. "8:00" stays 8:00, in the new zone. */
export function writeZone(zone?: string) {
  try {
    if (zone) localStorage.setItem(ZONE, zone);
    else localStorage.removeItem(ZONE);
  } catch {}
  writeRepeats(readRepeats().map((r) => ({ ...r, next: nextRun(r.schedule, new Date(), zone).getTime() })));
}
export const useZone = () => useSyncExternalStore(subscribe, readZone, () => undefined);
onOtherWindow(ZONE, changed);

/** Read how often from words like "every weekday at 9am", "every morning", "every 3 hours". */
export function parseRepeat(words: string): Schedule | undefined {
  const w = ` ${words.toLowerCase()} `;
  const hours = /every\s+(\d{1,2})\s*h(ou)?rs?\b/.exec(w) ?? (/\bhourly\b|every hour\b/.test(w) ? ["", "1"] : null);
  if (hours) return { kind: "hourly", every: Math.max(1, Math.min(24, Number(hours[1]))) };
  const t = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/.exec(w) ?? /\bat\s+(\d{1,2}):(\d{2})\b/.exec(w);
  let h: number | undefined;
  let m = 0;
  if (t) {
    h = Number(t[1]) % (t[3] ? 12 : 24);
    if (t[3] === "pm") h += 12;
    m = Number(t[2] ?? 0);
  } else if (/morning/.test(w)) h = 8;
  else if (/noon|lunch/.test(w)) h = 12;
  else if (/afternoon/.test(w)) h = 15;
  else if (/evening|night/.test(w)) h = 19;
  const day = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].findIndex((d) => new RegExp(`every\\s+${d}\\w*\\b|\\bweekly\\b.*\\b${d}\\w*day\\b`).test(w));
  if (day >= 0) return { kind: "weekly", day, time: `${pad(h ?? 9)}:${pad(m)}` };
  if (/every month|monthly|each month/.test(w)) return { kind: "monthly", date: Math.max(1, Math.min(31, Number(/\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(w)?.[1] ?? 1))), time: `${pad(h ?? 9)}:${pad(m)}` };
  const weekdays = /weekday|work ?day|monday to friday|mon-fri/.test(w);
  if (h === undefined && !/daily|every ?day|each day/.test(w) && !weekdays) return undefined;
  return { kind: "daily", time: `${pad(h ?? 9)}:${pad(m)}`, weekdaysOnly: weekdays || undefined };
}

export const describeRepeat = (r: Repeat) => describeSchedule(r.schedule);

/** A job that repeats. Returns undefined when the timing can't be read. */
export function addRepeat(title: string, brief: string, when: string, now = new Date()) {
  const schedule = parseRepeat(when);
  if (!schedule) return;
  return planRepeat({ title, brief, schedule }, now);
}
/** Puts something on the calendar: a job or a reminder, once or again and again. */
export function planRepeat(p: Pick<Repeat, "title" | "brief" | "schedule" | "remind">, now = new Date()) {
  const r: Repeat = { ...p, id: crypto.randomUUID(), title: p.title.slice(0, 120), brief: p.brief.slice(0, 4000), next: nextRun(p.schedule, now, readZone()).getTime() };
  writeRepeats([...readRepeats(), r]);
  return r;
}
export const removeRepeat = (id: string) => writeRepeats(readRepeats().filter((r) => r.id !== id));

/** The morning brief: what's ready for them, what's being worked on, and what's due today. */
export function briefText(tasks: HubTask[], now: Date, { events = [], unread = 0 }: { events?: CalendarEvent[]; unread?: number } = {}) {
  const open = tasks.filter((t) => !t.done);
  const ready = open.filter((t) => taskState(t) === "needs_you");
  const working = open.filter((t) => ["working", "waiting"].includes(taskState(t)));
  const today = inZone(now).day;
  const dueToday = open.filter((t) => t.due?.startsWith(today));
  const overdue = open.filter((t) => t.due && t.due < `${today}T00:00`);
  const time = (due: string) => new Date(due).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const names = (l: HubTask[]) => l.slice(0, 4).map((t) => t.text).join(", ") + (l.length > 4 ? ` and ${l.length - 4} more` : "");
  const lines = [
    events.length ? `On today: ${events.slice(0, 5).map((e) => (e.allDay ? e.title : `${e.title} at ${time(e.start)}`)).join(", ")}${events.length > 5 ? ` and ${events.length - 5} more` : ""}.` : "",
    unread ? `${unread} unread ${unread === 1 ? "email" : "emails"}.` : "",
    ready.length ? `Ready for you: ${names(ready)}.` : "",
    working.length ? `I'm working on ${names(working)}.` : "",
    dueToday.length ? `Due today: ${dueToday.slice(0, 4).map((t) => `${t.text} at ${time(t.due!)}`).join(", ")}.` : "",
    overdue.length ? `Overdue: ${names(overdue)}.` : "",
  ].filter(Boolean);
  return `Good morning. ${lines.length ? lines.join(" ") : "Nothing is waiting on you today."}`;
}

/** Run what's due: repeating jobs whose time came, and the morning brief once a day. Called every half minute. */
export function tick(now = new Date()) {
  void refreshCalendars(now.getTime());
  void refreshUnread(now.getTime());
  const zone = readZone();
  const due = readRepeats().filter((r) => r.next <= now.getTime());
  if (due.length) {
    const ran = (r: Repeat) => due.some((d) => d.id === r.id);
    writeRepeats(readRepeats().flatMap((r) => (!ran(r) ? [r] : r.schedule.kind === "once" ? [] : [{ ...r, next: nextRun(r.schedule, now, zone).getTime() }])));
    for (const r of due) {
      if (r.remind) {
        // Due now, so the same reminder as any other to-do shows, and it stays on the list until it's done.
        const at = inZone(now);
        writeHubTasks([...readHubTasks(), { id: crypto.randomUUID(), text: r.title, due: `${at.day}T${at.time}`, createdAt: Date.now() }]);
        continue;
      }
      const id = startJob(r.title, r.brief);
      postInbox({ from: "moonc", text: `Starting your ${describeRepeat(r).toLowerCase()} job: ${r.title}.`, taskId: id, kind: "started" });
    }
  }
  const b = readBrief();
  const { day: today, time } = inZone(now, zone);
  // Once a day, at its time or the first time the app is open after it (not after 4 PM: by then it's no brief).
  if (b.on && b.last !== today && time >= b.time && time < "16:00") {
    writeBrief({ last: today });
    if (!readInbox().some((x) => x.kind === "brief" && inZone(new Date(x.at), zone).day === today)) postInbox({ from: "moonc", text: briefText(readHubTasks(), now, { events: comingUp(now, 1).filter((e) => (e.allDay ? e.start <= today : inZone(new Date(e.start), zone).day === today)), unread: readUnread() }), kind: "brief" });
  }
}
