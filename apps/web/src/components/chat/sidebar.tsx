"use client";

import { AppWindow, ChevronDown, FolderCode, EyeOff, FolderPlus, Settings2, ChevronRight, Copy, Download, FolderInput, FolderOpen, History, Link2, Lock, MessageSquarePlus, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, Trash2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { shareChat } from "@/lib/share";
import { hasPin, lockChat, visible } from "@/lib/chat-lock";
import { desktop } from "@/lib/desktop";
import { LockedChats, PinDialog } from "./locked";
import { update } from "@/lib/store";
import { accountsEnabled } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useLook } from "@/components/customize/look";
import { prettyShortcut } from "@/lib/customize";
import { deleteForever, patchChat, restoreChat, trashChat, useStore, type Chat } from "@/lib/store";
import { chatText } from "@/lib/summarize";
import { InstallApp } from "@/components/site/install-app";
import { textOf } from "./message";
import { openSettingsAt } from "@/lib/open-settings";

/** Ctrl+Shift+N anywhere in Chat: start naming a new folder in the sidebar. */
export const NEW_FOLDER_EVENT = "moonc:new-folder";

/** How many recent chats the sidebar shows; the rest live on the All chats page. */
export const RECENT_LIMIT = 5;

function exportMarkdown(c: Chat) {
  const md = `# ${c.title}\n\n` + c.messages.map((m) => `## ${m.role === "user" ? "You" : "Assistant"}\n\n${textOf(m)}`).join("\n\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  a.download = `${c.title.replace(/[^\w\- ]+/g, "").trim() || "chat"}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const byRecent = (a: Chat, b: Chat) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt;

/** Esc in a search box clears it first; with nothing typed, Esc does whatever it normally does. */
function clearOnEscape(q: string, setQ: (v: string) => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || !q) return;
    e.preventDefault();
    e.stopPropagation();
    setQ("");
  };
}

function matches(c: Chat, q: string) {
  const needle = q.trim().toLowerCase();
  return !needle || c.title.toLowerCase().includes(needle) || c.messages.some((m) => textOf(m).toLowerCase().includes(needle));
}

