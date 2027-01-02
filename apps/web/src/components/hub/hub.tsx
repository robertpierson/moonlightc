"use client";

import { AgentLevelPicker } from "@/components/agent/agent-level-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import { isPast, readHubTasks, taskState, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowUp, AudioLines, Plus, Video, X } from "lucide-react";
import { toast } from "sonner";
import { ModelPicker } from "@/components/chat/model-picker";
import { composeText, isSupported, MAX_TOTAL_BYTES, readAttachment, type Attachment } from "@/lib/attachments";
import { AUTO } from "@/lib/auto-model";
import { findModel, getState, updateNow, useStore } from "@/lib/store";
import { desktop } from "@/lib/desktop";
import { askModel, type Turn } from "@/lib/ask";
import { claudePermission, kindOf, startJob, stopWork, useJobText, useRunning, withSteps, workerModel, workOn } from "@/lib/hub-worker";
import { afterNote, compact, KEEP, noteFor, tooLong, type Said } from "@/lib/compact";
import { KEEP_PROMISE, promises, agentPrompt, bubbles, postInbox, readInbox, takeJobs, takeParts, takeRemember, takeRepeats, takeTasks, useInbox, type InboxMessage } from "@/lib/inbox";
import { nameChannel, openInAgent, readNotes, useAgentPlace, writeNote, useChannels } from "@/lib/agent-channels";
import { relevantMemories } from "@/lib/context";
import { addMemory } from "@/lib/store";
import { addRepeat, describeRepeat } from "@/lib/agent-schedule";
import { comingUp, eventLine } from "@/lib/calendar-links";
import { aboutMail, mailLogin, mailPrompt, NOT_FOR_MAIL, readMailAccounts, takeEmail } from "@/lib/mail";
import Markdown from "@/components/chat/markdown";
import { addTask, Channels, dueLabel, planPrompt, TaskList } from "./agent-sidebar";
import { Calendar } from "./calendar";
import { Mail, OrbitEmail } from "./mail";
import { takeSteps } from "@/lib/steps";
import { useKeepGoing } from "@/lib/keep-going";
import { ThinkingSelect } from "@/components/chat/thinking-select";
import { NoteLine } from "@/components/chat/note-line";
import { Says, Team, Typing } from "./bubbles";
import { Call } from "./call";

function greeting(h: number) {
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 18) return "Good afternoon";
  return "Good evening";
}

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

const STATE_WORDS = { needs_you: "Ready for you", working: "Working", waiting: "Starting soon", todo: "To do", done: "Done" } as const;

/** Texts this far apart get the time between them. */
const PAUSE = 30 * 60_000;
const stamp = (at: number) => {
  const d = new Date(at);
  return d.toDateString() === new Date().toDateString() ? clock(at) : `${d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })}, ${clock(at)}`;
};

/** The words to show from a reply, without the lines meant for the app. */
// What an email said never travels along into turns that can go online or do things, not even as notes: an email can
// hold instructions from anyone.
const FROM_MAIL = "(I looked in your email here. What it said isn't part of this conversation.)";
const wordsOf = (reply: string) => takeEmail(takeTasks(takeRemember(takeRepeats(takeJobs(reply).text).text).text).text).text;

// What was sent with a message, so follow-up questions still have it. Kept until the app closes; the names stay for good.
const sent = new Map<string, { text: string; images: string[] }>();

/**
 * Orbit: one conversation that feels like texting a friend who gets things done. Quick things get a quick answer.
 * Real work becomes a job: it's planned, split between helpers, checked and finished in the background while you keep
 * talking, and the result is texted back here. Jobs, reminders and the brief run while Stjarna is open.
 */
