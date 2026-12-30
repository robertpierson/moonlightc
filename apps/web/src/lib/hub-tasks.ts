"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { desktop } from "./desktop";
import { onOtherWindow } from "./other-windows";

/** One piece of a job, done by its own helper. */
export interface JobPart {
  title: string;
  brief: string;
  state: "waiting" | "working" | "done" | "failed";
  /** The model that did it. */
  by?: string;
  /** What the helper came back with, or why it couldn't. Dropped once the job is finished. */
  result?: string;
}

/** One thing to do. Kept on this device only. */
export interface HubTask {
  id: string;
  text: string;
  /** Local date and time it's due, "YYYY-MM-DDTHH:mm" (from a datetime-local box). */
  due?: string;
  done?: boolean;
  /** Set once its reminder has shown, so it shows only once. */
  reminded?: boolean;
  createdAt: number;
  /** What the AI got done on it in the background (Hub > Work on my list), and with which model. */
  result?: string;
  by?: string;
  /** When the result arrived, so it lands in the Agent thread in order. */
  resultAt?: number;
  /** Why the AI couldn't work on it. */
  failed?: string;
  /** A session or folder you brought in from Today, so the AI can keep working on it. */
  link?: { kind: "chat" | "folder" | "code"; id: string; title: string };
  /** A job the agent took on from the conversation (a task without this is a plain to-do or reminder). */
  job?: {
    /** Everything the job needs to know, from what the person said. */
    brief: string;
    state: "waiting" | "working" | "needs_you" | "done" | "failed";
    /** The job's own back-and-forth: the person's replies on its page, and what the agent asked. */
    log?: { from: "you" | "moonc"; text: string; at: number }[];
    /** What it needs from the person before it can go on. */
    question?: string;
    startedAt?: number;
    /** The pieces it was split into, one helper each. Finished ones are kept, so a restart doesn't do them twice. */
    parts?: JobPart[];
    /** The person said a plain yes to this run's plan (Plan first). A new answer, a finished job or a stop clears it. */
    approved?: boolean;
    /** How many times work was handed out for this job. */
    rounds?: number;
    /** Text of the files sent along with the ask. */
    files?: string;
    /** The channel it was asked for in, where its messages go. */
    channel?: string;
  };
}

/** Where a task stands, for the Tasks list. */
export function taskState(t: HubTask): "needs_you" | "working" | "waiting" | "todo" | "done" {
  if (t.done) return "done";
  const s = t.job?.state;
  if (s === "working" || s === "waiting") return s;
  if (s === "needs_you" || s === "failed" || t.failed) return "needs_you";
  if (s === "done" || t.result) return "needs_you"; // finished work for them to look at, until they mark it done
  return "todo";
}

const KEY = "moonc:hub";
const listeners = new Set<() => void>();
let cache: HubTask[] | undefined;

export function readHubTasks(): HubTask[] {
  if (cache) return cache;
  try {
    cache = (JSON.parse(localStorage.getItem(KEY) ?? "{}") as { tasks?: HubTask[] }).tasks ?? [];
  } catch {
    cache = [];
  }
  return cache;
}
const EMPTY: HubTask[] = [];
export function writeHubTasks(tasks: HubTask[]) {
  cache = tasks;
  try {
    localStorage.setItem(KEY, JSON.stringify({ tasks }));
  } catch {
    // Storage full or blocked: the list still works until the page closes.
  }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
const otherWindow = new Set<() => void>();
/** Called after another window changed the list. */
export const onHubFromOtherWindow = (l: () => void) => (otherWindow.add(l), () => void otherWindow.delete(l));
onOtherWindow(KEY, () => {
  cache = undefined;
  listeners.forEach((l) => l());
  otherWindow.forEach((l) => l());
});
export const useHubTasks = () => useSyncExternalStore(subscribe, readHubTasks, () => EMPTY);

/** Whether a due time has passed. */
export const isPast = (due: string | undefined, now = Date.now()) => !!due && new Date(due).getTime() <= now;

/** Tasks whose time has come and that haven't been reminded about yet. */
export function dueReminders(tasks: HubTask[], now = Date.now()) {
  return tasks.filter((t) => !t.done && !t.reminded && isPast(t.due, now));
}

async function systemNotice(t: HubTask) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // Phones only show notices through the service worker.
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return void (await reg.showNotification("Reminder", { body: t.text, tag: `hub-${t.id}` }));
    new Notification("Reminder", { body: t.text, tag: `hub-${t.id}` });
  } catch {
    // The in-app notice still shows.
  }
}

/** Fired when a reminder's "Open Hub" is pressed; the app listens and switches to the Hub. */
export const OPEN_HUB_EVENT = "moonc:open-hub";

/**
 * While the app is open, shows each Hub reminder once when its time comes: an in-app notice with a way to the Hub,
 * and a system notice too if the person turned those on. Nothing runs when the app is closed.
 */
export function useHubReminders(onReminder?: (t: HubTask) => void) {
  useEffect(() => {
    if (desktop()?.extra) return; // the main window reminds, so you hear it once
    const check = () => {
      const tasks = readHubTasks();
      const due = dueReminders(tasks);
      if (!due.length) return;
      const ids = new Set(due.map((t) => t.id));
      writeHubTasks(tasks.map((t) => (ids.has(t.id) ? { ...t, reminded: true } : t)));
      for (const t of due) {
        onReminder?.(t);
        toast(`Reminder: ${t.text}`, { duration: 20_000, action: { label: "Open Orbit", onClick: () => dispatchEvent(new Event(OPEN_HUB_EVENT)) } });
        void systemNotice(t);
      }
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set once, when the app opens
  }, []);
}