/** A list of chats with the per-chat menu (pin, rename, move to project, export, delete). */
export function ChatList({ chats, activeId, onSelect, onDeleted, showProject }: { chats: Chat[]; activeId?: string; onSelect: (id: string) => void; onDeleted: (id: string) => void; showProject?: boolean }) {
  const projects = useStore((s) => s.projects) ?? [];
  const [renaming, setRenaming] = useState<string>();
  // Locking the first time: choose a PIN, then that chat is locked.
  const [pinFor, setPinFor] = useState<string>();
  const lock = (id: string) => {
    toast.dismiss(`done:chat:${id}`); // a note with its name on it may still be up
    lockChat(id);
    onDeleted(id);
  };
  return (
    <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-0.5">
      {pinFor && (
        <PinDialog
          mode="create"
          onClose={() => setPinFor(undefined)}
          onDone={() => {
            lock(pinFor);
            setPinFor(undefined);
            toast.success("PIN saved and chat locked. It's under All chats > Locked.");
          }}
        />
      )}
      {chats.map((c) => (
        <li key={c.id} className="group relative min-w-0">
          {renaming === c.id ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = new FormData(e.currentTarget).get("title")?.toString().trim();
                if (v) patchChat(c.id, { title: v, titled: true });
                setRenaming(undefined);
              }}
            >
              <Input
                name="title"
                aria-label="Chat name"
                autoFocus
                defaultValue={c.title}
                onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                onKeyDown={(e) => {
                  // Esc leaves the name as it was.
                  if (e.key !== "Escape") return;
                  e.preventDefault();
                  e.currentTarget.value = c.title;
                  setRenaming(undefined);
                }}
              />
            </form>
          ) : (
            <>
              <button
                onClick={() => onSelect(c.id)}
                aria-current={c.id === activeId ? "page" : undefined}
                className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 pr-9 text-left text-sm hover:bg-accent aria-[current=page]:bg-accent"
              >
                {c.pinned && <Pin className="size-3 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 truncate">{c.title || "New chat"}</span>
                {showProject && c.projectId && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{projects.find((p) => p.id === c.projectId)?.name}</span>}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Options for ${c.title}`}
                    className="absolute top-1/2 right-1 -translate-y-1/2 opacity-100 mouse:opacity-0 mouse:group-hover:opacity-100 mouse:focus-visible:opacity-100 data-[state=open]:opacity-100"
                  >
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-max min-w-48 [&_[role=menuitem]]:whitespace-nowrap">
                  <DropdownMenuItem onSelect={() => patchChat(c.id, { pinned: !c.pinned })}>
                    {c.pinned ? <PinOff /> : <Pin />} {c.pinned ? "Unpin" : "Pin"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setRenaming(c.id)}>
                    <Pencil /> Rename
                  </DropdownMenuItem>
                  {desktop()?.newWindow && (
                    <DropdownMenuItem onSelect={() => void desktop()?.newWindow?.(c.id)}>
                      <AppWindow /> Open in new window
                    </DropdownMenuItem>
                  )}
                  {projects.length > 0 && (
                    <DropdownMenuSub>
                      <DropdownMenuSubTrigger>
                        <FolderInput /> Move to folder
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        {projects.map((p) =>
                          // The chat's own project is marked, so you can see where it is before moving it.
                          p.id === c.projectId ? (
                            <DropdownMenuItem key={p.id} disabled>
                              <Check /> {p.name}
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              key={p.id}
                              onSelect={() => {
                                const from = c.projectId;
                                patchChat(c.id, { projectId: p.id });
                                toast.success(`Moved to ${p.name}.`, { action: { label: "Undo", onClick: () => patchChat(c.id, { projectId: from }) } });
                              }}
                            >
                              {p.name}
                            </DropdownMenuItem>
                          ),
                        )}
                        {c.projectId && (
                          <DropdownMenuItem
                            onSelect={() => {
                              const from = c.projectId;
                              patchChat(c.id, { projectId: undefined });
                              toast.success("Taken out of its project.", { action: { label: "Undo", onClick: () => patchChat(c.id, { projectId: from }) } });
                            }}
                          >
                            No project
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  )}
                  <DropdownMenuItem
                    onSelect={() =>
                      navigator.clipboard.writeText(`${c.title}

${chatText(c)}`).then(
                        () => toast.success("Chat copied."),
                        () => toast.error("Couldn't copy. Allow clipboard access and try again."),
                      )
                    }
                  >
                    <Copy /> Copy chat
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => dispatchEvent(new CustomEvent("moonc:continue", { detail: c.id }))}>
                    <MessageSquarePlus /> Continue in a new chat
                  </DropdownMenuItem>
                  {accountsEnabled && (
                    <DropdownMenuItem
                      onSelect={async () => {
                        try {
                          const url = await shareChat(c);
                          // Safari and some phones refuse to copy after waiting on the network, so never claim a copy that didn't happen.
                          const copied = await navigator.clipboard.writeText(url).then(
                            () => true,
                            () => false,
                          );
                          if (copied) toast.success("Share link copied. Anyone with it can read this chat.", { action: { label: "Stop sharing", onClick: () => openSettingsAt("privacy") } });
                          else
                            toast.success("Share link ready. Anyone with it can read this chat.", {
                              description: url,
                              duration: 30_000,
                              action: {
                                label: "Copy link",
                                onClick: () =>
                                  navigator.clipboard.writeText(url).then(
                                    () => toast.success("Link copied."),
                                    () => toast.error("Couldn't copy. Select the link above and copy it."),
                                  ),
                              },
                            });
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : String(e));
                        }
                      }}
                    >
                      <Link2 /> Share link
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={() => exportMarkdown(c)}>
                    <Download /> Export as Markdown
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      if (!hasPin()) return setPinFor(c.id);
                      lock(c.id);
                      toast.success("Chat locked. It's under All chats > Locked.");
                    }}
                  >
                    <Lock /> Lock chat
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      trashChat(c.id);
                      onDeleted(c.id);
                      toast("Moved to Trash.", { action: { label: "Undo", onClick: () => restoreChat(c.id) } });
                    }}
                  >
                    <Trash2 /> Move to Trash
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

const noSubscribe = () => () => {};

/** The Chat sidebar: new chat, search, project folders, and only the most recent chats. */
export function Sidebar({
  activeId,
  onSelect,
  onNew,
  onNewPrivate,
  onAllChats,
  onOpenProject,
  workspace = "chat",
  top,
  codeFolders,
  onNewCode,
}: {
  top?: React.ReactNode;
  /** Code projects, shown with the folders (Chat and Code share one list). */
  codeFolders?: React.ReactNode;
  onNewCode?: () => void;
  activeId?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onNewPrivate?: () => void;
  onAllChats: () => void;
  onOpenProject: (id: string) => void;
  workspace?: "chat" | "cowork";
}) {
  const trashCount = useStore((s) => (s.trash ?? []).filter((t) => (t.workspace === "cowork") === (workspace === "cowork")).length);
  const allChats = useStore((s) => s.chats);
  const projects = useStore((s) => s.projects) ?? [];
  const chats = useMemo(() => visible(allChats).filter((c) => (workspace === "cowork" ? c.workspace === "cowork" : c.workspace !== "cowork")), [allChats, workspace]);
  const lockedCount = useMemo(() => allChats.filter((c) => c.locked && (c.workspace === "cowork") === (workspace === "cowork")).length, [allChats, workspace]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string[]>([]);
  const deleted = (id: string) => id === activeId && onNew();

  const found = useMemo(() => (q.trim() ? chats.filter((c) => matches(c, q)).sort(byRecent) : []), [chats, q]);
  const recent = useMemo(() => [...chats].sort(byRecent).slice(0, RECENT_LIMIT), [chats]);
  const label = workspace === "cowork" ? "task" : "session";
  const [naming, setNaming] = useState(false);
  // Ctrl+Shift+N (or the + menu) starts a new folder right here in the list.
  useEffect(() => {
    if (workspace !== "chat") return;
    const go = () => setNaming(true);
    addEventListener(NEW_FOLDER_EVENT, go);
    return () => removeEventListener(NEW_FOLDER_EVENT, go);
  }, [workspace]);
  // The keyboard shortcut, shown on the button so people with a keyboard learn it (only where there's a mouse).
  const mac = useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.platform), () => false);
  const keys = prettyShortcut(useLook().shortcuts.newChat, mac);

  return (
    <nav aria-label="Chats" className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      <div data-glass className="flex gap-1">
        <Button variant="ghost" onClick={onNew} className="group/new flex-1 justify-start gap-2 font-normal hover:bg-accent" title={`New ${label} (${keys})`}>
          <Plus /> New
          <kbd aria-hidden className="ml-auto hidden font-sans text-xs text-muted-foreground opacity-0 group-hover/new:opacity-100 group-focus-visible/new:opacity-100 pointer-fine:inline">{keys}</kbd>
        </Button>
        {workspace === "chat" && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="More ways to start" className="text-muted-foreground hover:bg-accent">
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-max min-w-56 [&_[role=menuitem]]:whitespace-nowrap">
              <DropdownMenuItem onSelect={onNew}>
                <MessageSquarePlus /> New <span className="ml-auto text-xs text-muted-foreground">{keys}</span>
              </DropdownMenuItem>
              {onNewPrivate && (
                <DropdownMenuItem onSelect={onNewPrivate} title="Not saved, and no memories used">
                  <EyeOff /> New private chat
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => setNaming(true)}>
                <FolderPlus /> New folder <span className="ml-auto text-xs text-muted-foreground">{prettyShortcut("mod+shift+n", mac)}</span>
              </DropdownMenuItem>
              {onNewCode && (
                <DropdownMenuItem onSelect={onNewCode}>
                  <FolderCode /> New code project
                </DropdownMenuItem>
              )}
              {desktop()?.newWindow && (
                <DropdownMenuItem onSelect={() => void desktop()?.newWindow?.()}>
                  <AppWindow /> New window <span className="ml-auto text-xs text-muted-foreground">{prettyShortcut("mod+n", mac)}</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label={`Search ${label}s`} placeholder={`Search ${label}s`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={clearOnEscape(q, setQ)} className="border-transparent bg-foreground/[0.06] pl-8 dark:bg-foreground/[0.06]" />
      </div>
      <div data-glass className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {q.trim() ? (
          found.length ? (
            <ChatList chats={found.slice(0, 100)} activeId={activeId} onSelect={onSelect} onDeleted={deleted} showProject />
          ) : (
            <p className="p-3 text-sm text-muted-foreground">No {label}s match.</p>
          )
        ) : (
          <>
            {top}
            {workspace === "chat" && (projects.length > 0 || naming || codeFolders) && (
              <section aria-label="Your folders" className="mb-2">
                <h3 className="px-2.5 py-1 text-xs font-medium text-muted-foreground">Folders</h3>
                {naming && (
                  <form
                    className="px-1 pb-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const name = new FormData(e.currentTarget).get("name")?.toString().trim();
                      setNaming(false);
                      if (!name) return;
                      const id = crypto.randomUUID();
                      update((st) => ({ ...st, projects: [{ id, name: name.slice(0, 60), instructions: "", files: [], createdAt: Date.now() }, ...(st.projects ?? [])] }));
                      setOpen((o) => [...o, id]);
                    }}
                  >
                    <Input
                      name="name"
                      aria-label="Folder name"
                      placeholder="Folder name"
                      autoFocus
                      onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                      onKeyDown={(e) => {
                        if (e.key !== "Escape") return;
                        e.preventDefault();
                        e.currentTarget.value = "";
                        setNaming(false);
                      }}
                    />
                  </form>
                )}
                <ul className="grid gap-0.5">
                  {projects.map((p) => {
                    const inside = chats.filter((c) => c.projectId === p.id).sort(byRecent);
                    const isOpen = open.includes(p.id);
                    return (
                      <li key={p.id}>
                        <div className="flex items-center">
                          <button
                            aria-label={`${isOpen ? "Collapse" : "Expand"} ${p.name}`}
                            aria-expanded={isOpen}
                            onClick={() => setOpen((o) => (isOpen ? o.filter((x) => x !== p.id) : [...o, p.id]))}
                            className="rounded p-1.5 hover:bg-accent"
                          >
                            <ChevronRight className={`size-3.5 transition-transform ${isOpen ? "rotate-90" : ""}`} />
                          </button>
                          <button
                            onClick={() => setOpen((o) => (isOpen ? o.filter((x) => x !== p.id) : [...o, p.id]))}
                            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-accent"
                          >
                            <FolderOpen className="size-4 shrink-0" />
                            <span className="truncate">{p.name}</span>
                            <span className="ml-auto text-xs text-muted-foreground">{inside.length || ""}</span>
                          </button>
                          <Button variant="ghost" size="icon-xs" aria-label={`Folder settings for ${p.name}`} title="Instructions and files for this folder" onClick={() => onOpenProject(p.id)}>
                            <Settings2 />
                          </Button>
                        </div>
                        {isOpen && (
                          <div className="ml-5 border-l pl-1">
                            {inside.length ? <ChatList chats={inside} activeId={activeId} onSelect={onSelect} onDeleted={deleted} /> : <p className="px-2.5 py-1.5 text-xs text-muted-foreground">No chats yet.</p>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {codeFolders}
              </section>
            )}
            <section aria-label="Recent">
              <h3 className="px-2.5 py-1 text-xs font-medium text-muted-foreground">Recent</h3>
              {recent.length ? (
                <ChatList chats={recent} activeId={activeId} onSelect={onSelect} onDeleted={deleted} />
              ) : (
                <p className="p-3 text-sm text-muted-foreground">Your {label}s will appear here.</p>
              )}
              {chats.length > RECENT_LIMIT && (
                <Button variant="ghost" size="sm" className="mt-1 w-full justify-start text-muted-foreground" onClick={onAllChats}>
                  <History /> See more ({chats.length - RECENT_LIMIT})
                </Button>
              )}
              {trashCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-1 w-full justify-start text-muted-foreground"
                  onClick={() => {
                    onAllChats();
                    setTimeout(() => document.getElementById("trash")?.scrollIntoView({ block: "start" }), 100);
                  }}
                >
                  <Trash2 /> Trash ({trashCount})
                </Button>
              )}
              {lockedCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-muted-foreground"
                  onClick={() => {
                    onAllChats();
                    setTimeout(() => document.getElementById("locked")?.scrollIntoView({ block: "start" }), 100);
                  }}
                >
                  <Lock /> Locked ({lockedCount})
                </Button>
              )}
            </section>
          </>
        )}
      </div>
      <InstallApp compact className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-foreground" />
    </nav>
  );
}

/** Every chat, searchable: the place older chats live once they drop off the sidebar. */
export function AllChats({ activeId, onSelect, onNew, workspace = "chat" }: { activeId?: string; onSelect: (id: string) => void; onNew: () => void; workspace?: "chat" | "cowork" }) {
  const allChats = useStore((s) => s.chats);
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(100);
  const list = useMemo(() => visible(allChats).filter((c) => (workspace === "cowork" ? c.workspace === "cowork" : c.workspace !== "cowork") && matches(c, q)).sort(byRecent), [allChats, q, workspace]);
  return (
    <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      <div className="mx-auto grid max-w-3xl gap-4 px-4 py-6">
        <h2 className="text-lg font-semibold">All {workspace === "cowork" ? "tasks" : "chats"}</h2>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search all chats" placeholder="Search by title or message" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={clearOnEscape(q, setQ)} className="pl-8" />
        </div>
        {list.length ? (
          <ChatList chats={list.slice(0, limit)} activeId={activeId} onSelect={onSelect} onDeleted={(id) => id === activeId && onNew()} showProject />
        ) : (
          <p className="text-sm text-muted-foreground">{q ? "No chats match." : "No chats yet."}</p>
        )}
        {list.length > limit && (
          <Button variant="ghost" onClick={() => setLimit((n) => n + 100)}>
            Show more ({list.length - limit} more)
          </Button>
        )}
        <LockedChats workspace={workspace} onSelect={onSelect} />
        <Trash workspace={workspace} />
      </div>
    </div>
  );
}

/** Chats moved to the Trash: restore them, or delete them for good. Emptied after 30 days. */
function Trash({ workspace }: { workspace: "chat" | "cowork" }) {
  const all = useStore((s) => s.trash);
  const trash = (all ?? []).filter((t) => (t.workspace === "cowork") === (workspace === "cowork"));
  // One chat deleted for good can still come back for a few seconds, in case the wrong row was clicked.
  const forget = (c: (typeof trash)[number]) => {
    deleteForever(c.id);
    toast(`Deleted "${c.title || "New chat"}" for good.`, {
      duration: 8000,
      action: { label: "Undo", onClick: () => update((s) => ({ ...s, trash: [c, ...(s.trash ?? []).filter((x) => x.id !== c.id)] })) },
    });
  };
  if (!trash.length) return null;
  return (
    <section id="trash" aria-label="Trash" className="grid scroll-mt-4 gap-2 border-t pt-4">
      <div className="flex items-center gap-2">
        <h3 className="flex-1 font-medium">Trash</h3>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            // Emptying can't be undone, so it asks first, with how many go.
            if (!confirm(`Delete ${trash.length === 1 ? "this chat" : `all ${trash.length} chats`} in Trash for good? This can't be undone.`)) return;
            trash.forEach((t) => deleteForever(t.id));
            toast.success("Trash emptied.");
          }}
        >
          Empty Trash
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Chats here are deleted for good after 30 days.</p>
      <ul className="grid gap-1">
        {trash.map((c) => (
          <li key={c.id} className="flex min-w-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent">
            <span className="min-w-0 flex-1 truncate">{c.title || "New chat"}</span>
            <Button size="icon-sm" variant="ghost" aria-label={`Restore ${c.title}`} onClick={() => restoreChat(c.id)}>
              <Undo2 />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label={`Delete ${c.title} for good`} onClick={() => forget(c)}>
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
