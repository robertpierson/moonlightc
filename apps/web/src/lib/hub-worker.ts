"use client";

import { agentLevel } from "./agent-level";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { askModel, pickModel } from "./ask";
import { getState } from "./store";
import { chatText } from "./summarize";
import { relevantMemories } from "./context";
import { postInbox } from "./inbox";
import { noToolSupport } from "./local-chat";
import { OPEN_HUB_EVENT, readHubTasks, writeHubTasks, type HubTask } from "./hub-tasks";

// Background jobs never use Claude Code (it can change files and run commands) or your home PC.
const SKIP = ["claude-code", "home-pc"];
export const workerModel = () => pickModel(undefined, SKIP);

/** How many jobs run at once. More wait their turn. */
const AT_ONCE = 2;

/** What the AI is asked for a job: do it now and come back with the finished result. */
export function workPrompt(t: HubTask) {
  const job = t.job;
  const log = (job?.log ?? []).map((l) => `${l.from === "you" ? "They said" : "You asked"}: ${l.text}`).join("\n");
  return [
    `You're doing a job for this person in the background while they do other things. The job: "${t.text}".`,
    job?.brief ? `What they asked: ${job.brief}` : "",
    t.due ? `It's due ${t.due.replace("T", " ")}.` : "",
    log ? `Since then:\n${log}` : "",
    memories(t),
    // Plan first: the job comes back as a plan to approve; their answer either approves it or changes it.
    agentLevel() === "plan"
      ? log
        ? `The person's permission level is Plan first. If their latest answer approves your plan, do the work now and give the finished result. If it asks for changes, give the changed plan and end with one line that starts with QUESTION: Should I go ahead with this plan?`
        : `The person's permission level is Plan first, so don't do the job yet. Give a short numbered plan of how you'd do it, and end with one line that starts with QUESTION: Should I go ahead with this plan?`
      : `Do the work now and give the finished result, ready to use: the answer, the draft, the plan or the comparison, with the facts it rests on. Read web pages and search when you have the tools. Keep it as short as the job allows. You can't send, buy, sign or delete anything, so prepare those and say what's left for them. Only if you truly can't go on without their answer, end with one line that starts with QUESTION: and the question.`,
    linked(t),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** What the person's memory says that bears on this job (when memory is on). */
function memories(t: HubTask) {
  const m = getState().memory;
  if (!m?.enabled || !m.items.length) return "";
  const picked = relevantMemories(m.items, `${t.text} ${t.job?.brief ?? ""}`).map((x) => x.text);
  return picked.length ? `What you know about them: ${picked.join("; ")}.` : "";
}

/** A session or folder brought in from Today: what the AI needs to pick it up (the latest part, to stay small). */
function linked(t: HubTask) {
  const l = t.link;
  if (!l) return "";
  const s = getState();
  if (l.kind === "chat") {
    const c = s.chats.find((x) => x.id === l.id);
    return c ? `Here is that session so far (latest part):\n${chatText(c).slice(-6000)}` : "";
  }
  if (l.kind === "folder") {
    const f = s.projects?.find((x) => x.id === l.id);
    const inside = s.chats.filter((c) => c.projectId === l.id).map((c) => `- ${c.title}`).join("\n");
    return f ? `The folder "${f.name}".${f.instructions ? ` Its instructions: ${f.instructions}` : ""}\nSessions in it:\n${inside || "(none yet)"}` : "";
  }
  return `It's the code project "${l.title}". Suggest the next few changes and what to test.`;
}

/** Splits a job's answer into its result and the question it ends on, if any. */
export function splitQuestion(out: string): { result: string; question?: string } {
  const lines = out.trimEnd().split("\n");
  const at = lines.findLastIndex((l) => /^\s*\**QUESTION:\**\s*/i.test(l));
  if (at < 0) return { result: out.trim() };
  const question = lines[at].replace(/^\s*\**QUESTION:\**\s*/i, "").trim();
  return { result: lines.slice(0, at).join("\n").trim(), question: question || undefined };
}

// The jobs running now, what each has written so far, and how to stop it.
const running = new Map<string, { text: string; stop: AbortController }>();
const listeners = new Set<() => void>();
let version = 0;
const changed = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
/** What a running job has written so far (undefined when it isn't running). */
export const useJobText = (id?: string) =>
  useSyncExternalStore(
    subscribe,
    () => (id ? running.get(id)?.text : undefined),
    () => undefined,
  );
/** The ids of the jobs running now, joined (re-renders when one starts or stops). */
export const useRunning = () =>
  useSyncExternalStore(
    subscribe,
    () => `${version}:${[...running.keys()].join(",")}`,
    () => "",
  );
export const isRunning = (id: string) => running.has(id);

const patch = (id: string, p: (t: HubTask) => Partial<HubTask>) => writeHubTasks(readHubTasks().map((t) => (t.id === id ? { ...t, ...p(t) } : t)));
const patchJob = (id: string, p: Partial<NonNullable<HubTask["job"]>>) => patch(id, (t) => ({ job: { brief: t.job?.brief ?? t.text, ...t.job, state: t.job?.state ?? "waiting", ...p } }));

// Stop pressed in one window reaches a job another window is running.
const stops = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("moonc:stop-job");
stops?.addEventListener("message", (e: MessageEvent<string | undefined>) => stopHere(e.data));

/** Stop one job (or every running job). It keeps what it had written. */
export function stopWork(id?: string) {
  stopHere(id);
  stops?.postMessage(id);
}
function stopHere(id?: string) {
  for (const [k, r] of running) if (!id || k === id) r.stop.abort();
}

/** First sentence of a result, for the message in the conversation. */
const gist = (s: string) => {
  const plain = s.replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim();
  const one = plain.match(/^.{20,180}?[.!?](\s|$)/)?.[0] ?? plain.slice(0, 160);
  return one.trim() + (one.length < plain.length && !/[.!?]$/.test(one.trim()) ? "…" : "");
};

async function run(t: HubTask) {
  const m = workerModel();
  if (!m) {
    patchJob(t.id, { state: "failed" });
    patch(t.id, () => ({ failed: "Connect a model first (Models and keys)." }));
    return;
  }
  const stop = new AbortController();
  running.set(t.id, { text: "", stop });
  patchJob(t.id, { state: "working", startedAt: Date.now(), question: undefined });
  patch(t.id, () => ({ failed: undefined }));
  changed();
  const onText = (d: string) => {
    const r = running.get(t.id);
    if (r) r.text += d;
    changed();
  };
  try {
    let out: string;
    try {
      out = await askModel(m, [{ role: "user", text: workPrompt(t) }], `job-${t.id}`, stop.signal, onText, true);
    } catch (e) {
      // A model that can't take tools still does the job from what it knows.
      if (!(e instanceof Error) || !noToolSupport(e.message)) throw e;
      running.set(t.id, { text: "", stop });
      out = await askModel(m, [{ role: "user", text: workPrompt(t) }], `job-${t.id}`, stop.signal, onText, false);
    }
    const { result, question } = splitQuestion(out);
    patch(t.id, () => ({ result: result || undefined, resultAt: Date.now(), by: m.name }));
    if (question) {
      patchJob(t.id, { state: "needs_you", question, log: [...(readHubTasks().find((x) => x.id === t.id)?.job?.log ?? []), { from: "moonc", text: question, at: Date.now() }] });
      postInbox({ from: "moonc", text: question, taskId: t.id, kind: "question", channel: t.job?.channel });
    } else {
      patchJob(t.id, { state: "done" });
      postInbox({ from: "moonc", text: result ? `Done: ${t.text}. ${gist(result)}` : `Done: ${t.text}.`, taskId: t.id, kind: "done", channel: t.job?.channel });
    }
    notify(`Done: ${t.text}`);
  } catch (e) {
    const stopped = stop.signal.aborted;
    const kept = running.get(t.id)?.text.trim();
    if (stopped) {
      patchJob(t.id, { state: "done" });
      patch(t.id, () => ({ result: kept ? `${kept}\n\n(Stopped.)` : "Stopped before it wrote anything.", resultAt: Date.now() }));
    } else {
      patchJob(t.id, { state: "failed" });
      patch(t.id, () => ({ failed: e instanceof Error ? e.message : String(e) }));
      postInbox({ from: "moonc", text: `I couldn't finish ${t.text}: ${e instanceof Error ? e.message : String(e)}`, taskId: t.id, kind: "failed", channel: t.job?.channel });
    }
  } finally {
    running.delete(t.id);
    changed();
    pump();
  }
}

function notify(msg: string) {
  if (typeof document === "undefined" || !document.hidden) return;
  toast.success(msg, { action: { label: "Open Agent", onClick: () => dispatchEvent(new Event(OPEN_HUB_EVENT)) } });
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification("MoonlightC", { body: msg, tag: "agent-job" });
    } catch {}
  }
}

