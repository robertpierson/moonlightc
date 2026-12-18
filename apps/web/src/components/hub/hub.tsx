"use client";

import { ArrowUp, Bell, Bot, Check, Clock, Code2, Columns2, FolderOpen, ListTodo, MessageSquare, Plus, Square, Trash2, Wand2, Workflow } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { isPast, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { MoonLoader } from "@/components/chat/moon-loader";
import { parseDue } from "@/lib/parse-due";
import { useCodeProjects } from "@/lib/code-store";
import { useStore } from "@/lib/store";
import { desktop } from "@/lib/desktop";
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

const linkTask = (link: NonNullable<HubTask["link"]>): HubTask => ({ id: crypto.randomUUID(), text: `Keep going on "${link.title}"`, link, createdAt: Date.now() });

type Kind = "chat" | "agent" | "compare";
/** Ready-made starts shown under the box while it's empty, so a new visitor sees what each kind is for. */
const IDEAS: Record<Kind, string[]> = {
  chat: ["Draft a follow-up email after a job interview", "Turn my meeting notes into action items", "Make a weekly meal plan with a shopping list"],
  agent: ["Research the best laptops under $800 and compare them", "Plan a three-day trip to Chicago on a budget", "Find free online courses for learning Excel"],
  compare: ["Which is better for a small business: a website or a social page?", "Explain inflation in two sentences", "Write a tagline for a coffee shop"],
};
/** Examples for an empty list. A tap fills the box so you see how times are read; nothing is added until you press Enter. */
const LIST_EXAMPLES = ["Send the quarterly report Friday 3pm", "Call the dentist tomorrow 10am", "Renew my passport"];

const KINDS: { id: Kind; label: string; icon: React.ReactNode; placeholder: string }[] = [
  { id: "chat", label: "Session", icon: <MessageSquare />, placeholder: "Ask, write, plan or build something…" },
  { id: "agent", label: "Agent task", icon: <Bot />, placeholder: "Give the agent a goal. It plans and works step by step…" },
  { id: "compare", label: "Several models", icon: <Columns2 />, placeholder: "Ask up to three models and combine their answers…" },
];

/**
 * Today: your daily brief. One box to start anything, your list (it reads times like "tomorrow 5pm"), and sessions or
 * folders you bring in so the AI can keep working on them.
 */
export function Hub({
  onChat,
  onAgent,
  onGo,
  onOpenChat,
}: {
  onChat: (text?: string, send?: boolean) => void;
  onAgent: (text?: string, send?: boolean) => void;
  onGo: (view: "compare" | "code" | "automations", text?: string) => void;
  onOpenChat: (id: string) => void;
}) {
  const tasks = useHubTasks();
  const chats = useStore((s) => s.chats);
  const folders = useStore((s) => s.projects) ?? [];
  const code = useCodeProjects();
  const hasModel = useStore((s) => s.connections.some((c) => c.models.length > 0));
  // Re-read when connections change: background work needs a chat model (not Claude Code).
  const canWork = useStore((s) => s.connections) && !!workerModel();
  const workingOn = useWorkingOn();
  const [kind, setKind] = useState<Kind>("chat");
  const [ask, setAsk] = useState("");
  const [text, setText] = useState("");
  const [picking, setPicking] = useState(false);
  const [now] = useState(() => new Date());
  // Whether system alerts can still be turned on (the browser asks once).
  const canAsk = useSyncExternalStore(
    () => () => {},
    () => typeof Notification !== "undefined" && Notification.permission === "default",
    () => false,
  );
  const [asked, setAsked] = useState(false);

  const weekAgo = now.getTime() - 7 * 86_400_000;
  const thisWeek = chats.filter((c) => c.updatedAt >= weekAgo).length;
  const open = tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && new Date(t.due).getTime() < now.getTime());
  const sorted = [...tasks].sort((a, b) => Number(!!a.done) - Number(!!b.done) || (a.due ?? "9").localeCompare(b.due ?? "9") || a.createdAt - b.createdAt);
  const sessions = useMemo(() => [...chats].filter((c) => !c.locked && c.messages.length).sort((a, b) => b.updatedAt - a.updatedAt), [chats]);

  const add = () => {
    const { text: t, due } = parseDue(text);
    if (!t) return;
    write([...tasks, { id: crypto.randomUUID(), text: t, due, reminded: isPast(due) || undefined, createdAt: Date.now() }]);
    setText("");
  };
  const bringIn = (link: NonNullable<HubTask["link"]>) => {
    setPicking(false);
    if (tasks.some((t) => !t.done && t.link?.id === link.id)) return;
    write([...tasks, linkTask(link)]);
  };
  const go = () => {
    const t = ask.trim();
    if (!t) return;
    setAsk("");
    if (kind === "agent") onAgent(t, true);
    else if (kind === "compare") onGo("compare", t);
    else onChat(t, true);
  };

  const toDo = open.filter((t) => !t.result);
  const brief = [
    open.length ? `${open.length} thing${open.length === 1 ? "" : "s"} on your list` : "Your list is clear",
    open.some((t) => t.result) ? `the AI worked on ${open.filter((t) => t.result).length}` : undefined,
    overdue.length ? `${overdue.length} overdue` : undefined,
    thisWeek ? `${thisWeek} session${thisWeek === 1 ? "" : "s"} this week` : undefined,
  ].filter(Boolean);
  const current = KINDS.find((k) => k.id === kind)!;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-8 sm:px-8 sm:py-12">
        <header className="grid gap-2">
          <p className="text-sm text-muted-foreground">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1 className="text-4xl font-semibold tracking-tight">{greeting(now.getHours())}</h1>
          <p className="text-lg text-muted-foreground" aria-label="Your brief">
            {brief.join(", ")}.
          </p>
        </header>

        <section aria-label="Start something" className="grid gap-2">
          <div role="tablist" aria-label="What to start" className="flex flex-wrap gap-1">
            {KINDS.map((k) => (
              <button
                key={k.id}
                role="tab"
                aria-selected={kind === k.id}
                onClick={() => setKind(k.id)}
                className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground aria-selected:bg-muted aria-selected:font-medium aria-selected:text-foreground [&_svg]:size-4"
              >
                {k.icon} {k.label}
              </button>
            ))}
          </div>
          <form
            className="relative rounded-2xl border bg-card shadow-sm focus-within:ring-2 focus-within:ring-ring/40"
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            <Textarea
              aria-label="What do you want to get done?"
              placeholder={current.placeholder}
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  go();
                }
              }}
              rows={3}
              className="min-h-28 resize-none border-0 bg-transparent px-4 pt-4 pr-14 text-base shadow-none focus-visible:ring-0"
            />
            <Button type="submit" size="icon" aria-label={`Start ${current.label.toLowerCase()}`} disabled={!ask.trim()} className="absolute right-3 bottom-3 rounded-full">
              <ArrowUp />
            </Button>
          </form>
          {!ask.trim() && (
            <div role="group" aria-label="Ideas to start with" className="flex flex-wrap gap-2">
              {IDEAS[kind].map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setAsk(idea)}
                  className="rounded-full border px-3 py-1.5 text-left text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  {idea}
                </button>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="hub-tasks" className="grid content-start gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <ListTodo className="size-5" />
            <h2 id="hub-tasks" className="text-lg font-semibold">
              Your list
            </h2>
            <span className="ml-auto" />
            <Popover open={picking} onOpenChange={setPicking}>
              <PopoverTrigger asChild>
                <Button size="sm" variant="outline">
                  <Plus /> Bring in a session or folder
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
                            <FolderOpen /> {f.name}
                          </CommandItem>
                        ))}
                        {code.map((p) => (
                          <CommandItem key={p.id} value={`code ${p.name}`} onSelect={() => bringIn({ kind: "code", id: p.id, title: p.name })}>
                            <Code2 /> {p.name}
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    )}
                    <CommandGroup heading="Sessions">
                      {sessions.slice(0, 50).map((c) => (
                        <CommandItem key={c.id} value={`session ${c.title} ${c.id}`} onSelect={() => bringIn({ kind: "chat", id: c.id, title: c.title || "Session" })}>
                          {c.workspace === "cowork" ? <Workflow /> : <MessageSquare />} <span className="truncate">{c.title || "Session"}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {/* With no model yet, Chat opens with the plan written in and a free way to send it. */}
            {open.length > 0 && (
              <Button size="sm" variant="outline" onClick={() => onChat(planPrompt(tasks, new Date()), hasModel)}>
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
                <Button size="sm" onClick={() => void workOnList()} title="The AI drafts, researches and plans each item while you do something else">
                  <Bot /> Work on my list
                </Button>
              )
            )}
            {desktop() && (
              <Button size="sm" variant="ghost" onClick={() => onGo("automations")} title="Things the AI does on a schedule, like a morning news brief">
                <Clock /> Automations
              </Button>
            )}
          </div>
          {workingOn && (
            <div className="grid gap-1">
              <MoonLoader label={`Working on "${tasks.find((t) => t.id === workingOn)?.text}"`} />
              <p className="text-xs text-muted-foreground">You can switch tabs. It keeps going while MoonlightC is open.</p>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <Input
              aria-label="New task"
              placeholder='Add to your list. Times work too: "call mom tomorrow 5pm"'
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="h-11 w-full text-base"
            />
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
            <div className="grid gap-2">
              <p className="text-sm text-muted-foreground">Nothing here yet. Add what&apos;s on your mind, or bring in a session, and the AI can work on it for you.</p>
              <div role="group" aria-label="List examples" className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">For example:</span>
                {LIST_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setText(ex)}
                    className="rounded-full border px-3 py-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ul aria-label="Tasks" className="grid divide-y rounded-xl border">
              {sorted.map((t) => {
                const late = !t.done && isPast(t.due, now.getTime());
                return (
                  <li key={t.id} className="group grid gap-1 px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <button
                        role="checkbox"
                        aria-checked={!!t.done}
                        aria-label={`Done: ${t.text}`}
                        onClick={() => write(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                        className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground/50 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground [&_svg]:size-3"
                      >
                        {t.done && <Check />}
                      </button>
                      {t.link && (
                        <button
                          title={`Open ${t.link.title}`}
                          aria-label={`Open ${t.link.title}`}
                          onClick={() => (t.link!.kind === "chat" ? onOpenChat(t.link!.id) : t.link!.kind === "code" ? onGo("code") : onChat())}
                          className="text-muted-foreground hover:text-foreground [&_svg]:size-4"
                        >
                          {t.link.kind === "folder" ? <FolderOpen /> : t.link.kind === "code" ? <Code2 /> : <MessageSquare />}
                        </button>
                      )}
                      <span className={`min-w-0 flex-1 truncate ${t.done ? "text-muted-foreground line-through" : ""}`}>{t.text}</span>
                      {t.due && <span className={`shrink-0 text-sm ${late ? "text-destructive" : "text-muted-foreground"}`}>{dueLabel(t.due, now)}</span>}
                      {!t.done && (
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
                    {workingOn === t.id && <p className="pl-8 text-xs text-muted-foreground">Working on it…</p>}
                    {t.failed && !t.result && workingOn !== t.id && (
                      <p className="flex flex-wrap items-center gap-2 pl-8 text-xs text-destructive">
                        The AI couldn&apos;t work on this: {t.failed}
                        <Button size="xs" variant="outline" onClick={() => void workOnList(t.id)} disabled={!!workingOn}>
                          Try again
                        </Button>
                      </p>
                    )}
                    {t.result && (
                      <details className="pl-8 text-sm">
                        <summary className="cursor-pointer text-xs font-medium text-foreground/80 hover:text-foreground">What the AI did{t.by ? ` (${t.by})` : ""}</summary>
                        <div className="mt-2 grid gap-2 rounded-md border bg-card p-3">
                          <Markdown text={t.result} streaming={false} />
                          <div className="flex gap-2">
                            <Button size="xs" variant="outline" onClick={() => onChat(`About my task "${t.text}". Here's what you drafted:\n\n${t.result}\n\n`)}>
                              Continue in a session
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
      </div>
    </div>
  );
}
