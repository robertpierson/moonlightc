"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { isPast, readHubTasks, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MoonLoader } from "@/components/chat/moon-loader";
import { parseDue } from "@/lib/parse-due";
import { useCodeProjects } from "@/lib/code-store";
import { findModel, getState, useStore } from "@/lib/store";
import { desktop } from "@/lib/desktop";
import { askModel, type Turn } from "@/lib/ask";
import { stopWork, useWorkingOn, workOnList, workerModel } from "@/lib/hub-worker";
import { inboxPrompt, postInbox, readInbox, takeTasks, useInbox } from "@/lib/inbox";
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

const addTask = (raw: string, link?: HubTask["link"]) => {
  const { text, due } = parseDue(raw);
  if (!text) return;
  write([...readHubTasks(), { id: crypto.randomUUID(), text, due, reminded: isPast(due) || undefined, createdAt: Date.now(), link }]);
  return text;
};

const NOT_NOW = "moonc:inbox-not-now";
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/** A message from MoonlightC: its name and time, then plain text. No bubble, like a letter. */
function FromMoonC({ at, children, label }: { at?: number; children: React.ReactNode; label?: string }) {
  return (
    <article aria-label={label ?? "From MoonlightC"} className="grid gap-1.5">
      <p className="text-xs text-muted-foreground">
        <span className="font-medium text-foreground">MoonlightC</span>
        {at ? ` ${clock(at)}` : ""}
      </p>
      <div className="grid gap-3 text-[15px] leading-relaxed">{children}</div>
    </article>
  );
}

/**
 * Agent: one ongoing thread with MoonlightC. It writes first (your brief, what it finished, what it wants to start) and
 * asks before it works on anything. Type to it, call it, or show it something on a video call; "remind me to…" lands in Tasks.
 */