export function Hub({
  onChat,
  onAgent,
  onConnect,
  onMemory,
  onOpen,
}: {
  onOpen: () => void;
  onMemory?: () => void;
  onChat: (text?: string, send?: boolean) => void;
  onAgent: (text?: string, send?: boolean, pc?: boolean) => void;
  onGo?: (view: "code" | "automations", text?: string) => void;
  onOpenChat?: (id: string) => void;
  onConnect: () => void;
}) {
  const tasks = useHubTasks();
  const all = useInbox();
  const channels = useChannels();
  const place = useAgentPlace();
  const here = channels.find((c) => c.id === place.channel);
  // A channel that was removed falls back to the main conversation.
  const inChannel = here ? here.id : undefined;
  const thread = useMemo(() => all.filter((m) => (m.channel ?? undefined) === inChannel), [all, inChannel]);
  const hasModel = useStore((s) => s.connections.some((c) => c.models.length > 0));
  // Re-read when connections change. Claude Code and your home PC only answer here once you pick them.
  const picked = useStore((s) => s.hubModel);
  const using = useStore((s) => s.connections) && workerModel();
  const canWork = !!using;
  useRunning();
  const pane = place.pane ?? "talk";
  const openTask = tasks.find((t) => t.id === place.task);
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState("");
  const [attached, setAttached] = useState<Attachment[]>([]);
  const files = useRef<HTMLInputElement>(null);
  const [reply, setReply] = useState<{ text: string; stop: AbortController; mail?: boolean }>();
  const busy = useRef(false);
  const squeezing = useRef(false);
  const [squeezed, setSqueezed] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `squeezed` says the saved note changed
  const noted = useMemo(() => noteFor(thread, readNotes()[inChannel ?? "main"]), [thread, inChannel, squeezed]);
  const answeredBefore = (i: number) => thread.slice(0, i).findLast((x) => x.by)?.by;
  const [call, setCall] = useState<"voice" | "video">();
  const end = useRef<HTMLDivElement>(null);
  // It finishes its answer while you're somewhere else. A call ends when you leave.
  const elsewhere = useKeepGoing({ id: "hub", busy: !!reply, title: "Orbit's answer", onOpen });
  if (elsewhere && call) setCall(undefined);

  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => !t.job && isPast(t.due, now.getTime()));
  const next = open.filter((t) => t.due && !isPast(t.due, now.getTime())).sort((a, b) => a.due!.localeCompare(b.due!))[0];
  const needYou = open.filter((t) => taskState(t) === "needs_you");
  const working = open.filter((t) => ["working", "waiting"].includes(taskState(t)));

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread.length, reply?.text, call, elsewhere]);

  const show = (id: string) => openInAgent({ task: id, pane: "tasks" });

  const attach = async (list: File[]) => {
    const good = list.filter(isSupported);
    if (good.length < list.length) toast.error("Pictures, PDFs and text files work here. The rest were left out.");
    const all = [...attached, ...(await Promise.all(good.map(readAttachment)))];
    if (all.reduce((n, a) => n + a.size, 0) > MAX_TOTAL_BYTES) return void toast.error("That's too much for one message. Keep it under 3 MB.");
    setAttached(all);
  };

  /** One turn with the agent, kept in the conversation. Resolves with what it said (or why it couldn't). */
  const send = async (
    shown: string,
    { full = shown, images, files, onText, stop = new AbortController() }: { full?: string; images?: string[]; files?: Attachment[]; onText?: (delta: string) => void; stop?: AbortController } = {},
  ): Promise<string> => {
    const said = shown.trim();
    if (!said || busy.current) return "";
    setDraft("");
    setAttached([]);
    const pics = images ?? files?.flatMap((a) => (a.kind === "file" ? [a.part.url] : [])) ?? [];
    const names = files?.map((a) => (a.kind === "file" ? (a.part.filename ?? "picture") : a.name));
    const fileText = composeText("", files ?? []).trim();
    const asked = fileText ? `${fileText}\n\n${full}` : full;
    const before = readInbox().findLast((x) => (x.channel ?? undefined) === inChannel);
    if (here?.fresh) nameChannel(here.id, said);
    const mine = postInbox({ from: "you", text: said, files: names?.length ? names : undefined, channel: inChannel });
    if (files?.length) sent.set(mine, { text: asked, images: pics });
    // It just asked you something for a job, so what you text back is the answer.
    const waiting = before?.kind === "question" ? readHubTasks().find((t) => t.id === before.taskId && t.job?.state === "needs_you" && t.job.question) : undefined;
    if (waiting && !onText) {
      workOn(waiting.id, asked);
      postInbox({ from: "moonc", text: "Got it, back on it.", taskId: waiting.id, kind: "started", channel: inChannel });
      return "";
    }
    // Pictures go to the model you picked for pictures, unless you picked one for this conversation.
    const eyes = pics.length > 0 && !(getState().hubModel && !images) && findModel(getState().autoPicks?.vision);
    const kind = kindOf(asked, pics.length > 0);
    let m = eyes ? { ...eyes.model, conn: eyes.conn } : workerModel(kind);
    const routed = !findModel(getState().hubModel);
    const say = (text: string, extra: Partial<InboxMessage> = {}) => (postInbox({ from: "moonc", text, channel: inChannel, ...extra }), text);
    if (!m) {
      const added = addTask(said);
      return say(`I put "${added}" in your tasks. Connect a model and I can answer you here and do the work.`, { added: added ? [added] : undefined });
    }
    // Anything about email gets to look in the mailbox, and nothing else: no web, no jobs (see mailPrompt).
    const boxes = readMailAccounts();
    const box = boxes.length && aboutMail(said, !!before?.mailbox) ? (boxes.find((a) => said.toLowerCase().includes(a.address.toLowerCase())) ?? boxes.find((a) => a.id === before?.mailbox) ?? boxes[0]) : undefined;
    if (box && withSteps(m)) return say(NOT_FOR_MAIL(m.name));
    busy.current = true;
    setReply({ text: "", stop, mail: !!box });
    // Older texts go along as one short note, so a long chat doesn't cost more with every text.
    const talk = readInbox().filter((x) => (x.channel ?? undefined) === inChannel);
    const note = noteFor(talk, readNotes()[inChannel ?? "main"]);
    const history: Turn[] = afterNote(talk, note)
      .slice(-30, -1)
      .map((x) => ({ role: x.from === "you" ? "user" : "assistant", text: x.mailbox && !box ? FROM_MAIL : (sent.get(x.id)?.text ?? x.text), images: sent.get(x.id)?.images }));
    while (history[0]?.role === "assistant") history.shift();
    const mem = getState().memory;
    const memories = mem?.enabled ? relevantMemories(mem.items, full).map((x) => x.text) : [];
    const told = box
      ? mailPrompt(box, new Date(), { memories, note: note?.text })
      : agentPrompt(readHubTasks(), new Date(), onText && { seeing: !!images }, { memories, channel: here?.fresh ? undefined : here?.name, note: note?.text, memoryOn: !!mem?.enabled, events: comingUp(new Date()).slice(0, 15).map(eventLine) });
    const turns: Turn[] = [...history, { role: "user", images: pics, text: `${told}\n\nThey said:\n${asked}` }];
    const login = box && (await mailLogin(box));
    let written = "";
    try {
      let out = "";
      for (const failed: string[] = []; ; ) {
        try {
          out = await askModel(
            m,
            turns,
            inChannel ? `inbox-${inChannel}` : "inbox",
            stop.signal,
            (d) => {
              written += d;
              onText?.(d);
              setReply((r) => (r ? { ...r, text: r.text + d } : r));
            },
            !box,
            claudePermission(),
            login,
          );
          break;
        } catch (e) {
          // On Auto, another of your AIs takes over when one can't answer.
          failed.push(m.conn.id);
          const next = routed && !written && !stop.signal.aborted ? workerModel(kind, failed) : undefined;
          if (!next || (box && withSteps(next))) throw e;
          m = next;
        }
      }
      const { text: spoken, steps } = withSteps(m) ? takeSteps(out) : { text: out, steps: [] };
      if (box) {
        // From what emails say, one thing can follow: an email that waits for you to send it.
        const { text, email } = takeEmail(spoken);
        return say(text || (email ? "Here's a draft." : "I couldn't find an answer in your email."), { by: routed ? m.name : undefined, mailbox: box.id, email });
      }
      const { text: noJobs, jobs } = takeJobs(spoken);
      const { text: noRepeats, repeats } = takeRepeats(noJobs);
      const { text: noFacts, facts } = takeRemember(noRepeats);
      const { text, tasks: asked } = takeTasks(noFacts);
      // "I'm on it" has to be true. If nothing was started and nothing is running, it gets one chance to start it.
      if (!jobs.length && !repeats.length && !asked.length && !facts.length && promises(text) && !readHubTasks().some((t) => ["working", "waiting"].includes(taskState(t)))) {
        const more = await askModel(m, [...turns, { role: "assistant", text: out }, { role: "user", text: KEEP_PROMISE }], `once-${crypto.randomUUID()}`, stop.signal, undefined, false, "plan").catch(() => "");
        jobs.push(...takeJobs(more).jobs);
      }
      const remembered = getState().memory?.enabled ? facts.slice(0, 5) : [];
      remembered.forEach((f) => addMemory(f));
      const added = asked.map((a) => addTask(a)).filter((a): a is string => !!a);
      const scheduled = repeats.slice(0, 3).flatMap((r) => addRepeat(r.title, r.brief, r.when) ?? []);
      if (scheduled.length) added.push(...scheduled.map((r) => `${r.title} (${describeRepeat(r).toLowerCase()})`));
      const started = jobs.slice(0, 3).map((j) => ({ ...j, id: startJob(j.title, j.brief, inChannel, fileText || undefined) }));
      const words = text || (started.length ? `On it: ${started.map((j) => j.title).join(", ")}.` : added.length ? "Done." : "I don't have an answer for that.");
      return say(words || (remembered.length ? "Got it." : ""), { by: routed ? m.name : undefined, steps: steps.length ? steps.slice(-40) : undefined, added: added.length ? added : undefined, remembered: remembered.length ? remembered : undefined, ...(started.length === 1 ? { taskId: started[0].id, kind: "started" as const } : {}) });
    } catch (e) {
      // Cut off on purpose: keep what it had said so far.
      if (stop.signal.aborted) {
        const text = wordsOf(withSteps(m) ? takeSteps(written).text : written);
        return text ? say(text) : "";
      }
      const blind = pics.length ? " If this model can't see pictures, pick one that can below, or leave the picture out." : "";
      return say(`I couldn't answer: ${e instanceof Error ? e.message : String(e)}${blind}`);
    } finally {
      busy.current = false;
      setReply(undefined);
      void squeeze();
    }
  };

  /** Turns the older texts of this chat into a short note: by itself once they add up, or right away when asked. */
  const squeeze = async (now = false) => {
    const msgs: Said[] = readInbox()
      .filter((x) => (x.channel ?? undefined) === inChannel)
      .map((x) => ({ id: x.id, who: x.from === "you" ? "You" : "AI", text: x.mailbox ? FROM_MAIL : (sent.get(x.id)?.text ?? x.text) }));
    const note = noteFor(msgs, readNotes()[inChannel ?? "main"]);
    if (squeezing.current || (!now && !tooLong(msgs, note, 6_000) && afterNote(msgs, note).length < 26)) return;
    const m = workerModel("quick");
    if (!m) return;
    squeezing.current = true;
    const id = now ? toast.loading("Compacting this chat…") : undefined;
    try {
      const next = await compact(m, msgs, note, new AbortController().signal);
      if (next) writeNote(inChannel, next);
      setSqueezed((n) => n + 1);
      if (now) toast.success(next ? "Compacted. It still knows what was said, and each text costs less." : "This chat is already short.", { id });
    } catch (e) {
      if (now) toast.error(`Couldn't compact this chat: ${e instanceof Error ? e.message : String(e)}`, { id });
    } finally {
      squeezing.current = false;
    }
  };

  const replying = takeSteps(reply?.text ?? "");
  const replyWords = wordsOf(replying.text);

  const submit = () => {
    if (/^\/compact$/i.test(draft.trim())) return setDraft(""), void squeeze(true);
    return send(draft.trim() || (attached.length ? "Take a look at this." : ""), { files: attached });
  };

  const startCall = (kind: "voice" | "video") => {
    if (!canWork) return onConnect();
    reply?.stop.abort(); // one answer at a time: the call takes over from a reply still being typed
    setCall(kind);
  };

  const brief = [
    `${greeting(now.getHours())}.`,
    needYou.length ? `${needYou.length} thing${needYou.length === 1 ? " is" : "s are"} ready for you.` : "",
    working.length ? `I'm working on ${working.length}.` : "",
    !needYou.length && !working.length ? (open.length ? `You have ${open.length} thing${open.length === 1 ? "" : "s"} on your list.` : "Your list is clear.") : "",
    overdue.length ? `Overdue: ${overdue.map((t) => t.text).join(", ")}.` : "",
    next ? `Next up: ${next.text}, ${dueLabel(next.due!, now)}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const paneBtn = (id: NonNullable<typeof place.pane>, label: string) => (
    <button
      role="tab"
      aria-selected={pane === id}
      onClick={() => {
        setCall(undefined);
        openInAgent({ pane: id });
      }}
      className="border-b-2 border-transparent px-1 pb-2 text-sm text-muted-foreground hover:text-foreground aria-selected:border-foreground aria-selected:font-medium aria-selected:text-foreground"
    >
      {label}
    </button>
  );
  const taskCount = needYou.length + working.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h1 className="sr-only">Stjarna Orbit</h1>
      {/* Phones: the tasks sit behind their own tab. Wider screens have them in the sidebar. */}
      <div role="tablist" aria-label="In Orbit" className="flex shrink-0 gap-4 border-b px-4 pt-3 md:hidden">
        {paneBtn("talk", "Conversation")}
        {paneBtn("mail", "Email")}
        {paneBtn("calendar", "Calendar")}
        {paneBtn("tasks", taskCount ? `Tasks ${taskCount}` : "Tasks")}
      </div>

      <div className="flex min-h-0 flex-1">
        {pane === "calendar" && <Calendar onBack={() => openInAgent({ pane: "talk" })} />}
        {pane === "mail" && (
          <Mail
            onBack={() => openInAgent({ pane: "talk" })}
            onConnect={onConnect}
            onAsk={(text) => {
              openInAgent({ pane: "talk" });
              void send(text);
            }}
          />
        )}
        <section aria-label="Conversation" className={`relative min-h-0 min-w-0 flex-1 flex-col ${pane === "talk" ? "flex" : "hidden"} ${pane === "calendar" || pane === "mail" ? "" : "md:flex"}`}>
          {call ? (
            <Call camera={call === "video"} onAsk={(said, images, onText, stop) => send(said, { images, onText, stop })} onEnd={() => setCall(undefined)} onConnect={onConnect} />
          ) : (
            <>
              <div className="shrink-0 border-b md:hidden">
                <Channels inline />
              </div>
              {/* What it's busy with, over the conversation. Pressing it opens the job. */}
              {working.length > 0 && (
                <button onClick={() => show(working[0].id)} className="absolute top-14 left-1/2 z-10 flex max-w-[80%] -translate-x-1/2 items-center gap-2.5 rounded-full border bg-popover py-2 pr-4 pl-3 text-sm shadow-sm hover:bg-accent md:top-4">
                  <span className="typing" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="truncate">{working.length > 1 ? `Working on ${working.length} things` : working[0].text}</span>
                </button>
              )}
              {/* Focusable, so the conversation can be scrolled from the keyboard when it's longer than the screen. */}
              <div tabIndex={0} className="min-h-0 flex-1 overflow-y-auto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset">
                <div role="log" aria-label="Messages" className="mx-auto grid min-h-full w-full max-w-3xl content-end gap-1.5 px-4 py-6 sm:px-8 md:pt-20">
                  {!inChannel && (
                  <Says label="Your brief">
                    <p className="text-muted-foreground">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
                    <p>{brief}</p>
                    {open.some((t) => !t.job) && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => (canWork ? void send("Plan my day", { full: planPrompt(readHubTasks(), new Date()) }) : onChat(planPrompt(tasks, new Date()), hasModel))}>
                          Plan my day
                        </Button>
                      </div>
                    )}
                  </Says>
                  )}

                  {inChannel && thread.length === 0 && (
                    <Says label="New chat">
                      <p>Fresh start. I still know your memory, your tasks and my jobs, just not what we said in other chats. What do you need?</p>
                    </Says>
                  )}

                  {thread.length === 0 && !inChannel && canWork && (
                    <Says label="What I can do">
                      <p>Text me what you want done, like you&apos;d text a friend. I plan it, split it between helpers, check their work and don&apos;t stop until it&apos;s finished. You can keep talking to me the whole time.</p>
                      <div className="flex flex-wrap gap-2">
                        {["Plan and write a one page site for my car wash", "Find me a good used car under $15k near me", "Remind me to call mom tomorrow 5pm"].map((s) => (
                          <Button key={s} size="sm" variant="outline" onClick={() => setDraft(s)}>
                            {s}
                          </Button>
                        ))}
                      </div>
                    </Says>
                  )}

                  {thread.map((m, i) => {
                    const prev = thread[i - 1];
                    const next = thread[i + 1];
                    const paused = !prev || m.at - prev.at > PAUSE;
                    const last = !next || next.from !== m.from || next.at - m.at > PAUSE;
                    const time = (
                      <>
                        {prev && prev.id === noted?.upTo && <NoteLine count={noted.count} text={noted.text} />}
                        {paused && <p className="mt-4 mb-1 justify-self-center text-xs text-muted-foreground">{stamp(m.at)}</p>}
                      </>
                    );
                    const space = !paused && prev.from !== m.from ? "mt-2.5" : "";
                    if (m.from === "you")
                      return (
                        <div key={m.id} className={`grid ${space}`}>
                          {time}
                          <div className="grid max-w-[85%] justify-items-end gap-1 justify-self-end sm:max-w-[75%]">
                            {sent
                              .get(m.id)
                              ?.images.filter((u) => u.startsWith("data:image/"))
                              // eslint-disable-next-line @next/next/no-img-element -- a picture from this device
                              .map((u, n) => <img key={n} src={u} alt={m.files?.[n] ?? "Picture you sent"} className="max-h-56 rounded-[1.35rem]" />)}
                            {m.files && <p className="text-xs text-muted-foreground">{m.files.join(", ")}</p>}
                            <p title={clock(m.at)} className={`agent-said rounded-[1.35rem] px-4 py-2.5 text-[15px] leading-relaxed break-words whitespace-pre-wrap ${last ? "rounded-br-md" : ""}`}>
                              {m.text}
                            </p>
                          </div>
                        </div>
                      );
                    const texts = bubbles(m.text);
                    const about = m.taskId ? tasks.find((t) => t.id === m.taskId) : undefined;
                    return (
                      <div key={m.id} className={`grid ${space}`}>
                        {time}
                        <Says
                          title={clock(m.at)}
                          last={last}
                          label={m.kind === "question" ? "Needs your answer" : m.kind === "brief" ? "Morning brief" : m.kind === "reminder" ? "Reminder" : undefined}
                          before={texts.slice(0, -1).map((t, n) => (
                            <Markdown key={n} text={t} streaming={false} untrusted={!!m.mailbox} />
                          ))}
                        >
                          <Markdown text={texts.at(-1)!} streaming={false} untrusted={!!m.mailbox} />
                          {m.steps && (
                            <details className="text-xs text-foreground/75">
                              <summary className="w-fit cursor-pointer hover:text-foreground">{m.steps.length === 1 ? "1 step" : `${m.steps.length} steps`}</summary>
                              <ol className="mt-1.5 grid gap-1">
                                {m.steps.map((s, n) => (
                                  <li key={n} className="break-words">
                                    {s}
                                  </li>
                                ))}
                              </ol>
                            </details>
                          )}
                          {m.by && m.by !== answeredBefore(i) && <p className="text-xs text-foreground/75">{m.by}</p>}
                          {m.kind === "started" && about && <Team task={about} />}
                          {m.email && m.mailbox && <OrbitEmail email={m.email} mailbox={m.mailbox} />}
                          {m.added && <p className="text-sm text-foreground/75">Added to Tasks: {m.added.join(", ")}</p>}
                          {m.remembered && (
                            <p className="text-sm text-foreground/75">
                              Remembered: {m.remembered.join("; ")}
                              {onMemory && (
                                <>
                                  {" "}
                                  <button onClick={onMemory} className="underline underline-offset-4 hover:text-foreground">
                                    See memory
                                  </button>
                                </>
                              )}
                            </p>
                          )}
                          {about && (
                            <div>
                              <Button size="sm" variant="outline" onClick={() => show(about.id)}>
                                {m.kind === "question" ? "Answer" : m.kind === "started" ? "Follow it" : m.kind === "reminder" ? "Open" : "Open the result"}
                              </Button>
                            </div>
                          )}
                        </Says>
                      </div>
                    );
                  })}

                  {reply && (
                    <div className="mt-2.5 grid">
                      <Says label="Replying">{replyWords ? <Markdown text={replyWords} streaming untrusted={reply?.mail} /> : <Typing label={replying.steps.at(-1)?.slice(0, 80)} />}</Says>
                    </div>
                  )}
                  <div ref={end} />
                </div>
              </div>

              <div className="shrink-0">
                <div className="mx-auto grid w-full max-w-3xl gap-2 px-4 pb-3 sm:px-8">
                  {!canWork && (
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      Connect a model so Stjarna can answer here and do jobs for you.
                      <Button size="sm" variant="outline" onClick={onConnect}>
                        Connect a model
                      </Button>
                    </p>
                  )}
                  {attached.length > 0 && (
                    <ul aria-label="Files to send" className="flex flex-wrap gap-2">
                      {attached.map((a, i) => {
                        const name = a.kind === "file" ? (a.part.filename ?? "picture") : a.name;
                        return (
                          <li key={i} className="flex max-w-60 items-center gap-1 rounded-full border bg-card py-1 pr-1 pl-3 text-sm">
                            <span className="truncate">{name}</span>
                            <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${name}`} onClick={() => setAttached(attached.filter((_, n) => n !== i))} className="size-6 rounded-full">
                              <X />
                            </Button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <input
                    ref={files}
                    type="file"
                    multiple
                    aria-label="Files to add"
                    className="hidden"
                    onChange={(e) => {
                      void attach([...(e.target.files ?? [])]);
                      e.target.value = "";
                    }}
                  />
                  <form
                    className="ultra-rim relative flex items-end gap-1 rounded-[1.75rem] border bg-card p-2 focus-within:ring-2 focus-within:ring-ring/40"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submit();
                    }}
                    onPaste={(e) => {
                      if (!e.clipboardData.files.length) return;
                      e.preventDefault();
                      void attach([...e.clipboardData.files]);
                    }}
                  >
                    <Button type="button" variant="ghost" size="icon" aria-label="Add a picture or file" title="Add a picture or file" onClick={() => files.current?.click()} className="size-10 rounded-full">
                      <Plus />
                    </Button>
                    <Textarea
                      aria-label="Message Stjarna"
                      placeholder="Text me what you need"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void submit();
                        }
                      }}
                      rows={1}
                      className="max-h-52 min-h-10 flex-1 resize-none border-0 bg-transparent px-1 py-2 text-base shadow-none focus-visible:ring-0 dark:bg-transparent"
                    />
                    {reply ? (
                      <Button type="button" variant="outline" onClick={() => reply.stop.abort()} className="h-10 rounded-full px-4">
                        Stop
                      </Button>
                    ) : draft.trim() || attached.length ? (
                      <Button type="submit" size="icon" aria-label="Send" title="Send" className="size-10 rounded-full">
                        <ArrowUp />
                      </Button>
                    ) : (
                      <>
                        <Button type="button" variant="ghost" size="icon" aria-label="Video call" title="Video call: talk and show it things" onClick={() => startCall("video")} className="size-10 rounded-full">
                          <Video />
                        </Button>
                        <Button type="button" size="icon" aria-label="Call" title="Call: talk out loud" onClick={() => startCall("voice")} className="size-10 rounded-full">
                          <AudioLines />
                        </Button>
                      </>
                    )}
                  </form>
                  <div className="glass-tools flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {hasModel && <ModelPicker plain auto compact label="Model for Orbit" value={picked && findModel(picked) ? picked : AUTO} onChange={(r) => updateNow((s) => ({ ...s, hubModel: r }))} />}
                    {hasModel && <ThinkingSelect />}
                    {/* The same permission level as everywhere the AI acts; jobs follow it too (Plan first: a plan to approve). */}
                    <AgentLevelPicker className="border-0 bg-transparent px-2 text-xs shadow-none dark:bg-transparent" />
                    {thread.length > KEEP && (
                      <Button type="button" variant="ghost" size="sm" className="px-2 text-xs font-normal" title="Turn older texts into a short note, so each text uses less" onClick={() => void squeeze(true)}>
                        Compact
                      </Button>
                    )}
                    <span className="ml-auto text-right">Works while Stjarna is open</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>

        <aside aria-label={openTask ? "Open task" : "All tasks"} className={`min-h-0 w-full flex-col ${pane === "tasks" ? "flex" : "hidden"} ${openTask ? "md:flex md:w-96 md:shrink-0 md:border-l" : "md:hidden"}`}>
          {openTask ? (
            <TaskPage task={openTask} now={now} onBack={() => openInAgent({ task: undefined })} onChat={onChat} onAgent={onAgent} />
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto p-2 py-4">
              <TaskList onMemory={onMemory} />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/** One task's page: what it is, where it stands, the work so far, and a box to answer or add to it. */
function TaskPage({ task: t, now, onBack, onChat, onAgent }: { task: HubTask; now: Date; onBack: () => void; onChat: (text?: string) => void; onAgent: (text?: string, send?: boolean, pc?: boolean) => void }) {
  const live = useJobText(t.id);
  const s = taskState(t);
  const [answer, setAnswer] = useState("");
  const set = (p: Partial<HubTask>) => write(readHubTasks().map((x) => (x.id === t.id ? { ...x, ...p } : x)));
  const running = s === "working";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b px-4 py-2">
        <Button size="sm" variant="ghost" onClick={onBack}>
          Close
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <article aria-label={`Task: ${t.text}`} className="grid gap-4 px-4 py-5">
          <div className="grid gap-1">
            <h2 className="text-base font-semibold">{t.text}</h2>
            <p className="text-xs text-muted-foreground">
              {STATE_WORDS[s]}
              {t.due ? `, due ${dueLabel(t.due, now)}` : ""}
              {t.by && t.result ? `, by ${t.by}` : ""}
            </p>
          </div>
          {t.job?.brief && t.job.brief !== t.text && <p className="text-sm text-muted-foreground">{t.job.brief}</p>}
          {t.job?.question && s === "needs_you" && (
            <div className="rounded-lg border p-3 text-sm">
              <p className="font-medium">It needs your answer</p>
              <p>{t.job.question}</p>
            </div>
          )}
          {(running || t.job?.parts) && <Team task={t} />}
          {running ? (
            live && takeParts(live).text && <Markdown text={takeParts(live).text} streaming />
          ) : (
            t.result && (
              <div className="grid gap-2 text-sm">
                <Markdown text={t.result} streaming={false} />
              </div>
            )
          )}
          {(t.failed || t.job?.state === "failed") && !running && <p className="text-sm text-destructive">It couldn&apos;t finish: {t.failed ?? "something went wrong."}</p>}
          {t.job?.log && t.job.log.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Back and forth on this task</summary>
              <ul className="mt-2 grid gap-1">
                {t.job.log.map((l, i) => (
                  <li key={i}>
                    <span className="text-muted-foreground">{l.from === "you" ? "You" : "Stjarna"}:</span> {l.text}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </article>
      </div>
      <div className="grid shrink-0 gap-2 border-t px-4 py-3">
        {!running && s !== "done" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!answer.trim()) return;
              workOn(t.id, answer.trim());
              setAnswer("");
            }}
            className="flex gap-2"
          >
            <Input aria-label={t.job?.question ? "Your answer" : "Tell it more"} placeholder={t.job?.question ? "Your answer" : t.job ? "Ask for a change" : "Anything it should know"} value={answer} onChange={(e) => setAnswer(e.target.value)} className="h-9" />
            <Button type="submit" size="sm" disabled={!answer.trim()}>
              Send
            </Button>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          {running ? (
            <Button size="sm" variant="outline" onClick={() => stopWork(t.id)}>
              Stop
            </Button>
          ) : (
            s !== "done" &&
            !t.job?.question && (
              <Button size="sm" variant="outline" onClick={() => workOn(t.id)}>
                {t.result || t.job ? "Do it again" : "Work on it"}
              </Button>
            )
          )}
          <Button size="sm" variant="outline" onClick={() => set({ done: s !== "done" })}>
            {s === "done" ? "Not done" : "Mark done"}
          </Button>
          {t.result && (
            <Button size="sm" variant="ghost" onClick={() => onChat(`About "${t.text}". Here's what you came back with:\n\n${t.result}\n\n`)}>
              Continue in Chat
            </Button>
          )}
          {!running && s !== "done" && desktop() && (
            <Button size="sm" variant="ghost" title="It sees your screen and clicks, types and scrolls. Your PC asks you first, and Ctrl+Alt+Shift+M stops it." onClick={() => onAgent(t.job?.brief ?? t.text, true, true)}>
              Do it on this PC
            </Button>
          )}
          {!running && s !== "done" && (
            <Button size="sm" variant="ghost" onClick={() => onAgent(t.job?.brief ?? t.text)}>
              Do it in Cloud
            </Button>
          )}
          {!running && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                write(readHubTasks().filter((x) => x.id !== t.id));
                onBack();
              }}
            >
              Delete
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
