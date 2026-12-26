"use client";

import { AgentLevelPicker } from "@/components/agent/agent-level-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import { isPast, readHubTasks, taskState, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MoonLoader } from "@/components/chat/moon-loader";
import { parseDue } from "@/lib/parse-due";
import { findModel, getState, useStore } from "@/lib/store";
import { desktop } from "@/lib/desktop";
import { askModel, type Turn } from "@/lib/ask";
import { startJob, stopWork, useJobText, useRunning, workerModel, workOn } from "@/lib/hub-worker";
import { agentPrompt, postInbox, readInbox, takeJobs, takeRemember, takeRepeats, takeTasks, useInbox, type InboxMessage } from "@/lib/inbox";
import { addChannel, removeChannel, useChannels } from "@/lib/agent-channels";
import { relevantMemories } from "@/lib/context";
import { addMemory } from "@/lib/store";
import { addRepeat, describeRepeat, removeRepeat, useBrief, useRepeats, writeBrief } from "@/lib/agent-schedule";
import Markdown from "@/components/chat/markdown";
import { Call } from "./call";

function greeting(h: number) {
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 18) return "Good afternoon";
  return "Good evening";
}

function dueLabel(due: string, now: Date) {
  const d = new Date(due);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - day.getTime()) / 86_400_000);
  if (diff === 0) return `today ${time}`;
  if (diff === 1) return `tomorrow ${time}`;
  if (diff === -1) return `yesterday ${time}`;
  return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} ${time}`;
}

/** The text sent to the AI when you ask it to plan your day from your list. */
export function planPrompt(tasks: HubTask[], now: Date) {
  const open = tasks.filter((t) => !t.done);
  const lines = open.map((t) => `- ${t.text}${t.due ? ` (due ${dueLabel(t.due, now)})` : ""}`).join("\n");
  return `Plan my day. It's ${now.toLocaleString([], { weekday: "long", hour: "numeric", minute: "2-digit" })}. Here's my list:\n${lines}\n\nPut these in a sensible order with rough times, flag anything that looks overdue or too big for today, and suggest the first step for the hardest one.`;
}

const addTask = (raw: string) => {
  const { text, due } = parseDue(raw);
  if (!text) return;
  write([...readHubTasks(), { id: crypto.randomUUID(), text, due, reminded: isPast(due) || undefined, createdAt: Date.now() }]);
  return text;
};

const CHANNEL_KEY = "moonc:agent-channel";
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

const STATE_WORDS = { needs_you: "Ready for you", working: "Working", waiting: "Starting soon", todo: "To do", done: "Done" } as const;

/** A message from MoonlightC: plain text on the left, like a text from a person. */
function FromMoonC({ at, children, label }: { at?: number; children: React.ReactNode; label?: string }) {
  return (
    <article aria-label={label ?? "From MoonlightC"} className="grid max-w-[90%] gap-1.5">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">MoonlightC</span>
        {at ? ` ${clock(at)}` : ""}
      </p>
      <div className="grid gap-3 text-[15px] leading-relaxed">{children}</div>
    </article>
  );
}

/**
 * Agent: one ongoing conversation with MoonlightC, and the jobs it's doing beside it. Ask for something that takes work
 * and it starts a job in the background and keeps talking; when the job finishes, it says so here and the result waits
 * in Tasks. Jobs, reminders and the brief run while MoonlightC is open.
 */
export function Hub({
  onChat,
  onAgent,
  onConnect,
  onMemory,
}: {
  onMemory?: () => void;
  onChat: (text?: string, send?: boolean) => void;
  onAgent: (text?: string, send?: boolean, pc?: boolean) => void;
  onGo?: (view: "compare" | "code" | "automations", text?: string) => void;
  onOpenChat?: (id: string) => void;
  onConnect: () => void;
}) {
  const tasks = useHubTasks();
  const all = useInbox();
  const channels = useChannels();
  const [channel, setChannelState] = useState<string | undefined>(() => (typeof localStorage === "undefined" ? undefined : localStorage.getItem(CHANNEL_KEY) || undefined));
  const here = channels.find((c) => c.id === channel);
  const setChannel = (id?: string) => {
    setChannelState(id);
    if (id) localStorage.setItem(CHANNEL_KEY, id);
    else localStorage.removeItem(CHANNEL_KEY);
  };
  // A channel that was removed falls back to the main conversation.
  const inChannel = here ? here.id : undefined;
  const thread = useMemo(() => all.filter((m) => (m.channel ?? undefined) === inChannel), [all, inChannel]);
  const unread = useMemo(() => new Set(all.slice(-30).filter((m) => m.from === "moonc" && m.channel && m.channel !== inChannel && (m.kind === "done" || m.kind === "question")).map((m) => m.channel)), [all, inChannel]);
  const hasModel = useStore((s) => s.connections.some((c) => c.models.length > 0));
  // Re-read when connections change: the agent needs a chat model (never Claude Code or your home PC).
  const canWork = useStore((s) => s.connections) && !!workerModel();
  useRunning();
  const [pane, setPane] = useState<"talk" | "tasks">("talk");
  const [openTask, setOpenTask] = useState<string>();
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState<{ text: string; stop: AbortController }>();
  const busy = useRef(false);
  const [call, setCall] = useState<"voice" | "video">();
  const end = useRef<HTMLDivElement>(null);

  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => !t.job && isPast(t.due, now.getTime()));
  const next = open.filter((t) => t.due && !isPast(t.due, now.getTime())).sort((a, b) => a.due!.localeCompare(b.due!))[0];
  const needYou = open.filter((t) => taskState(t) === "needs_you");
  const working = open.filter((t) => ["working", "waiting"].includes(taskState(t)));

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [thread.length, reply?.text, call]);

  const show = (id: string) => {
    setOpenTask(id);
    setPane("tasks");
  };

  /** One turn with the agent, kept in the conversation. Resolves with what it said (or why it couldn't). */
  const send = async (
    shown: string,
    { full = shown, images, onText, stop = new AbortController() }: { full?: string; images?: string[]; onText?: (delta: string) => void; stop?: AbortController } = {},
  ): Promise<string> => {
    const said = shown.trim();
    if (!said || busy.current) return "";
    setDraft("");
    postInbox({ from: "you", text: said, channel: inChannel });
    // On a video call, the model you picked for pictures answers if you picked one.
    const eyes = images && findModel(getState().autoPicks?.vision);
    const m = eyes ? { ...eyes.model, conn: eyes.conn } : workerModel();
    const say = (text: string, extra: Partial<InboxMessage> = {}) => (postInbox({ from: "moonc", text, channel: inChannel, ...extra }), text);
    if (!m) {
      const added = addTask(said);
      return say(`I put "${added}" in your tasks. Connect a model and I can answer you here and do the work.`, { added: added ? [added] : undefined });
    }
    busy.current = true;
    setReply({ text: "", stop });
    const history: Turn[] = readInbox()
      .filter((x) => (x.channel ?? undefined) === inChannel)
      .slice(-14, -1)
      .map((x) => ({ role: x.from === "you" ? "user" : "assistant", text: x.text }));
    while (history[0]?.role === "assistant") history.shift();
    const mem = getState().memory;
    const memories = mem?.enabled ? relevantMemories(mem.items, full).map((x) => x.text) : [];
    const turns: Turn[] = [...history, { role: "user", images, text: `${agentPrompt(readHubTasks(), new Date(), onText && { seeing: !!images }, { memories, channel: here?.name, memoryOn: !!mem?.enabled })}\n\nThey said:\n${full}` }];
    let written = "";
    try {
      const out = await askModel(
        m,
        turns,
        "inbox",
        stop.signal,
        (d) => {
          written += d;
          onText?.(d);
          setReply((r) => (r ? { ...r, text: r.text + d } : r));
        },
        true,
      );
      const { text: noJobs, jobs } = takeJobs(out);
      const { text: noRepeats, repeats } = takeRepeats(noJobs);
      const { text: noFacts, facts } = takeRemember(noRepeats);
      const { text, tasks: asked } = takeTasks(noFacts);
      const remembered = getState().memory?.enabled ? facts.slice(0, 5) : [];
      remembered.forEach((f) => addMemory(f));
      const added = asked.map((a) => addTask(a)).filter((a): a is string => !!a);
      const scheduled = onText ? [] : repeats.slice(0, 3).flatMap((r) => addRepeat(r.title, r.brief, r.when) ?? []);
      if (scheduled.length) added.push(...scheduled.map((r) => `${r.title} (${describeRepeat(r).toLowerCase()})`));
      const started = onText ? [] : jobs.slice(0, 3).map((j) => ({ ...j, id: startJob(j.title, j.brief, inChannel) }));
      const words = text || (started.length ? `On it: ${started.map((j) => j.title).join(", ")}.` : added.length ? "Done." : "I don't have an answer for that.");
      return say(words || (remembered.length ? "Got it." : ""), { added: added.length ? added : undefined, remembered: remembered.length ? remembered : undefined, ...(started.length === 1 ? { taskId: started[0].id, kind: "started" as const } : {}) });
    } catch (e) {
      // Cut off on purpose: keep what it had said so far.
      if (stop.signal.aborted) {
        const { text } = takeTasks(takeRemember(takeRepeats(takeJobs(written).text).text).text);
        return text ? say(text) : "";
      }
      const blind = images ? " If this model can't see pictures, pick one that can under Settings, Auto model, Pictures, or turn the camera off." : "";
      return say(`I couldn't answer: ${e instanceof Error ? e.message : String(e)}${blind}`);
    } finally {
      busy.current = false;
      setReply(undefined);
    }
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

  const paneBtn = (id: "talk" | "tasks", label: string) => (
    <button
      role="tab"
      aria-selected={pane === id}
      onClick={() => {
        setCall(undefined);
        setPane(id);
      }}
      className="border-b-2 border-transparent px-1 pb-2 text-sm text-muted-foreground hover:text-foreground aria-selected:border-foreground aria-selected:font-medium aria-selected:text-foreground"
    >
      {label}
    </button>
  );
  const taskCount = needYou.length + working.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b">
        <div className="flex w-full items-end gap-5 px-4 pt-4 sm:px-8">
          <h1 className="sr-only md:not-sr-only md:pb-2 md:text-base md:font-semibold">Agent</h1>
          <div role="tablist" aria-label="In Agent" className="flex gap-4 lg:hidden">
            {paneBtn("talk", "Conversation")}
            {paneBtn("tasks", taskCount ? `Tasks ${taskCount}` : "Tasks")}
          </div>
          {!call && (
            <div className="ml-auto flex flex-wrap justify-end gap-2 pb-2">
              {/* The same permission level as everywhere the AI acts; jobs follow it too (Plan first: a plan to approve). */}
              <AgentLevelPicker />
              <Button size="sm" variant="outline" onClick={() => startCall("voice")}>
                Call
              </Button>
              <Button size="sm" variant="outline" onClick={() => startCall("video")}>
                Video call
              </Button>
            </div>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Conversation" className={`min-h-0 min-w-0 flex-1 flex-col ${pane === "talk" ? "flex" : "hidden"} lg:flex`}>
          {call ? (
            <Call camera={call === "video"} onAsk={(said, images, onText, stop) => send(said, { images, onText, stop })} onEnd={() => setCall(undefined)} onConnect={onConnect} />
          ) : (
            <>
              <Channels channels={channels} current={inChannel} unread={unread} onPick={setChannel} onMemory={onMemory} />
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div role="log" aria-label="Messages" className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-8 sm:px-8">
                  {!inChannel && (
                  <FromMoonC label="Your brief">
                    <p className="text-muted-foreground">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
                    <p>{brief}</p>
                    {open.some((t) => !t.job) && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => (canWork ? void send("Plan my day", { full: planPrompt(readHubTasks(), new Date()) }) : onChat(planPrompt(tasks, new Date()), hasModel))}>
                          Plan my day
                        </Button>
                      </div>
                    )}
                  </FromMoonC>
                  )}

                  {inChannel && thread.length === 0 && (
                    <FromMoonC label="New channel">
                      <p>This is the {here?.name} channel. What you say here stays here, and jobs you start here report back here.</p>
                      <div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            if (confirm(`Remove the ${here?.name} channel and its messages? Its tasks stay in Tasks.`)) {
                              removeChannel(inChannel);
                              setChannel(undefined);
                            }
                          }}
                        >
                          Remove this channel
                        </Button>
                      </div>
                    </FromMoonC>
                  )}

                  {thread.length === 0 && !inChannel && canWork && (
                    <FromMoonC label="What I can do">
                      <p>Text me like you would a person. Give me a job and I do it in the background while we keep talking. I tell you here when it&apos;s done, and the result waits in Tasks.</p>
                      <div className="flex flex-wrap gap-2">
                        {["Find me a good used car under $15k near me", "Draft a polite email asking for an extension", "Remind me to call mom tomorrow 5pm"].map((s) => (
                          <Button key={s} size="sm" variant="outline" onClick={() => setDraft(s)}>
                            {s}
                          </Button>
                        ))}
                      </div>
                    </FromMoonC>
                  )}

                  {thread.map((m) =>
                    m.from === "you" ? (
                      <p key={m.id} className="max-w-[85%] justify-self-end whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2.5 text-[15px]">
                        {m.text}
                      </p>
                    ) : (
                      <FromMoonC key={m.id} at={m.at} label={m.kind === "question" ? "Needs your answer" : m.kind === "brief" ? "Morning brief" : m.kind === "reminder" ? "Reminder" : undefined}>
                        <Markdown text={m.text} streaming={false} />
                        {m.added && <p className="text-sm text-muted-foreground">Added to Tasks: {m.added.join(", ")}</p>}
                        {m.remembered && (
                          <p className="text-sm text-muted-foreground">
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
                        {m.taskId && tasks.some((t) => t.id === m.taskId) && (
                          <div>
                            <Button size="sm" variant="outline" onClick={() => show(m.taskId!)}>
                              {m.kind === "question" ? "Answer" : m.kind === "started" ? "Follow it" : m.kind === "reminder" ? "Open" : "Open the result"}
                            </Button>
                          </div>
                        )}
                      </FromMoonC>
                    ),
                  )}

                  {reply && <FromMoonC label="Replying">{reply.text ? <Markdown text={takeTasks(takeRemember(takeRepeats(takeJobs(reply.text).text).text).text).text} streaming /> : <MoonLoader />}</FromMoonC>}
                  <div ref={end} />
                </div>
              </div>

              <div className="shrink-0">
                <div className="mx-auto grid w-full max-w-2xl gap-2 px-4 pb-4 sm:px-8">
                  {!canWork && (
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      Connect a model so MoonlightC can answer here and do jobs for you.
                      <Button size="sm" variant="outline" onClick={onConnect}>
                        Connect a model
                      </Button>
                    </p>
                  )}
                  <form
                    className="relative rounded-2xl border bg-card focus-within:ring-2 focus-within:ring-ring/40"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void send(draft);
                    }}
                  >
                    <Textarea
                      aria-label="Message MoonlightC"
                      placeholder="Message MoonlightC"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void send(draft);
                        }
                      }}
                      rows={2}
                      className="min-h-16 resize-none border-0 bg-transparent px-4 pt-3 pr-20 text-base shadow-none focus-visible:ring-0"
                    />
                    {reply ? (
                      <Button type="button" size="sm" variant="outline" onClick={() => reply.stop.abort()} className="absolute right-3 bottom-3">
                        Stop
                      </Button>
                    ) : (
                      <Button type="submit" size="sm" disabled={!draft.trim()} className="absolute right-3 bottom-3">
                        Send
                      </Button>
                    )}
                  </form>
                  <p className="text-xs text-muted-foreground">Jobs and reminders run while MoonlightC is open.</p>
                </div>
              </div>
            </>
          )}
        </section>

        <aside aria-label="Tasks" className={`min-h-0 w-full flex-col border-l lg:flex lg:w-96 lg:shrink-0 ${pane === "tasks" ? "flex" : "hidden"}`}>
          {openTask && tasks.some((t) => t.id === openTask) ? (
            <TaskPage task={tasks.find((t) => t.id === openTask)!} now={now} onBack={() => setOpenTask(undefined)} onChat={onChat} onAgent={onAgent} />
          ) : (
            <TaskList tasks={tasks} now={now} onOpen={show} />
          )}
        </aside>
      </div>
    </div>
  );
}

