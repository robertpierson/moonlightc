"use client";

import { FolderOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { askModel } from "@/lib/ask";
import { folderName, onFolderChanged, setChatFolder, useChatFolder } from "@/lib/chat-folder";
import { CLAUDE_CODE } from "@/lib/claude-code";
import { desktop, type RepoStatus } from "@/lib/desktop";
import { findModel, type ModelRef } from "@/lib/store";

const said = (err: unknown) => (err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") : String(err));

/** Under a chat with Claude Code on this PC: the folder it works in, and what changed there. */
export function WorkFolder({ chatId, model }: { chatId: string; model?: ModelRef }) {
  const repo = desktop()?.repo;
  const folder = useChatFolder(chatId);
  const [folders, setFolders] = useState<string[]>([]);
  const [status, setStatus] = useState<RepoStatus | null>(null);
  const [open, setOpen] = useState(false);
  const mine = findModel(model)?.conn.providerId === CLAUDE_CODE;

  useEffect(() => {
    if (!repo || !folder || !mine) return;
    let gone = false;
    const look = () =>
      repo.status(folder).then(
        (s) => !gone && setStatus(s),
        () => !gone && setStatus(null),
      );
    look();
    const off = onFolderChanged(look);
    return () => {
      gone = true;
      off();
    };
  }, [repo, folder, mine]);

  if (!repo || !mine) return null;
  const pick = async (f?: string) => {
    if (f && !(await repo.trust(f))) return;
    setStatus(null);
    setChatFolder(chatId, f);
  };
  const add = async () => {
    const before = await desktop()!.files.grants();
    const after = await desktop()!.files.grant();
    setFolders(after);
    // The one just picked is last. Cancelling leaves the list as it was.
    if (after.length && after.join("\n") !== before.join("\n")) await pick(after.at(-1));
  };
  const n = status?.files.length ?? 0;
  return (
    <>
      <DropdownMenu onOpenChange={(o) => o && void desktop()!.files.grants().then(setFolders)}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="h-8 max-w-48 gap-1.5 px-2 font-normal" aria-label={folder ? `Folder: ${folderName(folder)}` : "Pick a folder to work in"} title={folder}>
            <FolderOpen className="size-3.5" />
            <span className="truncate">{folder ? folderName(folder) : "Folder"}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-w-80">
          {folders.map((f) => (
            <DropdownMenuItem key={f} onSelect={() => void pick(f)} className="grid gap-0">
              <span className="truncate">{folderName(f)}</span>
              <span className="truncate text-xs text-muted-foreground">{f}</span>
            </DropdownMenuItem>
          ))}
          {folders.length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onSelect={() => void add()}>Open a folder</DropdownMenuItem>
          {folder && <DropdownMenuItem onSelect={() => void pick()}>Work without a folder</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {folder && status && (
        <Button variant="ghost" size="sm" className="h-8 max-w-56 gap-1.5 px-2 font-normal" onClick={() => setOpen(true)}>
          <span className="truncate">{status.branch}</span>
          <span className="shrink-0 text-muted-foreground">{n ? `${n} changed` : "no changes"}</span>
        </Button>
      )}
      {folder && status && (
        <Dialog open={open} onOpenChange={setOpen}>
          <Changes key={String(open)} folder={folder} status={status} model={model} onChanged={() => repo.status(folder).then(setStatus)} />
        </Dialog>
      )}
    </>
  );
}

function Changes({ folder, status, model, onChanged }: { folder: string; status: RepoStatus; model?: ModelRef; onChanged: () => Promise<void> }) {
  const repo = desktop()!.repo!;
  const [skip, setSkip] = useState<string[]>([]);
  const [at, setAt] = useState<string | undefined>(status.files[0]?.path);
  const [diff, setDiff] = useState<{ path: string; text: string }>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const chosen = status.files.filter((f) => !skip.includes(f.path)).map((f) => f.path);
  const shown = status.files.some((f) => f.path === at) ? at : status.files[0]?.path;

  useEffect(() => {
    if (!shown) return;
    let gone = false;
    repo.diff(folder, shown).then(
      (text) => !gone && setDiff({ path: shown, text }),
      (err) => !gone && setDiff({ path: shown, text: said(err) }),
    );
    return () => {
      gone = true;
    };
  }, [repo, folder, shown, status]);

  const act = async (what: string, run: () => Promise<unknown>) => {
    setBusy(what);
    try {
      await run();
    } catch (err) {
      toast.error(said(err));
    } finally {
      setBusy("");
    }
  };
  const write = () =>
    act("write", async () => {
      const m = findModel(model);
      if (!m) return;
      let left = 12_000;
      const diffs: string[] = [];
      for (const p of chosen) {
        if (left <= 0) break;
        const d = (await repo.diff(folder, p)).slice(0, left);
        left -= d.length;
        diffs.push(d);
      }
      const text = `Write a git commit message for these changes. First line under 65 characters, says what it does. If it needs more, a blank line and a few short lines on why. Reply with the message only.\n\n${chosen.join("\n")}\n\n${diffs.join("\n")}`;
      setMessage((await askModel({ ...m.model, conn: m.conn }, [{ role: "user", text }], `once-${crypto.randomUUID()}`, AbortSignal.timeout(90_000), undefined, false, "plan")).trim().replace(/^```\w*\n?|\n?```$/g, ""));
    });
  const commit = () =>
    act("commit", async () => {
      const id = await repo.commit(folder, chosen, message);
      setMessage("");
      toast.success(`Committed ${chosen.length} file${chosen.length === 1 ? "" : "s"} (${id}).`);
      await onChanged();
    });
  const putAside = () =>
    act("aside", async () => {
      await repo.putAside(folder, chosen);
      await onChanged();
      toast("Put aside. Nothing is lost.", { action: { label: "Bring back", onClick: () => void repo.bringBack(folder).then(onChanged, (err) => toast.error(said(err))) } });
    });

  return (
    <DialogContent className="flex h-[min(44rem,85svh)] flex-col gap-3 sm:max-w-5xl">
      <DialogHeader>
        <DialogTitle>Changes in {folderName(folder)}</DialogTitle>
        <DialogDescription>
          On {status.branch}, since the last commit.{status.files.length ? "" : " Nothing has changed."}
        </DialogDescription>
      </DialogHeader>
      {status.files.length > 0 && (
        <>
          <div className="grid min-h-0 flex-1 gap-3 max-sm:grid-rows-[10rem_minmax(0,1fr)] sm:grid-cols-[16rem_minmax(0,1fr)]">
            <ul aria-label="Changed files" className="overflow-auto rounded-lg border p-1 text-sm">
              {status.files.map((f) => (
                <li key={f.path} className={`flex items-center gap-2 rounded-md px-2 ${f.path === shown ? "bg-accent text-accent-foreground" : ""}`}>
                  <input
                    type="checkbox"
                    aria-label={`Include ${f.path}`}
                    checked={!skip.includes(f.path)}
                    onChange={(e) => setSkip((s) => (e.target.checked ? s.filter((x) => x !== f.path) : [...s, f.path]))}
                    className="accent-primary"
                  />
                  <button type="button" onClick={() => setAt(f.path)} aria-current={f.path === shown || undefined} title={f.path} className="min-w-0 flex-1 truncate py-1.5 text-left [direction:rtl]">
                    <bdi>{f.path}</bdi>
                  </button>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{f.state === "changed" ? `+${f.added} -${f.removed}` : f.state}</span>
                </li>
              ))}
            </ul>
            <pre tabIndex={0} aria-label={`Changes in ${shown}`} className="min-w-0 overflow-auto rounded-lg border bg-card py-2 text-xs leading-5">
              {diff?.path === shown && diff && <Diff text={diff.text} />}
            </pre>
          </div>
          <Textarea aria-label="What changed" placeholder="What changed" value={message} onChange={(e) => setMessage(e.target.value)} rows={2} className="max-h-32 min-h-16 shrink-0" />
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button disabled={!!busy || !chosen.length || !message.trim()} onClick={() => void commit()}>
              {busy === "commit" ? "Committing" : `Commit ${chosen.length} file${chosen.length === 1 ? "" : "s"}`}
            </Button>
            <Button variant="outline" disabled={!!busy || !chosen.length} onClick={() => void write()}>
              {busy === "write" ? "Writing" : "Write it for me"}
            </Button>
            <Button variant="ghost" className="ml-auto" disabled={!!busy || !chosen.length} onClick={() => void putAside()}>
              Put aside
            </Button>
          </div>
        </>
      )}
    </DialogContent>
  );
}

/** A git diff, one colored line per change. The file header lines are left out: the list already names the file. */
function Diff({ text }: { text: string }) {
  const lines = text.replace(/\n$/, "").split("\n");
  const from = lines.findIndex((l) => l.startsWith("@@"));
  return (
    <code className="grid w-max min-w-full">
      {(from < 0 ? lines : lines.slice(from)).map((l, i) => (
        <span
          key={i}
          className={`px-3 whitespace-pre ${l.startsWith("+") ? "bg-emerald-500/15" : l.startsWith("-") ? "bg-red-500/15" : l.startsWith("@@") ? "mt-1 text-muted-foreground" : ""}`}
        >
          {l || " "}
        </span>
      ))}
    </code>
  );
}
