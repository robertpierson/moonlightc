"use client";

import { agentLevel } from "./agent-level";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { featuredModels, getProvider } from "@moonc/core";
import { classifyTask, type TaskKind } from "./auto-model";
import { suggestPicks } from "./auto-survey";
import { DISTROS } from "./customize";
import { freePool, isFree } from "./free-models";
import { askModel, type ClaudePermission, type Picked } from "./ask";
import { findModel, getState } from "./store";
import { packFor } from "./packs";
import { takeSteps } from "./steps";
import { chatText } from "./summarize";
import { relevantMemories } from "./context";
import { postInbox, takeParts } from "./inbox";
import { noToolSupport } from "./local-chat";
import { OPEN_HUB_EVENT, readHubTasks, writeHubTasks, type HubTask, type JobPart } from "./hub-tasks";

// Claude Code (it can change files and run commands) and your home PC only answer here when you pick them yourself.
const SKIP = ["claude-code", "home-pc"];
/** These write what they did (commands, files) between their words. */
export const withSteps = (m: Picked) => SKIP.includes(m.conn.providerId);

/** Which kind of work this is. Short asks still count as everyday work: they can be big jobs in a few words. */
export const kindOf = (text: string, pictures = false): TaskKind => {
  const kind = classifyTask(text, pictures);
  return kind === "quick" ? "everyday" : kind;
};

/**
 * Orbit's router. The model you picked for Orbit, or on Auto the best of your models for this kind of work: your own
 * choice from Settings (Auto model) first, then a good match by name. `not` leaves out connections that just failed.
 * Someone on Free stays on free models, and a setup that keeps everything on this PC only gets models on this PC.
 */
export function workerModel(kind: TaskKind = "everyday", not: string[] = []): Picked | undefined {
  const s = getState();
  const mine = findModel(s.hubModel);
  if (mine) return not.includes(mine.conn.id) ? undefined : { ...mine.model, conn: mine.conn };
  const onlyLocal = [...DISTROS, ...(s.customDistros ?? [])].find((d) => d.id === s.distroId)?.onlyLocal;
  const usable = s.connections.filter((c) => !not.includes(c.id) && !SKIP.includes(c.providerId) && !getProvider(c.providerId).media && (!onlyLocal || getProvider(c.providerId).local));
  const free = isFree(s.lastModel) ? freePool(usable, s.freePicks) : undefined;
  const models = usable.flatMap((c) => {
    const local = getProvider(c.providerId).local;
    const main = local ? [] : featuredModels(c.providerId, c.models);
    return (main.length ? main : c.models).filter((m) => !free || free.some((r) => r.connectionId === c.id && r.modelId === m.id)).map((m) => ({ id: m.id, name: m.name, connectionId: c.id, local }));
  });
  const own = s.autoPicks?.[kind] ?? s.autoPicks?.everyday;
  const ref = own && models.some((m) => m.connectionId === own.connectionId) && !free ? own : (free && kind === "everyday" ? free[0] : undefined) ?? suggestPicks(models, "balanced", true)[kind] ?? (models[0] && { connectionId: models[0].connectionId, modelId: models[0].id });
  const hit = findModel(ref);
  return hit && { ...hit.model, conn: hit.conn };
}

// The whole reply has to be a yes. "Ok but don't touch my files" is not one.
const yes = /^\s*(?:(?:yes|yep|yeah|yup|okay|ok|sure|go ahead|go|do it|approved?|sounds good|looks good|perfect|please)[\s,.!]*)+$/i;
/** Claude Code can't stop to ask here, so it only changes things on Auto or Bypass, or once you gave its plan a plain yes. */
export function claudePermission(t?: HubTask): ClaudePermission {
  const level = agentLevel();
  if (level === "auto" || level === "bypass") return "auto";
  return level === "plan" && t?.job?.approved ? "auto" : "plan";
}
/** A yes counts only for the plan question the job is waiting on right now. */
export const approves = (j: HubTask["job"], reply?: string) => j?.state === "needs_you" && /go ahead with this plan\?\W*$/i.test(j.question ?? "") && yes.test(reply ?? "");

