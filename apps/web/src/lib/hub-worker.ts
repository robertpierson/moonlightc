"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { askModel, pickModel } from "./ask";
import { getState } from "./store";
import { chatText } from "./summarize";
import { OPEN_HUB_EVENT, readHubTasks, writeHubTasks, type HubTask } from "./hub-tasks";

// Background work never uses Claude Code (it can change files and run commands) or your home PC.
const SKIP = ["claude-code", "home-pc"];
export const workerModel = () => pickModel(undefined, SKIP);

/** What the AI is asked for each task: get it as far as it can from here, and say what it needs from you. */
export const workPrompt = (t: HubTask) =>
  `I'm busy, so you're working through my to-do list for me. The task: "${t.text}"${t.due ? ` (due ${t.due.replace("T", " ")})` : ""}.\n\nGet it as far along as you can from here: write any draft it needs (email, message, outline), work out what I'd need to know, and break anything big into the next few concrete steps. You can't send, buy or sign anything, so end with a short "What I need from you" list. Keep it brief and ready to use.${linked(t)}`;

/** A session or folder brought in from Today: what the AI needs to pick it up (the latest part, to stay small). */
function linked(t: HubTask) {
  const l = t.link;
  if (!l) return "";
  const s = getState();
  if (l.kind === "chat") {
    const c = s.chats.find((x) => x.id === l.id);
    return c ? `\n\nHere is that session so far (latest part):\n${chatText(c).slice(-6000)}` : "";
  }
  if (l.kind === "folder") {
    const f = s.projects?.find((x) => x.id === l.id);
    const inside = s.chats.filter((c) => c.projectId === l.id).map((c) => `- ${c.title}`).join("\n");
    return f ? `\n\nThe folder "${f.name}".${f.instructions ? ` Its instructions: ${f.instructions}` : ""}\nSessions in it:\n${inside || "(none yet)"}` : "";
  }
  return `\n\nIt's the code project "${l.title}". Suggest the next few changes and what to test.`;
}

let busy: { id: string; stop: AbortController } | undefined;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
/** The task the AI is working on right now, if any. */
export const useWorkingOn = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => busy?.id,
    () => undefined,
  );

const patch = (id: string, p: Partial<HubTask>) => writeHubTasks(readHubTasks().map((t) => (t.id === id ? { ...t, ...p } : t)));
export const stopWork = () => busy?.stop.abort();

/**
 * Works through the open tasks that have no result yet, one at a time, while the app is open (switching tabs is fine).
 * Each result is kept on its task. `only` limits it to one task.
 */
export async function workOnList(only?: string) {
  if (busy) return;
  const m = workerModel();
  if (!m) return void toast.error("Add a chat model first (Models and keys). Claude Code isn't used for this.");
  let finished = 0;
  for (;;) {
    const t = readHubTasks().find((x) => !x.done && !x.result && (only ? x.id === only : !x.failed));
    if (!t) break;
    busy = { id: t.id, stop: new AbortController() };
    changed();
    try {
      const result = await askModel(m, [{ role: "user", text: workPrompt(t) }], `hub-${t.id}`, busy.stop.signal, undefined, true);
      patch(t.id, { result: result.trim() || "(no answer)", resultAt: Date.now(), failed: undefined, by: m.name });
      finished++;
    } catch (e) {
      const stopped = busy.stop.signal.aborted;
      if (!stopped) patch(t.id, { failed: e instanceof Error ? e.message : String(e) });
      busy = undefined;
      changed();
      if (stopped || only) break;
      continue;
    }
    busy = undefined;
    changed();
    if (only) break;
  }
  busy = undefined;
  changed();
  if (finished) {
    const msg = `Your agent worked on ${finished} task${finished === 1 ? "" : "s"}.`;
    toast.success(msg, { action: { label: "Open Agent", onClick: () => dispatchEvent(new Event(OPEN_HUB_EVENT)) } });
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      try {
        new Notification("MoonlightC", { body: msg, tag: "hub-work" });
      } catch {}
    }
  }
}
