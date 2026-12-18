"use client";

import { Bot, FolderInput, LayoutGrid, MessageSquare, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MoonLoader } from "@/components/chat/moon-loader";
import { askModel, pickModel } from "@/lib/ask";
import { getState, restoreChat, update, useStore, type Chat } from "@/lib/store";
import { applyTidy, parseTidy, tidyPrompt, type TidyStep } from "@/lib/tidy";

type Kind = "all" | "chat" | "cowork";
const DEFAULT_ASK = "Give every chat a clear title, sort them into folders by topic, and trash empty ones.";

const ago = (t: number, now: number) => {
  const m = Math.round((now - t) / 60_000);
  return m < 60 ? `${Math.max(1, m)}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`;
};

/** Every session and agent task in one list: search, filter, act on many at once, or have the agent tidy them. */
export function Everything({ onOpen }: { onOpen: (id: string, kind: "chat" | "cowork") => void }) {
  const chats = useStore((s) => s.chats);
  const projects = useStore((s) => s.projects) ?? [];
  const [kind, setKind] = useState<Kind>("all");
  const [folder, setFolder] = useState("any");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [now] = useState(() => Date.now());
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return chats
      .filter((c) => !c.locked)
      .filter((c) => kind === "all" || (kind === "cowork" ? c.workspace === "cowork" : c.workspace !== "cowork"))
      .filter((c) => folder === "any" || (folder === "none" ? !c.projectId : c.projectId === folder))
      .filter((c) => !needle || c.title.toLowerCase().includes(needle))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [chats, kind, folder, q]);
  const allPicked = list.length > 0 && list.every((c) => picked.includes(c.id));
  const folderName = (id?: string) => projects.find((p) => p.id === id)?.name;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const moveTo = (projectId: string) => {
    update((s) => ({ ...s, chats: s.chats.map((c) => (picked.includes(c.id) ? { ...c, projectId: projectId || undefined } : c)) }));
    toast.success(`Moved ${picked.length} to ${folderName(projectId) ?? "no folder"}.`);
    setPicked([]);
  };
  const trash = () => {
    const ids = picked;
    update((s) => applyTidy(s, ids.map((id) => ({ id, action: "trash" as const }))));
    toast(`Moved ${ids.length} to Trash.`, { action: { label: "Undo", onClick: () => ids.forEach(restoreChat) } });
    setPicked([]);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-4xl gap-5 px-4 py-6">
        <header>
          <h2 className="flex items-center gap-2 text-2xl font-semibold">
            <LayoutGrid className="size-5 text-emerald-600 dark:text-emerald-400" /> Everything
          </h2>
          <p className="text-sm text-muted-foreground">
            {chats.length} chats and agent tasks{projects.length ? ` in ${projects.length} folder${projects.length === 1 ? "" : "s"}` : ""}. Pick some to move or trash, or let the agent tidy them.
          </p>
        </header>

        <TidyAgent chats={picked.length ? chats.filter((c) => picked.includes(c.id)) : list} scope={picked.length ? `${picked.length} picked` : `${list.length} shown`} />

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search everything" placeholder="Search titles" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
          </div>
          <div role="radiogroup" aria-label="Show" className="flex rounded-lg border p-0.5">
            {([["all", "All"], ["chat", "Sessions"], ["cowork", "Agent tasks"]] as const).map(([id, label]) => (
              <button key={id} role="radio" aria-checked={kind === id} onClick={() => setKind(id)} className="rounded-md px-3 py-1 text-sm aria-checked:bg-selected aria-checked:text-selected-foreground">
                {label}
              </button>
            ))}
          </div>
          <select aria-label="Folder" value={folder} onChange={(e) => setFolder(e.target.value)} className="h-9 rounded-md border bg-background px-2 text-sm">
            <option value="any">Any folder</option>
            <option value="none">No folder</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {picked.length > 0 && (
          <div role="toolbar" aria-label="Picked chats" className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border bg-background p-2 text-sm shadow-sm">
            <span className="px-1 font-medium">{picked.length} picked</span>
            <label className="flex items-center gap-1.5">
              <FolderInput className="size-4" />
              <select aria-label="Move picked to folder" defaultValue="" onChange={(e) => e.target.value !== "pick" && moveTo(e.target.value)} className="h-8 rounded-md border bg-background px-2">
                <option value="" disabled hidden>
                  Move to folder…
                </option>
                <option value="">No folder</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" variant="outline" onClick={trash}>
              <Trash2 /> Trash
            </Button>
            <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setPicked([])}>
              Clear
            </Button>
          </div>
        )}

        {list.length === 0 ? (
          <p className="rounded-xl border p-5 text-sm text-muted-foreground">{chats.length ? "Nothing matches." : "No chats yet. Start one in Chat and it shows up here."}</p>
        ) : (
          <ul aria-label="All chats" className="divide-y rounded-xl border">
            <li className="flex items-center gap-3 px-3 py-2 text-xs text-muted-foreground">
              <input type="checkbox" aria-label="Pick all shown" checked={allPicked} onChange={() => setPicked(allPicked ? [] : list.map((c) => c.id))} className="size-4 accent-current" />
              {list.length} shown
            </li>
            {list.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/50">
                <input type="checkbox" aria-label={`Pick ${c.title || "New session"}`} checked={picked.includes(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-current" />
                {c.workspace === "cowork" ? <Bot className="size-4 shrink-0 text-amber-600 dark:text-amber-400" /> : <MessageSquare className="size-4 shrink-0 text-muted-foreground" />}
                <button className="min-w-0 flex-1 truncate text-left font-medium hover:underline" onClick={() => onOpen(c.id, c.workspace === "cowork" ? "cowork" : "chat")}>
                  {c.title || "New session"}
                </button>
                {folderName(c.projectId) && <span className="hidden max-w-32 truncate rounded-full border px-2 py-0.5 text-xs text-muted-foreground sm:inline">{folderName(c.projectId)}</span>}
                <span className="w-8 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{ago(c.updatedAt, now)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The agent reads the chats in view (or the picked ones) and proposes renames, folders and trash for you to approve. */
function TidyAgent({ chats, scope }: { chats: Chat[]; scope: string }) {
  const [ask, setAsk] = useState(DEFAULT_ASK);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<(TidyStep & { on: boolean })[]>();
  const model = pickModel();
  const title = (id: string) => getState().chats.find((c) => c.id === id)?.title || "New session";

  const makePlan = async () => {
    if (!model) return dispatchEvent(new Event("moonc:open-keys"));
    setBusy(true);
    setPlan(undefined);
    try {
      const some = chats.slice(0, 150);
      const reply = await askModel(model, [{ role: "user", text: tidyPrompt(some, getState().projects ?? [], ask.trim() || DEFAULT_ASK) }], `tidy-${Date.now()}`, AbortSignal.timeout(180_000));
      const steps = parseTidy(reply, some);
      if (!steps.length) toast("The agent didn't find anything to change.");
      setPlan(steps.map((s) => ({ ...s, on: true })));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const apply = () => {
    const steps = (plan ?? []).filter((s) => s.on);
    update((s) => applyTidy(s, steps));
    toast.success(`Done: ${steps.length} change${steps.length === 1 ? "" : "s"}. Trashed chats stay in Trash for 30 days.`);
    setPlan(undefined);
  };

  return (
    <section aria-label="Send the agent" className="grid gap-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
      <div className="flex items-center gap-2">
        <Bot className="size-4 text-amber-600 dark:text-amber-400" />
        <h3 className="font-medium">Send the agent</h3>
        <span className="text-xs text-muted-foreground">Works on {scope}</span>
      </div>
      <Textarea aria-label="What the agent should do with your chats" value={ask} onChange={(e) => setAsk(e.target.value)} rows={2} />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void makePlan()} disabled={busy || chats.length === 0}>
          <Bot /> {model ? "Make a plan" : "Connect a model first"}
        </Button>
        <span className="text-xs text-muted-foreground">You see every change first. Nothing happens until you press Apply.</span>
      </div>
      {busy && <MoonLoader label="Reading your chats" />}
      {plan && plan.length > 0 && (
        <div className="grid gap-2">
          <ul aria-label="The agent's plan" className="grid max-h-80 gap-1 overflow-y-auto rounded-lg border bg-background p-2 text-sm">
            {plan.map((s, i) => (
              <li key={`${s.id}-${i}`}>
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-1 size-4 accent-current" checked={s.on} onChange={() => setPlan((p) => p!.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
                  <span>
                    {s.action === "rename" ? (
                      <>
                        Rename <strong>{title(s.id)}</strong> to <strong>{s.title}</strong>
                      </>
                    ) : s.action === "move" ? (
                      <>
                        Move <strong>{title(s.id)}</strong> to folder <strong>{s.folder}</strong>
                      </>
                    ) : (
                      <>
                        Trash <strong>{title(s.id)}</strong>
                        {s.why ? <span className="text-muted-foreground"> ({s.why})</span> : null}
                      </>
                    )}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button onClick={apply} disabled={!plan.some((s) => s.on)}>
              Apply {plan.filter((s) => s.on).length} changes
            </Button>
            <Button variant="ghost" onClick={() => setPlan(undefined)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
