"use client";

import { Paperclip, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { askModel } from "@/lib/ask";
import { withSteps, workerModel } from "@/lib/hub-worker";
import { NOT_FOR_MAIL, readWriting, sendMail, writePrompt, writeWriting, type MailAccount, type Writing } from "@/lib/mail";
import type { Draft, MailMessage } from "@/lib/mail-services";

const MAX_FILES = 18_000_000;
const base64 = (f: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => no(new Error(`${f.name} couldn't be read.`));
    r.readAsDataURL(f);
  });

/** Writing an email or an answer. The AI can write the words. Only the Send button sends. */
export function MailWrite({ account, draft, about, onClose, onConnect }: { account: MailAccount; draft: Writing; about?: MailMessage; onClose: () => void; onConnect: () => void }) {
  const [wish, setWish] = useState("");
  const [writing, setWriting] = useState<AbortController>();
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<NonNullable<Draft["files"]>>([]);
  const [showCc, setShowCc] = useState(!!draft.cc);
  const picker = useRef<HTMLInputElement>(null);
  // Onto the newest version: while the AI writes, you may be changing who it goes to. A discarded draft stays gone.
  const set = (d: Partial<Writing>) => {
    const now = readWriting();
    if (now) writeWriting({ ...now, ...d });
  };

  const attach = async (list: File[]) => {
    try {
      const next = [...files, ...(await Promise.all(list.map(async (f) => ({ name: f.name, type: f.type, data: await base64(f) }))))];
      if (next.reduce((n, f) => n + f.data.length * 0.75, 0) > MAX_FILES) return void toast.error("That's too much for one email. Keep the files under 18 MB together.");
      setFiles(next);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const write = async () => {
    const m = workerModel();
    if (!m) return onConnect();
    if (withSteps(m)) return void toast.error(NOT_FOR_MAIL(m.name));
    const stop = new AbortController();
    const before = draft.text;
    setWriting(stop);
    let text = "";
    try {
      await askModel(m, [{ role: "user", text: writePrompt(account, wish, about, before) }], `once-${crypto.randomUUID()}`, stop.signal, (d) => set({ text: (text += d) }));
      if (text.trim()) {
        set({ text: text.trim() });
        setWish("");
      } else set({ text: before });
    } catch (e) {
      // What you had is never lost to a failed try.
      set({ text: before });
      if (!stop.signal.aborted) toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(undefined);
    }
  };

  const send = async () => {
    setSending(true);
    try {
      const { filed } = await sendMail(account, { ...draft, text: draft.quote ? `${draft.text.trimEnd()}\n\n${draft.quote}` : draft.text, files: files.length ? files : undefined });
      toast.success(filed ? "Sent." : "Sent. Your mail service didn't keep a copy in Sent.");
      writeWriting(null);
      onClose();
    } catch (e) {
      toast.error(`Not sent. ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSending(false);
    }
  };

  const line = "h-9 border-0 border-b bg-transparent px-0 shadow-none focus-visible:border-foreground focus-visible:ring-0 rounded-none dark:bg-transparent";
  return (
    <form
      aria-label={draft.inReplyTo ? "Answer" : "New email"}
      className="flex min-h-0 flex-1 flex-col gap-2 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div className="flex items-end gap-2">
        <label className="flex flex-1 items-center gap-3 text-sm text-muted-foreground">
          To
          <Input aria-label="To" required value={draft.to} onChange={(e) => set({ to: e.target.value })} className={`${line} text-foreground`} />
        </label>
        {!showCc && (
          <Button type="button" size="sm" variant="ghost" onClick={() => setShowCc(true)}>
            Cc
          </Button>
        )}
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Close and keep the draft" title="Close and keep the draft" onClick={onClose}>
          <X />
        </Button>
      </div>
      {showCc && (
        <label className="flex items-center gap-3 text-sm text-muted-foreground">
          Cc
          <Input aria-label="Cc" value={draft.cc ?? ""} onChange={(e) => set({ cc: e.target.value })} className={`${line} text-foreground`} />
        </label>
      )}
      <Input aria-label="Subject" placeholder="Subject" value={draft.subject} onChange={(e) => set({ subject: e.target.value })} className={`${line} font-medium`} />
      <Textarea
        aria-label="Message"
        readOnly={!!writing}
        value={draft.text}
        onChange={(e) => set({ text: e.target.value })}
        className="min-h-32 field-sizing-fixed flex-1 resize-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      {draft.quote && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Their email goes along under yours</summary>
          <p className="mt-2 max-h-32 overflow-y-auto break-words whitespace-pre-wrap">{draft.quote}</p>
          <button type="button" className="mt-1 text-link underline underline-offset-4" onClick={() => set({ quote: undefined })}>
            Leave it out
          </button>
        </details>
      )}
      {files.length > 0 && (
        <ul aria-label="Files" className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-1 rounded-md border py-0.5 pr-0.5 pl-2 text-xs">
              <span className="max-w-48 truncate">{f.name}</span>
              <Button type="button" size="icon-sm" variant="ghost" className="size-5" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2 rounded-lg border bg-card p-1 pl-3">
        <input
          aria-label="Tell AI what to say"
          placeholder={about ? "Tell AI what to answer, or leave empty" : "Tell AI what to write"}
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (!writing && (wish.trim() || about)) void write();
          }}
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
        <Button type="button" size="sm" variant="outline" disabled={!writing && !wish.trim() && !about} onClick={() => (writing ? writing.abort() : void write())}>
          {writing ? "Stop" : "Write it"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={sending || !!writing || !draft.to.trim() || !draft.text.trim()}>
          {sending ? "Sending…" : "Send"}
        </Button>
        <Button type="button" size="icon" variant="ghost" aria-label="Attach files" title="Attach files" onClick={() => picker.current?.click()}>
          <Paperclip />
        </Button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          aria-label="Files to attach"
          onChange={(e) => {
            void attach([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <span className="truncate text-xs text-muted-foreground">From {account.address}</span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="ml-auto text-muted-foreground"
          onClick={() => {
            writeWriting(null);
            onClose();
          }}
        >
          Discard
        </Button>
      </div>
    </form>
  );
}
