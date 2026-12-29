"use client";

import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { addChannel, openInAgent, useAgentPlace, useChannels } from "@/lib/agent-channels";
import { describeRepeat, removeRepeat, useBrief, useRepeats, writeBrief } from "@/lib/agent-schedule";
import { isPast, readHubTasks, taskState, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { useInbox } from "@/lib/inbox";
import { parseDue } from "@/lib/parse-due";

export function dueLabel(due: string, now: Date) {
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

export const addTask = (raw: string) => {
  const { text, due } = parseDue(raw);
  if (!text) return;
  write([...readHubTasks(), { id: crypto.randomUUID(), text, due, reminded: isPast(due) || undefined, createdAt: Date.now() }]);
  return text;
};

const row = "agent-row flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm aria-pressed:font-medium";

/** The Agent tab's sidebar: its conversations, then everything it's doing or waiting on. */
export function AgentSidebar({ onPick, onMemory }: { onPick?: () => void; onMemory?: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto p-2 pb-4">
      <Channels onPick={onPick} />
      <aside aria-label="Tasks">
        <TaskList onOpen={onPick} onMemory={onMemory} />
      </aside>
    </div>
  );
}

/** The main conversation and one per subject. A dot marks a channel with news. */
export function Channels({ onPick, inline }: { onPick?: () => void; inline?: boolean }) {
  const channels = useChannels();
  const all = useInbox();
  const place = useAgentPlace();
  const current = channels.find((c) => c.id === place.channel)?.id;
  const unread = useMemo(() => new Set(all.slice(-30).filter((m) => m.from === "moonc" && m.channel && m.channel !== current && (m.kind === "done" || m.kind === "question")).map((m) => m.channel)), [all, current]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const pick = (id?: string) => {
    openInAgent({ channel: id, pane: "talk" });
    onPick?.();
  };
  const cls = inline ? `${row} shrink-0 whitespace-nowrap` : `${row} w-full`;
  return (
    <nav aria-label="Channels" className={inline ? "flex shrink-0 items-center gap-1 overflow-x-auto px-2 py-1" : "grid grid-cols-[minmax(0,1fr)] gap-0.5"}>
      <button aria-pressed={!current} onClick={() => pick()} className={cls}>
        Main
      </button>
      {channels.map((c) => (
        <button key={c.id} aria-pressed={current === c.id} onClick={() => pick(c.id)} className={cls}>
          <span className="min-w-0 flex-1 truncate">{c.name}</span>
          {unread.has(c.id) && <span role="img" aria-label="new" className="size-2 shrink-0 rounded-full agent-dot" />}
        </button>
      ))}
      {naming ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const c = addChannel(name);
            setNaming(false);
            setName("");
            if (c) pick(c.id);
          }}
          className={inline ? "w-40 shrink-0" : ""}
        >
          <Input autoFocus aria-label="Channel name" placeholder="Name it, like Move, and press Enter" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => !name && setNaming(false)} className="h-9" />
        </form>
      ) : (
        <button onClick={() => setNaming(true)} className={`${cls} text-muted-foreground`}>
          <Plus aria-hidden className="size-4 shrink-0" /> New channel
        </button>
      )}
    </nav>
  );
}

/** What needs you, what it's working on, your to-dos and what's done, one line of status under each. */
export function TaskList({ onOpen, onMemory }: { onOpen?: () => void; onMemory?: () => void }) {
  const tasks = useHubTasks();
  const place = useAgentPlace();
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);
  // "Due today" and "overdue" move on their own while this stays open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const groups = useMemo(() => {
    const by = (s: ReturnType<typeof taskState>) => tasks.filter((t) => taskState(t) === s).sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9") || b.createdAt - a.createdAt);
    return { needs_you: by("needs_you"), working: [...by("working"), ...by("waiting")], todo: by("todo"), done: by("done") };
  }, [tasks]);
  const line = (t: HubTask) => {
    const s = taskState(t);
    const late = s !== "done" && isPast(t.due, now.getTime());
    const status = s === "needs_you" ? (t.job?.question ? "Needs your answer" : "Ready for you") : s === "working" ? "Working" : s === "waiting" ? "Starting soon" : t.due ? `${late ? "Was due" : "Due"} ${dueLabel(t.due, now)}` : "";
    return (
      <li key={t.id}>
        <button
          aria-pressed={place.task === t.id}
          onClick={() => {
            openInAgent({ task: t.id, pane: "tasks" });
            onOpen?.();
          }}
          className={`${row} w-full`}
        >
          <span className="grid min-w-0 flex-1">
            <span className={`truncate ${s === "done" ? "text-muted-foreground line-through" : ""}`}>{t.text}</span>
            {s !== "done" && status && <span className={`truncate text-xs font-normal ${late && s === "todo" ? "text-destructive" : s === "needs_you" ? "text-foreground" : "text-muted-foreground"}`}>{status}</span>}
          </span>
          {s === "needs_you" && <span aria-hidden className="size-2 shrink-0 rounded-full agent-dot" />}
        </button>
      </li>
    );
  };
  const list = (title: string, items: HubTask[]) =>
    items.length > 0 && (
      <ul aria-label={title} className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
        {items.map(line)}
      </ul>
    );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-0.5">
      <h2 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Tasks</h2>
      {list("Ready for you", groups.needs_you)}
      {list("Working on", groups.working)}
      {list("To do", groups.todo)}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (addTask(text)) setText("");
        }}
        className="px-0.5 py-1"
      >
        <Input aria-label="New task" placeholder="Add a to-do" title="Add a time too, like: call mom tomorrow 5pm" value={text} onChange={(e) => setText(e.target.value)} className="h-9" />
      </form>
      {tasks.length === 0 && <p className="px-2.5 text-xs text-muted-foreground">Nothing yet. Ask for something in the conversation, or add a to-do like &quot;call mom tomorrow 5pm&quot;.</p>}
      {groups.done.length > 0 && (
        <>
          <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="justify-self-start rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground">
            Done <span className="tabular-nums">{groups.done.length}</span>
          </button>
          {showDone && list("Done", groups.done.slice(0, 50))}
        </>
      )}
      <div className="mt-5 grid gap-3">
        <OnItsOwn />
        {onMemory && (
          <button onClick={onMemory} className={`${row} w-full`}>
            Memory
          </button>
        )}
      </div>
    </div>
  );
}

/** What the agent does by itself: jobs that repeat, and the morning brief. All of it runs while MoonlightC is open. */
function OnItsOwn() {
  const repeats = useRepeats();
  const brief = useBrief();
  return (
    <div className="grid gap-2 px-2.5">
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