/** Start waiting jobs while there's room. */
export function pump() {
  for (const t of readHubTasks()) {
    if (running.size >= AT_ONCE) return;
    if (!t.done && t.job?.state === "waiting" && !running.has(t.id)) void run(t);
  }
}

/** A new job from the conversation: it starts now, or as soon as one finishes. Returns its id. */
export function startJob(title: string, brief: string, channel?: string) {
  const id = crypto.randomUUID();
  writeHubTasks([...readHubTasks(), { id, text: title.slice(0, 120), createdAt: Date.now(), job: { brief: brief.slice(0, 4000), state: "waiting", ...(channel ? { channel } : {}) } }]);
  pump();
  return id;
}

/** Work on a task (a to-do, a failed job, or a job that got an answer). `reply` is what the person said on its page. */
export function workOn(id: string, reply?: string) {
  if (running.has(id)) return;
  patch(id, (t) => ({
    done: false,
    job: { brief: t.job?.brief ?? t.text, ...t.job, state: "waiting", question: undefined, log: reply ? [...(t.job?.log ?? []), { from: "you" as const, text: reply.slice(0, 4000), at: Date.now() }] : t.job?.log },
  }));
  pump();
}

/** This window is closing: what it was working on goes back in line, and the main window picks it up. */
export function releaseJobs() {
  if (running.size) writeHubTasks(readHubTasks().map((t) => (running.has(t.id) && t.job ? { ...t, job: { ...t.job, state: "waiting" } } : t)));
}

/** After a reload, jobs that were running when the app closed start again. */
export function resumeJobs() {
  const tasks = readHubTasks();
  if (tasks.some((t) => t.job?.state === "working" && !running.has(t.id))) writeHubTasks(tasks.map((t) => (t.job?.state === "working" && !running.has(t.id) ? { ...t, job: { ...t.job, state: "waiting" } } : t)));
  pump();
}
