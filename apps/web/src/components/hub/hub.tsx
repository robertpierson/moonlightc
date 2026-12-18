"use client";

import { ArrowRight, Bot, Check, Code2, Columns2, ListTodo, MessageSquare, Plus, Trash2, Wand2 } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";

/** One thing to do. Kept on this device only. */
export interface HubTask {
  id: string;
  text: string;
  /** Local date and time it's due, "YYYY-MM-DDTHH:mm" (from a datetime-local box). */
  due?: string;
  done?: boolean;
  createdAt: number;
}

const KEY = "moonc:hub";
const listeners = new Set<() => void>();
let cache: HubTask[] | undefined;

function read(): HubTask[] {
  if (cache) return cache;
  try {
    cache = (JSON.parse(localStorage.getItem(KEY) ?? "{}") as { tasks?: HubTask[] }).tasks ?? [];
  } catch {
    cache = [];
  }
  return cache;
}
const EMPTY: HubTask[] = [];
function write(tasks: HubTask[]) {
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
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = undefined;
    l();
  };
  addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    removeEventListener("storage", onStorage);
  };
}
export const useHubTasks = () => useSyncExternalStore(subscribe, read, () => EMPTY);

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
  const [text, setText] = useState("");
  const [due, setDue] = useState("");
  const [now] = useState(() => new Date());

  const recent = useMemo(() => [...chats].filter((c) => !c.locked && c.messages.length).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3), [chats]);
  const weekAgo = now.getTime() - 7 * 86_400_000;
  const thisWeek = chats.filter((c) => c.updatedAt >= weekAgo).length;
  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && new Date(t.due).getTime() < now.getTime());
  const sorted = [...tasks].sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.due ?? "9").localeCompare(b.due ?? "9") || a.createdAt - b.createdAt);

  const add = () => {
    const t = text.trim();
    if (!t) return;
    write([...tasks, { id: crypto.randomUUID(), text: t, due: due || undefined, createdAt: Date.now() }]);
    setText("");
    setDue("");
  };

  const brief = [
    open.length ? `${open.length} thing${open.length === 1 ? "" : "s"} on your list` : "Your list is clear",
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
          { label: "New chat", hint: "Ask anything", icon: <MessageSquare />, run: () => onChat() },
          { label: "Agent task", hint: "Multi-step work", icon: <Bot />, run: () => onAgent() },
          { label: "Compare", hint: "Ask several models", icon: <Columns2 />, run: () => onGo("compare") },
          { label: "Code", hint: "Build an app", icon: <Code2 />, run: () => onGo("code") },
        ].map((a) => (
          <button
            key={a.label}
            onClick={a.run}
            className="group grid gap-2 rounded-xl border bg-card p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md [&_svg]:size-5"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">{a.icon}</span>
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
            {open.length > 0 && hasModel && (
              <Button size="sm" variant="outline" className="ml-auto" onClick={() => onChat(planPrompt(tasks, new Date()))}>
                <Wand2 /> Plan my day
              </Button>
            )}
          </div>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input aria-label="New task" placeholder="Add a task or reminder" value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1" />
            <Input aria-label="Due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="w-auto" />
            <Button type="submit" size="sm" disabled={!text.trim()} aria-label="Add task">
              <Plus /> Add
            </Button>
          </form>
          {sorted.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing here yet. Add what&apos;s on your mind and the AI can turn it into a plan.</p>
          ) : (
            <ul aria-label="Tasks" className="grid gap-1">
              {sorted.map((t) => {
                const late = !t.done && t.due && new Date(t.due).getTime() < now.getTime();
                return (
                  <li key={t.id} className="group flex items-center gap-2 rounded-md px-1 py-1.5 hover:bg-accent/50">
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
            <p className="text-sm text-muted-foreground">{hasModel ? "Your recent chats will show here." : "Connect a model to start. Google, Groq and others have free plans with no card."}</p>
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
