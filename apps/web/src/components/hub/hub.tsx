"use client";

import { ArrowRight, Bell, Bot, Check, Code2, Columns2, ListTodo, Loader2, MessageSquare, Plus, Sparkles, Square, Trash2, Wand2 } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { isPast, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { stopWork, useWorkingOn, workOnList, workerModel } from "@/lib/hub-worker";
import Markdown from "@/components/chat/markdown";

function greeting(h: number) {
  if (h < 5) return "Up late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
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

/**
 * Hub: the home base. A short brief of where you are, your own to-do list, and one-tap ways into Chat, Agent,
 * Compare and Code. The AI can plan your day from the list.
 */
export function Hub({
  onChat,
  onAgent,
  onGo,
  onOpenChat,
}: {
  onChat: (text?: string) => void;
  onAgent: (text?: string) => void;
  onGo: (view: "compare" | "code") => void;
  onOpenChat: (id: string) => void;
}) {
  const tasks = useHubTasks();
  const chats = useStore((s) => s.chats);
  const hasModel = useStore((s) => s.connections.some((c) => c.models.length > 0));
  // Re-read when connections change: background work needs a chat model (not Claude Code).
  const canWork = useStore((s) => s.connections) && !!workerModel();
  const workingOn = useWorkingOn();
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [now] = useState(() => new Date());
  // Whether system alerts can still be turned on (the browser asks once).
  const canAsk = useSyncExternalStore(
    () => () => {},
    () => typeof Notification !== "undefined" && Notification.permission === "default",
    () => false,
  );
  const [asked, setAsked] = useState(false);

  const recent = useMemo(() => [...chats].filter((c) => !c.locked && c.messages.length).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3), [chats]);
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const thisWeek = chats.filter((c) => c.updatedAt >= weekAgo).length;
  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && new Date(t.due).getTime() < now.getTime());
  const sorted = [...tasks].sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.due ?? "9").localeCompare(b.due ?? "9") || a.createdAt - b.createdAt);

  const add = () => {
    const t = text.trim();
    if (!t) return;
    write([...tasks, { id: crypto.randomUUID(), text: t, due: due || undefined, reminded: isPast(due) || undefined, createdAt: Date.now() }]);
    setText("");
    setDue("");
  };

  const toDo = open.filter((t) => !t.result);
  const brief = [
    open.length ? `${open.length} thing${open.length === 1 ? "" : "s"} on your list` : "Your list is clear",
    open.some((t) => t.result) ? `the AI worked on ${open.filter((t) => t.result).length}` : undefined,
    overdue.length ? `${overdue.length} overdue` : undefined,
    thisWeek ? `${thisWeek} chat${thisWeek === 1 ? "" : "s"} this week` : undefined,
  ].filter(Boolean);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto grid w-full max-w-4xl gap-6 p-4 sm:p-8">
      <header className="grid gap-1">
        <p className="text-sm text-muted-foreground">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{greeting(now.getHours())}</h1>
        <p className="text-muted-foreground" aria-label="Your brief">
          {brief.join(" · ")}.
        </p>
      </header>

      <section aria-label="Start something" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "New chat", hint: "Ask anything", icon: <MessageSquare />, tone: "bg-sky-500/15 text-sky-600 dark:text-sky-300", run: () => onChat() },
          { label: "Agent task", hint: "Multi-step work", icon: <Bot />, tone: "bg-violet-500/15 text-violet-600 dark:text-violet-300", run: () => onAgent() },
          { label: "Compare", hint: "Ask several models", icon: <Columns2 />, tone: "bg-amber-500/15 text-amber-600 dark:text-amber-300", run: () => onGo("compare") },
          { label: "Code", hint: "Build an app", icon: <Code2 />, tone: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300", run: () => onGo("code") },
        ].map((a) => (
          <button
            key={a.label}
            onClick={a.run}
            className="group grid gap-2 rounded-xl border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-md [&_svg]:size-5"
          >
            <span className={`flex size-9 items-center justify-center rounded-lg ${a.tone}`}>{a.icon}</span>
            <span className="font-medium">{a.label}</span>
            <span className="text-xs text-muted-foreground">{a.hint}</span>
          </button>
        ))}
      </section>

      <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
        <section aria-labelledby="hub-tasks" className="grid content-start gap-3 rounded-xl border p-4">
          <div className="flex items-center gap-2">
            <ListTodo className="size-4" />
            <h2 id="hub-tasks" className="font-semibold">
              Your list
            </h2>
            <span className="ml-auto" />
            {/* With no model yet, Chat opens with the plan written in and a free way to send it. */}
            {open.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => onChat(planPrompt(tasks, new Date()))}>
                <Wand2 /> Plan my day
              </Button>
            )}
            {workingOn ? (
              <Button size="sm" variant="outline" onClick={stopWork}>
                <Square /> Stop
              </Button>
            ) : (
              toDo.length > 0 &&
              canWork && (
                <Button size="sm" onClick={() => void workOnList()} title="The AI drafts, researches and plans each task while you do something else">
                  <Sparkles /> Work on my list
                </Button>
              )
            )}
          </div>
          {workingOn && (
            <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Working on &ldquo;{tasks.find((t) => t.id === workingOn)?.text}&rdquo;. You can switch tabs; it keeps going while MoonlightC is open.
            </p>
          )}
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input aria-label="New task" placeholder="Add a task or reminder" value={text} onChange={(e) => setText(e.target.value)} className="w-full" />
            <div className="flex items-center gap-2">
              <Input aria-label="Due" title="Remind me at (optional)" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="min-w-0 flex-1 text-muted-foreground" />
              <Button type="submit" size="sm" disabled={!text.trim()} aria-label="Add task">
                <Plus /> Add
              </Button>
            </div>
          </form>
          {open.some((t) => t.due) && (
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Bell className="size-3.5" /> Reminders pop up at their time while MoonlightC is open.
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
            <p className="text-sm text-muted-foreground">Nothing here yet. Add what&apos;s on your mind and the AI can turn it into a plan.</p>
          ) : (
            <ul aria-label="Tasks" className="grid gap-1">
              {sorted.map((t) => {
                const late = !t.done && isPast(t.due, now.getTime());
                return (
                  <li key={t.id} className="group grid gap-1 rounded-md px-1 py-1.5 hover:bg-accent/50">
                    <div className="flex items-center gap-2">
                    <button
                      role="checkbox"
                      aria-checked={!!t.done}
                      aria-label={`Done: ${t.text}`}
                      onClick={() => write(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                      className="flex size-5 shrink-0 items-center justify-center rounded-full border aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground [&_svg]:size-3"
                    >
                      {t.done && <Check />}
                    </button>
                    <span className={`min-w-0 flex-1 truncate text-sm ${t.done ? "text-muted-foreground line-through" : ""}`}>{t.text}</span>
                    {t.due && <span className={`shrink-0 text-xs ${late ? "text-destructive" : "text-muted-foreground"}`}>{dueLabel(t.due, now)}</span>}
                    {!t.done && hasModel && (
                      <button
                        aria-label={`Ask the agent to do: ${t.text}`}
                        title="Hand this to the agent"
                        onClick={() => onAgent(t.text)}
                        className="rounded p-1 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground group-hover:opacity-100 [&_svg]:size-4"
                      >
                        <Bot />
                      </button>
                    )}
                    <button
                      aria-label={`Delete ${t.text}`}
                      onClick={() => write(tasks.filter((x) => x.id !== t.id))}
                      className="rounded p-1 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground group-hover:opacity-100 [&_svg]:size-4"
                    >
                      <Trash2 />
                    </button>
                    </div>
                    {workingOn === t.id && <p className="pl-7 text-xs text-muted-foreground">Working on it…</p>}
                    {t.failed && !t.result && workingOn !== t.id && (
                      <p className="flex flex-wrap items-center gap-2 pl-7 text-xs text-destructive">
                        The AI couldn&apos;t work on this: {t.failed}
                        <Button size="xs" variant="outline" onClick={() => void workOnList(t.id)} disabled={!!workingOn}>
                          Try again
                        </Button>
                      </p>
                    )}
                    {t.result && (
                      <details className="pl-7 text-sm">
                        <summary className="cursor-pointer text-xs font-medium text-foreground/80 hover:text-foreground">What the AI did{t.by ? ` (${t.by})` : ""}</summary>
                        <div className="mt-2 grid gap-2 rounded-md border bg-card p-3">
                          <Markdown text={t.result} streaming={false} />
                          <div className="flex gap-2">
                            <Button size="xs" variant="outline" onClick={() => onChat(`About my task "${t.text}". Here's what you drafted:\n\n${t.result}\n\n`)}>
                              Continue in chat
                            </Button>
                            <Button size="xs" variant="ghost" onClick={() => write(tasks.map((x) => (x.id === t.id ? { ...x, result: undefined, by: undefined } : x)))}>
                              Clear
                            </Button>
                          </div>
                        </div>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="hub-recent" className="grid content-start gap-3 rounded-xl border p-4">
          <h2 id="hub-recent" className="font-semibold">
            Pick up where you left off
          </h2>
          {recent.length === 0 ? (
            <div className="grid justify-items-start gap-3">
              <p className="text-sm text-muted-foreground">{hasModel ? "Your recent chats will show here." : "Your recent chats will show here. Chat has free ways to start, with no card."}</p>
              {!hasModel && (
                <Button size="sm" variant="outline" onClick={() => onChat()}>
                  Start chatting free <ArrowRight />
                </Button>
              )}
            </div>
          ) : (
            <ul className="grid gap-1">
              {recent.map((c) => (
                <li key={c.id}>
                  <button onClick={() => onOpenChat(c.id)} className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent [&_svg]:size-4">
                    {c.workspace === "cowork" ? <Bot className="shrink-0 text-muted-foreground" /> : <MessageSquare className="shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1 truncate">{c.title}</span>
                    <ArrowRight className="shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
    </div>
  );
}