export function Hub({
  onChat,
  onAgent,
  onGo,
  onOpenChat,
  onConnect,
}: {
  onChat: (text?: string, send?: boolean) => void;
  onAgent: (text?: string, send?: boolean) => void;
  onGo: (view: "compare" | "code" | "automations", text?: string) => void;
  onOpenChat: (id: string) => void;
  onConnect: () => void;
}) {
  const tasks = useHubTasks();
  const thread = useInbox();
  const hasModel = useStore((s) => s.connections.some((c) => c.models.length > 0));
  // Re-read when connections change: the agent needs a chat model (never Claude Code or your home PC).
  const canWork = useStore((s) => s.connections) && !!workerModel();
  const workingOn = useWorkingOn();
  const [tab, setTab] = useState<"thread" | "tasks">("thread");
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState<{ text: string; stop: AbortController }>();
  const busy = useRef(false);
  const [call, setCall] = useState<"voice" | "video">();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const notNow = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(NOT_NOW) ?? "",
    () => "",
  );
  const [skipped, setSkipped] = useState<string>();
  const end = useRef<HTMLDivElement>(null);

  const pending = tasks.filter((t) => !t.done);
  const toDo = pending.filter((t) => !t.result && !t.failed);
  const askKey = toDo.map((t) => t.id).join(",");
  const overdue = pending.filter((t) => isPast(t.due, now.getTime()));
  const next = pending.filter((t) => t.due && !isPast(t.due, now.getTime())).sort((a, b) => a.due!.localeCompare(b.due!))[0];
  const results = useMemo(() => tasks.filter((t) => t.result && !t.done), [tasks]);

  // The thread: what you and MoonlightC said, with each finished task dropped in when it finished.
  const items = useMemo(
    () =>
      [...thread.map((m) => ({ at: m.at, key: m.id, msg: m, task: undefined })), ...results.map((t) => ({ at: t.resultAt ?? t.createdAt, key: `r-${t.id}`, msg: undefined, task: t }))].sort(
        (a, b) => a.at - b.at,
      ),
    [thread, results],
  );

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [items.length, reply?.text, workingOn, tab, call]);

  /** One turn with the agent, kept in the thread. Resolves with what it said (or why it couldn't). */
  const send = async (
    shown: string,
    { full = shown, images, onText, stop = new AbortController() }: { full?: string; images?: string[]; onText?: (delta: string) => void; stop?: AbortController } = {},
  ): Promise<string> => {
    const said = shown.trim();
    if (!said || busy.current) return "";
    setDraft("");
    postInbox({ from: "you", text: said });
    // On a video call, the model you picked for pictures answers if you picked one.
    const eyes = images && findModel(getState().autoPicks?.vision);
    const m = eyes ? { ...eyes.model, conn: eyes.conn } : workerModel();
    const say = (text: string, added?: string[]) => (postInbox({ from: "moonc", text, added: added?.length ? added : undefined }), text);
    if (!m) {
      const added = addTask(said);
      return say(`I put "${added}" in your tasks. Connect a model and I can answer you here and work on it.`, added ? [added] : undefined);
    }
    busy.current = true;
    setReply({ text: "", stop });
    const history: Turn[] = readInbox()
      .slice(-12, -1)
      .map((x) => ({ role: x.from === "you" ? "user" : "assistant", text: x.text }));
    while (history[0]?.role === "assistant") history.shift();
    const turns: Turn[] = [...history, { role: "user", images, text: `${inboxPrompt(readHubTasks(), new Date(), onText && { seeing: !!images })}\n\nThey said: ${full}` }];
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
      const { text, tasks: asked } = takeTasks(out);
      const added = asked.map((a) => addTask(a)).filter((a): a is string => !!a);
      return say(text || (added.length ? "Done." : "I don't have an answer for that."), added);
    } catch (e) {
      // Cut off on purpose: keep what it had said so far.
      if (stop.signal.aborted) {
        const { text } = takeTasks(written);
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
    pending.length ? `You have ${pending.length} thing${pending.length === 1 ? "" : "s"} on your list.` : "Your list is clear.",
    overdue.length ? `Overdue: ${overdue.map((t) => t.text).join(", ")}.` : "",
    next ? `Next up: ${next.text}, ${dueLabel(next.due!, now)}.` : "",
    results.length ? `I finished a first pass on ${results.length}. It's below.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const tabBtn = (id: "thread" | "tasks", label: string) => (
    <button
      role="tab"
      aria-selected={tab === id}
      onClick={() => {
        setCall(undefined);
        setTab(id);
      }}
      className="border-b-2 border-transparent px-1 pb-2 text-sm text-muted-foreground hover:text-foreground aria-selected:border-foreground aria-selected:font-medium aria-selected:text-foreground"
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="shrink-0 border-b">
        <div className="mx-auto flex w-full max-w-3xl items-end gap-5 px-4 pt-4 sm:px-8">
          <h1 className="sr-only md:not-sr-only md:pb-2 md:text-base md:font-semibold">Agent</h1>
          <div role="tablist" aria-label="In Agent" className="flex gap-4">
            {tabBtn("thread", "Thread")}
            {tabBtn("tasks", pending.length ? `Tasks ${pending.length}` : "Tasks")}
          </div>
          {!call && (
            <div className="ml-auto flex gap-2 pb-2">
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

      {call ? (
        <Call camera={call === "video"} onAsk={(said, images, onText, stop) => send(said, { images, onText, stop })} onEnd={() => setCall(undefined)} onConnect={onConnect} />
      ) : tab === "tasks" ? (
        <Tasks tasks={tasks} now={now} workingOn={workingOn} onAgent={onAgent} onOpenChat={onOpenChat} onGo={onGo} onChat={() => onChat()} />
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div role="log" aria-label="Thread" className="mx-auto grid w-full max-w-3xl gap-7 px-4 py-8 sm:px-8">
              <FromMoonC label="Your brief">
                <p className="text-muted-foreground">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
                <p>{brief}</p>
                {(pending.length > 0 || desktop()) && (
                  <div className="flex flex-wrap gap-2">
                    {pending.length > 0 && (
                      <Button size="sm" variant="outline" onClick={() => (canWork ? void send("Plan my day", { full: planPrompt(readHubTasks(), new Date()) }) : onChat(planPrompt(tasks, new Date()), hasModel))}>
                        Plan my day
                      </Button>
                    )}
                    {desktop() && (
                      <Button size="sm" variant="ghost" onClick={() => onGo("automations")}>
                        Automations
                      </Button>
                    )}
                  </div>
                )}
              </FromMoonC>

              {items.map((it) =>
                it.msg ? (
                  it.msg.from === "you" ? (
                    <p key={it.key} className="max-w-[85%] justify-self-end whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2.5 text-[15px]">
                      {it.msg.text}
                    </p>
                  ) : (
                    <FromMoonC key={it.key} at={it.msg.at}>
                      <Markdown text={it.msg.text} streaming={false} />
                      {it.msg.added && <p className="text-sm text-muted-foreground">Added to Tasks: {it.msg.added.join(", ")}</p>}
                    </FromMoonC>
                  )
                ) : (
                  it.task && (
                    <FromMoonC key={it.key} at={it.at} label={`Finished: ${it.task.text}`}>
                      <p>
                        First pass on <strong>{it.task.text}</strong>
                        {it.task.by ? <span className="text-muted-foreground"> with {it.task.by}</span> : null}
                      </p>
                      <div className={`rounded-xl border p-4 ${open.has(it.task.id) ? "" : "max-h-56 overflow-hidden"}`}>
                        <Markdown text={it.task.result!} streaming={false} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {!open.has(it.task.id) && (
                          <Button size="sm" variant="ghost" onClick={() => setOpen(new Set(open).add(it.task!.id))}>
                            Show all
                          </Button>
                        )}
                        <Button size="sm" variant="outline" onClick={() => write(tasks.map((x) => (x.id === it.task!.id ? { ...x, done: true } : x)))}>
                          Mark done
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => onChat(`About my task "${it.task!.text}". Here's what you drafted:\n\n${it.task!.result}\n\n`)}>
                          Continue in chat
                        </Button>
                      </div>
                    </FromMoonC>
                  )
                ),
              )}

              {tasks
                .filter((t) => t.failed && !t.done && !t.result)
                .map((t) => (
                  <FromMoonC key={`f-${t.id}`} label={`Couldn't finish: ${t.text}`}>
                    <p>
                      I couldn&apos;t work on <strong>{t.text}</strong>: {t.failed}
                    </p>
                    <div>
                      <Button size="sm" variant="outline" disabled={!!workingOn} onClick={() => void workOnList(t.id)}>
                        Try again
                      </Button>
                    </div>
                  </FromMoonC>
                ))}

              {workingOn ? (
                <FromMoonC label="Working">
                  <MoonLoader label={`Working on "${tasks.find((t) => t.id === workingOn)?.text}"`} />
                  <p className="text-sm text-muted-foreground">You can leave this page. I keep going while MoonlightC is open.</p>
                  <div>
                    <Button size="sm" variant="outline" onClick={stopWork}>
                      Stop
                    </Button>
                  </div>
                </FromMoonC>
              ) : (
                toDo.length > 0 &&
                canWork &&
                (skipped ?? notNow) !== askKey && (
                  <FromMoonC label="Asking first">
                    <div className="grid gap-3 rounded-xl border p-4">
                      <p>I can get a head start on {toDo.length === 1 ? "this" : `these ${toDo.length}`} while you do something else. I write drafts and plans only. Nothing gets sent.</p>
                      <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
                        {toDo.slice(0, 6).map((t) => (
                          <li key={t.id}>{t.text}</li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => void workOnList()}>
                          Allow once
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            localStorage.setItem(NOT_NOW, askKey);
                            setSkipped(askKey);
                          }}
                        >
                          Not now
                        </Button>
                      </div>
                    </div>
                  </FromMoonC>
                )
              )}

              {reply && <FromMoonC label="Replying">{reply.text ? <Markdown text={takeTasks(reply.text).text} streaming /> : <MoonLoader />}</FromMoonC>}
              <div ref={end} />
            </div>
          </div>

          <div className="shrink-0">
            <div className="mx-auto grid w-full max-w-3xl gap-2 px-4 pb-4 sm:px-8">
              {!canWork && (
                <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  Connect a model so MoonlightC can answer here and work on your tasks.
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
                  placeholder='Message MoonlightC. Try "remind me to call mom tomorrow 5pm"'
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
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Your list: add with times ("tomorrow 5pm"), tick off, send one to Cloud, or bring in a session to keep going. */
function Tasks({
  tasks,
  now,
  workingOn,
  onAgent,
  onOpenChat,
  onGo,
  onChat,
}: {
  tasks: HubTask[];
  now: Date;
  workingOn?: string;
  onAgent: (text?: string, send?: boolean) => void;
  onOpenChat: (id: string) => void;
  onGo: (view: "compare" | "code" | "automations") => void;
  onChat: () => void;
}) {
  const chats = useStore((s) => s.chats);
  const folders = useStore((s) => s.projects) ?? [];
  const code = useCodeProjects();
  const [text, setText] = useState("");
  const [picking, setPicking] = useState(false);
  const canAsk = useSyncExternalStore(
    () => () => {},
    () => typeof Notification !== "undefined" && Notification.permission === "default",
    () => false,
  );
  const [asked, setAsked] = useState(false);
  const sessions = useMemo(() => [...chats].filter((c) => !c.locked && c.messages.length).sort((a, b) => b.updatedAt - a.updatedAt), [chats]);
  const sorted = [...tasks].sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.due ?? "9").localeCompare(b.due ?? "9") || a.createdAt - b.createdAt);
  const bringIn = (link: NonNullable<HubTask["link"]>) => {
    setPicking(false);
    if (tasks.some((t) => !t.done && t.link?.id === link.id)) return;
    addTask(`Keep going on "${link.title}"`, link);
  };
  const quiet = "rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground";

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid w-full max-w-3xl content-start gap-4 px-4 py-8 sm:px-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (addTask(text)) setText("");
          }}
          className="flex gap-2"
        >
          <Input aria-label="New task" placeholder='Add a task. Times work too: "call mom tomorrow 5pm"' value={text} onChange={(e) => setText(e.target.value)} className="h-11 flex-1 text-base" />
          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" className="h-11">
                Bring in a session
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">
              <Command>
                <CommandInput placeholder="Find a session or folder" />
                <CommandList>
                  <CommandEmpty>Nothing matches.</CommandEmpty>
                  {folders.length + code.length > 0 && (
                    <CommandGroup heading="Folders">
                      {folders.map((f) => (
                        <CommandItem key={f.id} value={`folder ${f.name}`} onSelect={() => bringIn({ kind: "folder", id: f.id, title: f.name })}>
                          {f.name}
                        </CommandItem>
                      ))}
                      {code.map((p) => (
                        <CommandItem key={p.id} value={`code ${p.name}`} onSelect={() => bringIn({ kind: "code", id: p.id, title: p.name })}>
                          {p.name}
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  )}
                  <CommandGroup heading="Sessions">
                    {sessions.slice(0, 50).map((c) => (
                      <CommandItem key={c.id} value={`session ${c.title} ${c.id}`} onSelect={() => bringIn({ kind: "chat", id: c.id, title: c.title || "Session" })}>
                        <span className="truncate">{c.title || "Session"}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
        </form>
        {tasks.some((t) => !t.done && t.due) && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            Reminders pop up at their time while MoonlightC is open.
            {canAsk && !asked && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => {
                  setAsked(true);
                  void Notification.requestPermission();
                }}
              >
                Also show them as system alerts
              </Button>
            )}
          </p>
        )}
        {sorted.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing here yet. Add what&apos;s on your mind, or tell MoonlightC in the Thread. It asks before it works on anything.</p>
        ) : (
          <ul aria-label="Tasks" className="grid divide-y border-y">
            {sorted.map((t) => (
              <li key={t.id} className="group flex items-center gap-3 py-2.5">
                <button
                  role="checkbox"
                  aria-checked={!!t.done}
                  aria-label={`Done: ${t.text}`}
                  onClick={() => write(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                  className="size-5 shrink-0 rounded-full border-2 border-muted-foreground/50 aria-checked:border-primary aria-checked:bg-primary"
                />
                <span className={`min-w-0 flex-1 truncate ${t.done ? "text-muted-foreground line-through" : ""}`}>
                  {t.link ? (
                    <button className="underline-offset-4 hover:underline" onClick={() => (t.link!.kind === "chat" ? onOpenChat(t.link!.id) : t.link!.kind === "code" ? onGo("code") : onChat())}>
                      {t.text}
                    </button>
                  ) : (
                    t.text
                  )}
                </span>
                {workingOn === t.id && <span className="text-xs text-muted-foreground">Working on it</span>}
                {t.result && !t.done && <span className="text-xs text-muted-foreground">First pass ready</span>}
                {t.due && <span className={`shrink-0 text-sm ${!t.done && isPast(t.due, now.getTime()) ? "text-destructive" : "text-muted-foreground"}`}>{dueLabel(t.due, now)}</span>}
                <span className="flex opacity-70 group-focus-within:opacity-100 group-hover:opacity-100">
                  {!t.done && (
                    <button aria-label={`Send to Cloud: ${t.text}`} onClick={() => onAgent(t.text)} className={quiet}>
                      Send to Cloud
                    </button>
                  )}
                  <button aria-label={`Delete ${t.text}`} onClick={() => write(tasks.filter((x) => x.id !== t.id))} className={quiet}>
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