/** Tasks beside the conversation: what needs you, what it's working on, your to-dos, and what's done. */
function TaskList({ tasks, now, onOpen }: { tasks: HubTask[]; now: Date; onOpen: (id: string) => void }) {
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);
  const groups = useMemo(() => {
    const by = (s: ReturnType<typeof taskState>) => tasks.filter((t) => taskState(t) === s).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9") || b.createdAt - a.createdAt);
    return { needs_you: by("needs_you"), working: [...by("working"), ...by("waiting")], todo: by("todo"), done: by("done") };
  }, [tasks]);
  const row = (t: HubTask) => {
    const s = taskState(t);
    return (
      <li key={t.id}>
        <button onClick={() => onOpen(t.id)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent focus-visible:bg-accent">
          <span className={`min-w-0 flex-1 truncate text-sm ${s === "done" ? "text-muted-foreground line-through" : ""}`}>{t.text}</span>
          {s === "working" ? (
            <span className="text-xs text-muted-foreground">Working</span>
          ) : t.due ? (
            <span className={`shrink-0 text-xs ${s !== "done" && isPast(t.due, now.getTime()) ? "text-destructive" : "text-muted-foreground"}`}>{dueLabel(t.due, now)}</span>
          ) : null}
        </button>
      </li>
    );
  };
  const section = (title: string, list: HubTask[]) =>
    list.length > 0 && (
      <div className="grid gap-1">
        <h2 className="px-4 text-xs font-medium text-muted-foreground">
          {title} <span className="tabular-nums">{list.length}</span>
        </h2>
        <ul aria-label={title} className="grid">
          {list.map(row)}
        </ul>
      </div>
    );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="grid content-start gap-5 py-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (addTask(text)) setText("");
          }}
          className="px-4"
        >
          <Input aria-label="New task" placeholder='Add a to-do. "call mom tomorrow 5pm"' value={text} onChange={(e) => setText(e.target.value)} className="h-10" />
        </form>
        {section("Ready for you", groups.needs_you)}
        {section("Working on", groups.working)}
        {section("To do", groups.todo)}
        {groups.done.length > 0 && (
          <div className="grid gap-1">
            <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="px-4 text-left text-xs font-medium text-muted-foreground hover:text-foreground">
              Done <span className="tabular-nums">{groups.done.length}</span>
            </button>
            {showDone && (
              <ul aria-label="Done" className="grid">
                {groups.done.slice(0, 50).map(row)}
              </ul>
            )}
          </div>
        )}
        {tasks.length === 0 && <p className="px-4 text-sm text-muted-foreground">Nothing yet. Ask for something in the conversation, or add a to-do here.</p>}
        <OnItsOwn />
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
          All tasks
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
          {running ? (
            <div className="grid gap-2">{live ? <Markdown text={live} streaming /> : <MoonLoader label="Working on it" />}</div>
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
                    <span className="text-muted-foreground">{l.from === "you" ? "You" : "MoonlightC"}:</span> {l.text}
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

/** What the agent does by itself: jobs that repeat, and the morning brief. All of it runs while MoonlightC is open. */
function OnItsOwn() {
  const repeats = useRepeats();
  const brief = useBrief();
  return (
    <div className="grid gap-2 border-t px-4 pt-4">
      <h2 className="text-xs font-medium text-muted-foreground">On its own</h2>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={brief.on} onChange={(e) => writeBrief({ on: e.target.checked })} className="size-4" />
        Morning brief at
        <input type="time" aria-label="Morning brief time" value={brief.time} onChange={(e) => e.target.value && writeBrief({ time: e.target.value, last: undefined })} className="rounded border bg-transparent px-1 text-sm" />
      </label>
      {repeats.length > 0 && (
        <ul aria-label="Repeating jobs" className="grid gap-1">
          {repeats.map((r) => (
            <li key={r.id} className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{r.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{describeRepeat(r)}</span>
              <button aria-label={`Stop repeating ${r.title}`} onClick={() => removeRepeat(r.id)} className="rounded px-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">
                Stop
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">Ask for something that repeats, like a news summary every weekday at 8am. These run while MoonlightC is open, at the time or as soon as you open it after.</p>
    </div>
  );
}

/** The main conversation and one per subject. A dot marks a channel with news. */
function Channels({ channels, current, unread, onPick, onMemory }: { channels: { id: string; name: string }[]; current?: string; unread: Set<string | undefined>; onPick: (id?: string) => void; onMemory?: () => void }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const pill = "shrink-0 rounded-full border px-3 py-1 text-sm text-muted-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:text-foreground";
  return (
    <nav aria-label="Channels" className="flex shrink-0 items-center gap-2 overflow-x-auto border-b px-4 py-2 sm:px-8">
      <button aria-pressed={!current} onClick={() => onPick(undefined)} className={pill}>
        Main
      </button>
      {channels.map((c) => (
        <button key={c.id} aria-pressed={current === c.id} onClick={() => onPick(c.id)} className={pill}>
          {c.name}
          {unread.has(c.id) && <span aria-label="new" className="ml-1.5 inline-block size-1.5 rounded-full bg-primary align-middle" />}
        </button>
      ))}
      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const c = addChannel(name);
            setNaming(false);
            setName("");
            if (c) onPick(c.id);
          }}
          className="flex shrink-0 gap-1"
        >
          <Input autoFocus aria-label="Channel name" placeholder="Name, like Move" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => !name && setNaming(false)} className="h-8 w-40" />
          <Button type="submit" size="sm" disabled={!name.trim()}>
            Add
          </Button>
        </form>
      ) : (
        <button onClick={() => setNaming(true)} className={pill}>
          New channel
        </button>
      )}
      {onMemory && (
        <button onClick={onMemory} className="ml-auto shrink-0 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
          Memory
        </button>
      )}
    </nav>
  );
}
