"use client";

import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { newChannel, openInAgent, removeChannel, useAgentPlace, useChannels } from "@/lib/agent-channels";
import { isPast, readHubTasks, taskState, useHubTasks, writeHubTasks as write, type HubTask } from "@/lib/hub-tasks";
import { useInbox } from "@/lib/inbox";
import { useUnread } from "@/lib/mail";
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

/** Orbit's sidebar: its conversations, then everything it's doing or waiting on. */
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

/** Your chats with Orbit, newest first. A dot marks one with news. */
export function Channels({ onPick, inline }: { onPick?: () => void; inline?: boolean }) {
  const channels = useChannels().toReversed();
  const all = useInbox();
  const place = useAgentPlace();
  const current = channels.find((c) => c.id === place.channel)?.id;
  const inTalk = place.pane !== "calendar" && place.pane !== "mail";
  const unread = new Set(all.slice(-30).filter((m) => m.from === "moonc" && m.channel && m.channel !== current && (m.kind === "done" || m.kind === "question")).map((m) => m.channel));
  const pick = (id?: string) => {
    openInAgent({ channel: id, pane: "talk" });
    onPick?.();
  };
  const cls = inline ? `${row} shrink-0 whitespace-nowrap` : `${row} w-full`;
  return (
    <nav aria-label="Orbit chats" className={inline ? "flex shrink-0 items-center gap-1 overflow-x-auto px-2 py-1" : "grid grid-cols-[minmax(0,1fr)] gap-0.5"}>
      <button onClick={() => pick(newChannel().id)} className={cls}>
        <Plus aria-hidden className="size-4 shrink-0" /> New chat
      </button>
      <button aria-pressed={!current && inTalk} onClick={() => pick()} className={cls}>
        Main
      </button>
      {channels.map((c) => (
        <div key={c.id} className="relative flex min-w-0 shrink-0">
          <button aria-pressed={current === c.id && inTalk} onClick={() => pick(c.id)} className={`${cls} ${current === c.id ? "pr-9" : ""}`}>
            <span className="max-w-48 min-w-0 flex-1 truncate">{c.name}</span>
            {unread.has(c.id) && <span role="img" aria-label="new" className="size-2 shrink-0 rounded-full agent-dot" />}
          </button>
          {current === c.id && (
            <button
              aria-label={`Delete the chat ${c.name}`}
              title="Delete this chat"
              onClick={() => {
                if (all.some((m) => m.channel === c.id) && !confirm(`Delete "${c.name}" and its messages? Its tasks stay in Tasks.`)) return;
                removeChannel(c.id);
                pick();
              }}
              className="absolute inset-y-0 right-1 my-auto grid size-7 place-items-center rounded-md text-muted-foreground hover:text-foreground"
            >
              <Trash2 aria-hidden className="size-3.5" />
            </button>
          )}
        </div>
      ))}
    </nav>
  );
}

/** What needs you, what it's working on, your to-dos and what's done, one line of status under each. */
export function TaskList({ onOpen, onMemory }: { onOpen?: () => void; onMemory?: () => void }) {
  const tasks = useHubTasks();
  const place = useAgentPlace();
  const unread = useUnread();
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
        <Input aria-label="New task" placeholder="Add one, like call mom 5pm" title="Add a time too, like: call mom tomorrow 5pm" value={text} onChange={(e) => setText(e.target.value)} className="h-9" />
      </form>
      {groups.done.length > 0 && (
        <>
          <button onClick={() => setShowDone(!showDone)} aria-expanded={showDone} className="justify-self-start rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground">
            Done <span className="tabular-nums">{groups.done.length}</span>
          </button>
          {showDone && list("Done", groups.done.slice(0, 50))}
        </>
      )}
      <div className="mt-4 grid gap-0.5">
        <button
          aria-pressed={place.pane === "mail"}
          onClick={() => {
            openInAgent({ pane: "mail", task: undefined });
            onOpen?.();
          }}
          className={`${row} w-full`}
        >
          Email
          {unread > 0 && (
            <span aria-label={`${unread} unread`} className="ml-auto text-xs text-muted-foreground tabular-nums">
              {unread}
            </span>
          )}
        </button>
        <button
          aria-pressed={place.pane === "calendar"}
          onClick={() => {
            openInAgent({ pane: "calendar", task: undefined });
            onOpen?.();
          }}
          className={`${row} w-full`}
        >
          Calendar
        </button>
        {onMemory && (
          <button onClick={onMemory} className={`${row} w-full`}>
            Memory
          </button>
        )}
      </div>
    </div>
  );
}
