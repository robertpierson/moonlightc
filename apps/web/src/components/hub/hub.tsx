"use client";

import { AgentLevelPicker } from "@/components/agent/agent-level-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import { isPast, readHubTasks, taskState, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ArrowUp, AudioLines, Video } from "lucide-react";
import { MoonLoader } from "@/components/chat/moon-loader";
import { findModel, getState, useStore } from "@/lib/store";
import { desktop } from "@/lib/desktop";
import { askModel, type Turn } from "@/lib/ask";
import { startJob, stopWork, useJobText, useRunning, workerModel, workOn } from "@/lib/hub-worker";
import { agentPrompt, postInbox, readInbox, takeJobs, takeRemember, takeRepeats, takeTasks, useInbox, type InboxMessage } from "@/lib/inbox";
import { openInAgent, removeChannel, useAgentPlace, useChannels } from "@/lib/agent-channels";
import { relevantMemories } from "@/lib/context";
import { addMemory } from "@/lib/store";
import { addRepeat, describeRepeat } from "@/lib/agent-schedule";
import Markdown from "@/components/chat/markdown";
import { addTask, Channels, dueLabel, planPrompt, TaskList } from "./agent-sidebar";
import { Call } from "./call";

function greeting(h: number) {
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 18) return "Good afternoon";
  return "Good evening";
}

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

const STATE_WORDS = { needs_you: "Ready for you", working: "Working", waiting: "Starting soon", todo: "To do", done: "Done" } as const;

/** A message from MoonlightC, in its own bubble. */
function FromMoonC({ at, children, label }: { at?: number; children: React.ReactNode; label?: string }) {
  return (
    <article aria-label={label ?? "From MoonlightC"} title={at ? clock(at) : undefined} className="grid max-w-[92%] gap-3 agent-says justify-self-start rounded-3xl px-5 py-4 text-[15px] leading-relaxed sm:max-w-[85%]">
      {children}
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
  const place = useAgentPlace();
  const here = channels.find((c) => c.id === place.channel);
  // A channel that was removed falls back to the main conversation.
  const inChannel = here ? here.id : undefined;
  const thread = useMemo(() => all.filter((m) => (m.channel ?? undefined) === inChannel), [all, inChannel]);
  const hasModel = useStore((s) => s.connections.some((c) => c.models.length > 0));
  // Re-read when connections change: the agent needs a chat model (never Claude Code or your home PC).
  const canWork = useStore((s) => s.connections) && !!workerModel();
  useRunning();
  const pane = place.pane ?? "talk";
  const openTask = tasks.find((t) => t.id === place.task);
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

  const show = (id: string) => openInAgent({ task: id, pane: "tasks" });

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
      <h1 className="sr-only">Agent</h1>
      {/* Phones: the tasks sit behind their own tab. Wider screens have them in the sidebar. */}
      <div role="tablist" aria-label="In Agent" className="flex shrink-0 gap-4 border-b px-4 pt-3 md:hidden">
        {paneBtn("talk", "Conversation")}
        {paneBtn("tasks", taskCount ? `Tasks ${taskCount}` : "Tasks")}
      </div>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Conversation" className={`relative min-h-0 min-w-0 flex-1 flex-col ${pane === "talk" ? "flex" : "hidden"} md:flex`}>
          {call ? (
            <Call camera={call === "video"} onAsk={(said, images, onText, stop) => send(said, { images, onText, stop })} onEnd={() => setCall(undefined)} onConnect={onConnect} />
          ) : (
            <>
              <div className="shrink-0 border-b md:hidden">
                <Channels inline />
              </div>
              {/* The moon over the conversation says what it's busy with, and opens it. */}
              {working.length > 0 && (
                <button onClick={() => show(working[0].id)} className="absolute top-14 left-1/2 z-10 flex max-w-[80%] -translate-x-1/2 items-center gap-2.5 rounded-full border bg-popover py-2 pr-4 pl-3 text-sm shadow-sm hover:bg-accent md:top-4">
                  <span className="moon-loader" aria-hidden>
                    <i />
                  </span>
                  <span className="truncate">{working.length > 1 ? `Working on ${working.length} things` : working[0].text}</span>
                </button>
              )}
              <div className="min-h-0 flex-1 overflow-y-auto">
                <div role="log" aria-label="Messages" className="mx-auto grid min-h-full w-full max-w-3xl content-end gap-5 px-4 py-6 sm:px-8 md:pt-20">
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
                              openInAgent({ channel: undefined });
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
                      <p key={m.id} title={clock(m.at)} className="agent-said max-w-[85%] justify-self-end rounded-3xl px-5 py-3 text-[15px] leading-relaxed break-words whitespace-pre-wrap">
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
                <div className="mx-auto grid w-full max-w-3xl gap-2 px-4 pb-3 sm:px-8">
                  {!canWork && (
                    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      Connect a model so MoonlightC can answer here and do jobs for you.
                      <Button size="sm" variant="outline" onClick={onConnect}>
                        Connect a model
                      </Button>
                    </p>
                  )}
                  <form
                    className="flex items-end gap-1 rounded-[1.75rem] border bg-card p-2 focus-within:ring-2 focus-within:ring-ring/40"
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
                      rows={1}
                      className="max-h-52 min-h-10 flex-1 resize-none border-0 bg-transparent px-3 py-2 text-base shadow-none focus-visible:ring-0 dark:bg-transparent"
                    />
                    {reply ? (
                      <Button type="button" variant="outline" onClick={() => reply.stop.abort()} className="h-10 rounded-full px-4">
                        Stop
                      </Button>
                    ) : draft.trim() ? (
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
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {/* The same permission level as everywhere the AI acts; jobs follow it too (Plan first: a plan to approve). */}
                    <AgentLevelPicker className="border-0 bg-transparent px-2 text-xs shadow-none dark:bg-transparent" />
                    <span className="ml-auto text-right">Works while MoonlightC is open</span>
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