/** How many jobs run at once. More wait their turn. */
const AT_ONCE = 2;
/** How many helpers one job has at once. A model on this PC does one thing at a time. */
const HELPERS = 3;
/** ponytail: a job hands out work at most this many times, so a model that never settles can't spend forever. */
const ROUNDS = 5;
/** Waits before trying again when a model is busy or the connection drops. */
const WAITS = [3_000, 15_000, 60_000];

const LIMITS = "You can't send, buy, sign or delete anything, so prepare those and say what's left for them.";

/** What the AI is asked for a job: do it now, or split it between helpers, then check their work and finish it. */
export function workPrompt(t: HubTask) {
  const job = t.job;
  const log = (job?.log ?? []).map((l) => `${l.from === "you" ? "They said" : "You asked"}: ${l.text}`).join("\n");
  const back = (job?.parts ?? []).filter((p) => p.result);
  // Their last word was a yes, but not to a plan of this run: plan again and ask.
  const lapsed = !job?.approved && yes.test(job?.log?.at(-1)?.text ?? "");
  const last = (job?.rounds ?? 0) >= ROUNDS;
  const split = `Reply with only 2 to 4 lines, each starting with PART: then a short title, then " :: ", then everything that helper needs to know. Helpers work at the same time and can't see this, the person or each other.`;
  return [
    `You lead a job for this person while they do other things. The job: "${t.text}".`,
    job?.brief ? `What they asked: ${job.brief}` : "",
    job?.files ? `Files they sent:\n${job.files}` : "",
    t.due ? `It's due ${t.due.replace("T", " ")}.` : "",
    log && t.result ? `What you gave them last time:\n${t.result.slice(0, 20_000)}` : "",
    log ? `Since then:\n${log}` : "",
    memories(t),
    // Plan first: the job comes back as a plan to approve; their answer either approves it or changes it.
    agentLevel() === "plan" && !back.length
      ? log && !lapsed
        ? `The person's permission level is Plan first. If their latest answer approves your plan, do the work now and give the finished result. If the plan has parts that can be done at the same time, split it between helpers. ${split} If their answer asks for changes, give the changed plan and end with one line that starts with QUESTION: Should I go ahead with this plan?`
        : `The person's permission level is Plan first, so don't do the job yet. Give a short numbered plan of how you'd do it, and end with one line that starts with QUESTION: Should I go ahead with this plan?`
      : back.length
        ? `You split this between helpers. Here is what came back:\n\n${back.map((p) => `### ${p.title}${p.state === "failed" ? " (this helper couldn't finish)" : ""}\n${p.result!.slice(0, 20_000)}`).join("\n\n")}\n\nCheck it against what they asked. ${last ? "Write the finished result now from what you have, and say plainly what's missing." : `If something is missing, wrong or thin, hand out more work. ${split} Otherwise write the finished result`}, complete and ready to use, as one piece. Leave the helpers out of it. ${LIMITS} Only if you truly can't go on without their answer, end with one line that starts with QUESTION: and the question.`
        : `If it's small, do it now and give the finished result, ready to use: the answer, the draft, the code, the plan or the comparison, with the facts it rests on. If it has separate parts that can be done at the same time, split it between helpers. ${split} You get their work back, check it and finish the job. Read web pages and search when you have the tools. Keep the result as short as the job allows. ${LIMITS} Only if you truly can't go on without their answer, end with one line that starts with QUESTION: and the question.`,
    linked(t),
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** What one helper is asked: its own piece, finished. */
export function partPrompt(t: HubTask, p: JobPart) {
  return [
    `You're one of several helpers on a job: "${t.text}". Do only your piece of it: "${p.title}".`,
    p.brief,
    t.job?.files ? `Files that came with the job:\n${t.job.files}` : "",
    `Do it now and give the finished piece, with the facts and links it rests on. Read web pages and search when you have the tools. Don't ask questions: if something is unclear, go with the most likely meaning and say which. ${LIMITS}`,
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

/** Worth another try: the model is busy, over its per-minute limit, or the connection dropped. */
export const passing = (msg: string) => /\b(429|5\d\d)\b|rate.?limit|too many|overload|capacity|busy|timed? ?out|network|failed to fetch|connection|temporar|try again/i.test(msg);

const rest = (ms: number, stop: AbortSignal) =>
  new Promise<void>((done) => {
    const t = setTimeout(done, ms);
    stop.addEventListener("abort", () => (clearTimeout(t), done()), { once: true });
  });

/**
 * One answer for a job, from the best model for this kind of work. If it can't answer, the next company's model takes
 * over. With nobody left, a busy one is asked again after a wait. One that can't take tools answers from what it knows.
 */
async function askFor(kind: TaskKind, t: HubTask, text: string, chatId: string, stop: AbortSignal, onText?: (d: string) => void, restart?: () => void) {
  let m = workerModel(kind);
  if (!m) throw new Error("Connect a model first (Models and keys).");
  // How to do this kind of work well for fewer tokens.
  const pack = packFor(`${t.text} ${t.job?.brief ?? ""}`);
  if (pack) text = `${text}\n\nHow to work: ${pack.instructions}`;
  let web = true;
  let failed: string[] = [];
  let busy = false;
  let first: unknown;
  for (let tries = 0; ; ) {
    try {
      const said = await askModel(m, [{ role: "user", text }], chatId, stop, onText, web, claudePermission(t));
      return { text: withSteps(m) ? takeSteps(said).text : said, by: m.name };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (stop.aborted) throw e;
      if (web && noToolSupport(msg)) web = false;
      else {
        first ??= e;
        busy ||= passing(msg);
        failed.push(m.conn.id);
        web = true;
        const next = workerModel(kind, failed);
        if (next) m = next;
        else if (tries < WAITS.length && busy) {
          await rest(WAITS[tries++], stop);
          failed = [];
          busy = false;
          first = undefined;
          m = workerModel(kind) ?? m;
        } else throw first;
      }
      if (stop.aborted) throw e;
      restart?.();
    }
  }
}

const job = (id: string) => readHubTasks().find((t) => t.id === id);
const open = (p: JobPart) => p.state === "waiting" || p.state === "working";
const patchPart = (id: string, n: number, p: Partial<JobPart>) => patchJob(id, { parts: job(id)?.job?.parts?.map((x, i) => (i === n ? { ...x, ...p } : x)) });

/** The helpers do every piece that isn't done yet, a few at a time. */
async function runParts(id: string, stop: AbortSignal) {
  const todo = (job(id)?.job?.parts ?? []).flatMap((p, n) => (open(p) ? [{ p, n }] : []));
  const helper = async () => {
    for (let next = todo.shift(); next && !stop.aborted; next = todo.shift()) {
      const { p, n } = next;
      const t = job(id);
      if (!t) return;
      patchPart(id, n, { state: "working" });
      try {
        const kind = classifyTask(`${p.title}. ${p.brief}`);
        patchPart(id, n, { by: workerModel(kind)?.name });
        const { text: result, by } = await askFor(kind, t, partPrompt(t, p), `job-${id}-${n}`, stop);
        patchPart(id, n, { state: "done", by, result: result.trim().slice(0, 40_000) || "(nothing)" });
      } catch (e) {
        if (stop.aborted) return patchPart(id, n, { state: "waiting" });
        patchPart(id, n, { state: "failed", result: e instanceof Error ? e.message : String(e) });
      }
    }
  };
  await Promise.all(Array.from({ length: getProvider(workerModel()?.conn.providerId ?? "").local ? 1 : HELPERS }, helper));
}

/** Keeps going until the lead has a finished result (or needs an answer): split, do the pieces, check, repeat. */
async function lead(id: string, stop: AbortSignal, onText: (d: string) => void, restart: () => void): Promise<{ text: string; by: string }> {
  for (;;) {
    await runParts(id, stop);
    const t = job(id);
    if (stop.aborted || !t) throw new Error("Stopped.");
    restart();
    const { text: out, by } = await askFor(kindOf(`${t.text}. ${t.job?.brief ?? ""}`), t, workPrompt(t), `job-${id}`, stop, onText, restart);
    const { text, parts } = takeParts(out);
    // Plan first hands out nothing before the yes: the split it wants is the plan to approve.
    if (parts.length && agentLevel() === "plan" && !t.job?.approved)
      return { by, text: `${text}\n\n${parts.map((p, i) => `${i + 1}. **${p.title}**: ${p.brief}`).join("\n")}\n\nQUESTION: Should I go ahead with this plan?`.trim() };
    const rounds = t.job?.rounds ?? 0;
    if (!parts.length || rounds >= ROUNDS) return { text: text || out, by };
    patchJob(id, { rounds: rounds + 1, parts: [...(t.job?.parts ?? []), ...parts.slice(0, 4).map((p) => ({ ...p, brief: p.brief.slice(0, 4000), state: "waiting" as const }))] });
  }
}

async function run(t: HubTask) {
  if (!workerModel()) {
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
  const restart = () => {
    const r = running.get(t.id);
    if (r) r.text = "";
    changed();
  };
  try {
    const { text, by } = await lead(t.id, stop.signal, onText, restart);
    const { result, question } = splitQuestion(text);
    patch(t.id, () => ({ result: result || undefined, resultAt: Date.now(), by }));
    if (question) {
      patchJob(t.id, { state: "needs_you", question, log: [...(job(t.id)?.job?.log ?? []), { from: "moonc", text: question, at: Date.now() }] });
      postInbox({ from: "moonc", text: question, taskId: t.id, kind: "question", channel: t.job?.channel });
    } else {
      // The result has what the helpers found, so their own copies go.
      patchJob(t.id, { state: "done", approved: undefined, parts: job(t.id)?.job?.parts?.map((p) => ({ ...p, result: undefined })) });
      postInbox({ from: "moonc", text: !result ? `Done: ${t.text}.` : result.length <= 500 ? `Done: ${t.text}.\n\n${result}` : `Done: ${t.text}. ${gist(result)}`, taskId: t.id, kind: "done", channel: t.job?.channel });
    }
    notify(question ? `Needs your answer: ${t.text}` : `Done: ${t.text}`);
  } catch (e) {
    const stopped = stop.signal.aborted;
    const kept = takeParts(running.get(t.id)?.text ?? "").text;
    if (stopped) {
      patchJob(t.id, { state: "done", approved: undefined });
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
  toast.success(msg, { action: { label: "Open Orbit", onClick: () => dispatchEvent(new Event(OPEN_HUB_EVENT)) } });
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification("Stjarna", { body: msg, tag: "agent-job" });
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
export function startJob(title: string, brief: string, channel?: string, files?: string) {
  const id = crypto.randomUUID();
  writeHubTasks([...readHubTasks(), { id, text: title.slice(0, 120), createdAt: Date.now(), job: { brief: brief.slice(0, 4000), state: "waiting", ...(channel ? { channel } : {}), ...(files ? { files: files.slice(0, 60_000) } : {}) } }]);
  pump();
  return id;
}

/** Work on a task (a to-do, a failed job, or a job that got an answer). `reply` is what the person said on its page. */
export function workOn(id: string, reply?: string) {
  if (running.has(id)) return;
  patch(id, (t) => {
    const approved = reply ? approves(t.job, reply) : t.job?.state === "failed" && t.job.approved;
    return {
      done: false,
      // An approved plan starts clean: pieces handed out before the yes were never part of it.
      // Finished pieces of a job that broke off stay; failed ones get another go. A finished job starts fresh.
      job: { brief: t.job?.brief ?? t.text, ...t.job, state: "waiting", question: undefined, approved, rounds: 0, parts: t.job?.state === "done" || (reply && approved) ? undefined : t.job?.parts?.map((p) => (p.state === "done" ? p : { ...p, state: "waiting" as const })), log: reply ? [...(t.job?.log ?? []), { from: "you" as const, text: reply.slice(0, 4000), at: Date.now() }] : t.job?.log },
    };
  });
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
