"use client";

import { Archive, ArrowLeft, Mail as MailIcon, MailDot, MoreHorizontal, Paperclip, PenLine, Trash2, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { openInAgent } from "@/lib/agent-channels";
import { askModel } from "@/lib/ask";
import { withSteps, workerModel } from "@/lib/hub-worker";
import { countUnread, listMail, mailWorksHere, markMail, moveMail, NOT_FOR_MAIL, quoteOf, readMail, readWriting, removeMailAccount, saveMailFile, sumUpPrompt, useMailAccounts, useWriting, writeWriting, type MailAccount, type OrbitDraft } from "@/lib/mail";
import { replyTo, sameAddress, type MailBox, type MailMessage, type MailSummary } from "@/lib/mail-services";
import { addTask } from "./agent-sidebar";
import { MailSetup } from "./mail-setup";
import { MailWrite } from "./mail-write";

const BOXES: Record<MailBox, string> = { inbox: "Inbox", sent: "Sent", archive: "Archive", trash: "Trash" };
const failed = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));
const size = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`);

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], d.getFullYear() === now.getFullYear() ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** Your mailbox inside Orbit: read, search, file and answer. */
export function Mail({ onBack, onAsk, onConnect }: { onBack: () => void; onAsk: (text: string) => void; onConnect: () => void }) {
  const accounts = useMailAccounts();
  const [works, setWorks] = useState<boolean>();
  const [id, setId] = useState(() => readWriting()?.account);
  const [adding, setAdding] = useState(false);
  useEffect(() => void mailWorksHere().then(setWorks), []);
  const account = accounts.find((a) => a.id === id) ?? accounts[0];

  if (works === undefined) return <div className="flex-1" aria-busy="true" />;
  if (!works)
    return (
      <Empty title="Email lives in the app on your computer" onBack={onBack}>
        <p className="text-sm text-muted-foreground">A web page can&apos;t reach your mail service, and a website should never hold your mail password.</p>
        <Button asChild>
          <a href="https://robertpierson.github.io/stjarna/download/" target="_blank" rel="noreferrer">
            Get the app
          </a>
        </Button>
      </Empty>
    );
  if (!account || adding)
    return (
      <div className="min-h-0 flex-1 overflow-y-auto">
        <MailSetup
          onDone={(a) => {
            setId(a.id);
            setAdding(false);
          }}
          onCancel={account ? () => setAdding(false) : onBack}
        />
      </div>
    );
  return <Box key={account.id} account={account} accounts={accounts} onAccount={setId} onAdd={() => setAdding(true)} onBack={onBack} onAsk={onAsk} onConnect={onConnect} />;
}

function Empty({ title, onBack, children }: { title: string; onBack: () => void; children: React.ReactNode }) {
  return (
    <div className="relative grid flex-1 place-content-center justify-items-start gap-3 p-6">
      <Button size="icon-sm" variant="ghost" aria-label="Close email" onClick={onBack} className="absolute top-4 right-4">
        <X />
      </Button>
      <h2 className="text-lg font-medium">{title}</h2>
      <div className="grid max-w-md justify-items-start gap-3">{children}</div>
    </div>
  );
}

function Box({ account, accounts, onAccount, onAdd, onBack, onAsk, onConnect }: { account: MailAccount; accounts: MailAccount[]; onAccount: (id: string) => void; onAdd: () => void; onBack: () => void; onAsk: (text: string) => void; onConnect: () => void }) {
  const [box, setBox] = useState<MailBox>("inbox");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [unread, setUnread] = useState(false);
  const [list, setList] = useState<{ messages: MailSummary[]; more: boolean }>();
  const [wrong, setWrong] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number>();
  const draft = useWriting();
  const mine = draft?.account === account.id ? draft : null;
  const [writing, setWriting] = useState(!!mine);
  // The newest request wins: a slow answer for the last folder must not replace this one.
  const turn = useRef(0);

  const load = useCallback(
    async (before?: number, quiet = false) => {
      const t = ++turn.current;
      if (!quiet) setBusy(true);
      try {
        const r = await listMail(account, { box, search, unread, before });
        if (t !== turn.current) return;
        setWrong("");
        setList((l) => (before && l ? { messages: [...l.messages, ...r.messages], more: r.more } : r));
      } catch (e) {
        if (t === turn.current && !quiet) setWrong(e instanceof Error ? e.message : String(e));
      } finally {
        if (t === turn.current) setBusy(false);
      }
    },
    [account, box, search, unread],
  );
  // eslint-disable-next-line react-hooks/set-state-in-effect -- asking the mail server is what this effect is for
  useEffect(() => void load(), [load]);
  // New mail shows up by itself. Not while you're further down the list, so it doesn't jump.
  const long = (list?.messages.length ?? 0) > 40;
  useEffect(() => {
    if (long) return;
    const t = setInterval(() => document.visibilityState === "visible" && void load(undefined, true), 60_000);
    return () => clearInterval(t);
  }, [load, long]);

  const go = (next: { box?: MailBox; search?: string; unread?: boolean }) => {
    setList(undefined);
    setOpen(undefined);
    if (next.box) setBox(next.box);
    if (next.search !== undefined) setSearch(next.search);
    if (next.unread !== undefined) setUnread(next.unread);
  };
  const setSeen = (uid: number, unread: boolean) => {
    if (box === "inbox" && list?.messages.some((m) => m.uid === uid && m.unread !== unread)) countUnread(account.id, unread ? 1 : -1);
    patch(uid, { unread });
  };
  const patch = (uid: number, p: Partial<MailSummary>) => setList((l) => l && { ...l, messages: l.messages.map((m) => (m.uid === uid ? { ...m, ...p } : m)) });

  const move = async (m: MailSummary, to: MailBox) => {
    const from = box;
    setOpen(undefined);
    setList((l) => l && { ...l, messages: l.messages.filter((x) => x.uid !== m.uid) });
    try {
      const { uid } = await moveMail(account, from, m.uid, to);
      toast.success(to === "trash" ? "Moved to Trash." : to === "archive" ? "Archived." : "Back in your inbox.", uid ? { action: { label: "Undo", onClick: () => void moveMail(account, to, uid, from).then(() => load(undefined, true), failed) } } : undefined);
    } catch (e) {
      failed(e);
      void load(undefined, true);
    }
  };
  const startNew = () => {
    if (!mine) writeWriting({ account: account.id, to: "", subject: "", text: "" });
    setOpen(undefined);
    setWriting(true);
  };
  const reading = open !== undefined || writing;

  return (
    <section aria-label="Email" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className={`flex-wrap items-center gap-2 border-b px-4 py-3 ${reading ? "hidden lg:flex" : "flex"}`}>
        <Select value={box} onValueChange={(b) => go({ box: b as MailBox })}>
          <SelectTrigger size="sm" aria-label="Folder">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(BOXES).map(([k, name]) => (
              <SelectItem key={k} value={k}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" aria-pressed={unread} onClick={() => go({ unread: !unread })}>
          Unread
        </Button>
        <form
          role="search"
          className="min-w-32 flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            go({ search: typed.trim() });
          }}
        >
          <Input
            type="search"
            aria-label="Search email"
            placeholder="Search"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              if (!e.target.value && search) go({ search: "" });
            }}
            className="h-7"
          />
        </form>
        <Button size="sm" variant="outline" onClick={() => onAsk("Catch me up on my unread emails. What needs an answer from me?")}>
          Catch me up
        </Button>
        <Button size="sm" onClick={startNew}>
          <PenLine /> {mine ? "Your draft" : "Write"}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="Mailboxes">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-56">
            {accounts.map((a) => (
              <DropdownMenuItem key={a.id} onSelect={() => onAccount(a.id)} className={a.id === account.id ? "font-medium" : ""}>
                {a.address}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onAdd}>Add another mailbox</DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                if (confirm(`Take ${account.address} out of Stjarna? Your emails stay where they are.`)) void removeMailAccount(account.id);
              }}
            >
              Remove this mailbox
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="icon-sm" variant="ghost" aria-label="Close email" onClick={onBack} className="hidden md:inline-flex">
          <X />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className={`min-h-0 min-w-0 flex-col overflow-y-auto lg:flex lg:w-80 lg:shrink-0 lg:border-r xl:w-96 ${reading ? "hidden" : "flex flex-1 lg:flex-none"}`}>
          {wrong ? (
            <div role="alert" className="grid justify-items-start gap-2 p-4 text-sm">
              <p>{wrong}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => void load()}>
                  Try again
                </Button>
                <Button size="sm" variant="ghost" onClick={onAdd}>
                  Sign in again
                </Button>
              </div>
            </div>
          ) : !list ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">
              Getting your email…
            </p>
          ) : list.messages.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">{search ? `Nothing found for "${search}".` : unread ? "You've read everything." : "Nothing here."}</p>
          ) : (
            <>
              <ul aria-label={BOXES[box]} className="divide-y">
                {list.messages.map((m) => (
                  <li key={m.uid}>
                    <button
                      aria-current={open === m.uid || undefined}
                      onClick={() => {
                        setWriting(false);
                        setOpen(m.uid);
                      }}
                      className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 py-2.5 text-left text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current]:bg-accent"
                    >
                      <span className={`flex min-w-0 items-center gap-2 ${m.unread ? "font-semibold" : ""}`}>
                        {m.unread && <span role="img" aria-label="Unread" className="size-2 shrink-0 rounded-full agent-dot" />}
                        <span className="truncate">{box === "sent" ? `To ${m.to || "nobody"}` : m.from.name}</span>
                      </span>
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                        {m.files && <Paperclip role="img" aria-label="Has files" className="size-3" />}
                        {when(m.date)}
                      </span>
                      <span className={`col-span-2 truncate ${m.unread ? "" : "text-muted-foreground"}`}>{m.subject}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {list.more && (
                <Button variant="ghost" size="sm" disabled={busy} className="m-2 self-center" onClick={() => void load(list.messages.at(-1)?.uid)}>
                  {busy ? "Getting more…" : "Show older"}
                </Button>
              )}
            </>
          )}
        </div>

        <div className={`min-h-0 min-w-0 flex-1 flex-col ${reading ? "flex" : "hidden lg:flex"}`}>
          {writing && mine ? (
            <MailWrite account={account} draft={mine} onClose={() => setWriting(false)} onConnect={onConnect} />
          ) : open !== undefined ? (
            <Reader
              key={`${box}:${open}`}
              account={account}
              box={box}
              uid={open}
              onClose={() => setOpen(undefined)}
              onSeen={() => setSeen(open, false)}
              onUnread={(m) => {
                setSeen(m.uid, true);
                setOpen(undefined);
              }}
              onMove={(m, to) => void move(m, to)}
              onConnect={onConnect}
            />
          ) : (
            <div className="grid flex-1 place-content-center justify-items-center gap-2 p-6 text-sm text-muted-foreground">
              <MailIcon aria-hidden className="size-6" strokeWidth={1.5} />
              Pick an email to read it here.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Reader({ account, box, uid, onClose, onSeen, onUnread, onMove, onConnect }: { account: MailAccount; box: MailBox; uid: number; onClose: () => void; onSeen: () => void; onUnread: (m: MailSummary) => void; onMove: (m: MailSummary, to: MailBox) => void; onConnect: () => void }) {
  const [m, setM] = useState<MailMessage>();
  const [wrong, setWrong] = useState("");
  const [pictures, setPictures] = useState(false);
  const [sum, setSum] = useState<string>();
  const draft = useWriting();
  const answer = draft?.account === account.id && m?.messageId && draft.inReplyTo === m.messageId ? draft : null;
  const [answering, setAnswering] = useState(true);
  const seen = useRef(onSeen);
  const stop = useRef<AbortController>(undefined);
  useEffect(() => {
    let here = true;
    readMail(account, box, uid).then(
      (x) => {
        if (!here) return;
        setM(x);
        seen.current();
      },
      (e: unknown) => here && setWrong(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      here = false;
      stop.current?.abort();
    };
  }, [account, box, uid]);

  const back = (
    <Button size="icon-sm" variant="ghost" aria-label="Back to the list" onClick={onClose} className="lg:hidden">
      <ArrowLeft />
    </Button>
  );
  if (wrong || !m)
    return (
      <div className="grid justify-items-start gap-2 p-4 text-sm">
        {back}
        {wrong ? <p role="alert">{wrong}</p> : <p role="status" className="text-muted-foreground">Opening…</p>}
      </div>
    );

  const reply = () => {
    if (!answer) {
      if (draft?.text.trim() && !confirm("You have an email you haven't sent. Throw it away and answer this one?")) return;
      writeWriting({ account: account.id, ...replyTo(m), quote: quoteOf(m) });
    }
    setAnswering(true);
  };
  const sumUp = async () => {
    const ai = workerModel("quick");
    if (!ai) return onConnect();
    if (withSteps(ai)) return void toast.error(NOT_FOR_MAIL(ai.name));
    stop.current = new AbortController();
    setSum("");
    try {
      await askModel(ai, [{ role: "user", text: sumUpPrompt(m) }], `once-${crypto.randomUUID()}`, stop.current.signal, (d) => setSum((s) => (s ?? "") + d));
    } catch (e) {
      setSum(undefined);
      if (!stop.current.signal.aborted) failed(e);
    }
  };
  return (
    <article aria-label={m.subject} className="flex min-h-0 flex-1 flex-col">
      <header className="grid gap-2 border-b px-4 py-3">
        <div className="flex flex-wrap items-center gap-1">
          {back}
          <Button size="sm" onClick={reply}>
            {answer ? "Your answer" : "Answer"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void sumUp()} disabled={sum === ""}>
            Sum it up
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const added = addTask(`Answer ${m.from.name}: ${m.subject}`);
              if (added) toast.success("On your list.", { action: { label: "Open", onClick: () => openInAgent({ pane: "tasks" }) } });
            }}
          >
            Add to tasks
          </Button>
          <span className="ml-auto flex items-center gap-1">
            <Button size="icon-sm" variant="ghost" aria-label="Mark unread" title="Mark unread" onClick={() => void markMail(account, box, m.uid, true).then(() => onUnread(m), failed)}>
              <MailDot />
            </Button>
            {box !== "inbox" && box !== "sent" && (
              <Button size="sm" variant="ghost" onClick={() => onMove(m, "inbox")}>
                Move to Inbox
              </Button>
            )}
            {box === "inbox" && (
              <Button size="icon-sm" variant="ghost" aria-label="Archive" title="Archive" onClick={() => onMove(m, "archive")}>
                <Archive />
              </Button>
            )}
            {box !== "trash" && (
              <Button size="icon-sm" variant="ghost" aria-label="Move to Trash" title="Move to Trash" onClick={() => onMove(m, "trash")}>
                <Trash2 />
              </Button>
            )}
          </span>
        </div>
        <h2 className="text-base font-medium break-words">{m.subject}</h2>
        <p className="text-sm break-words text-muted-foreground">
          <span className="font-medium text-foreground">{m.from.name}</span> {m.from.address !== m.from.name && <>&lt;{m.from.address}&gt; </>}
          to {m.to || "you"}
          {m.cc && <>, cc {m.cc}</>}, {new Date(m.date).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
        </p>
        {sum !== undefined && (
          <p role="status" className="rounded-lg border bg-card px-3 py-2 text-sm">
            {sum || "Reading it…"}
          </p>
        )}
        {m.attachments.length > 0 && (
          <ul aria-label="Files" className="flex flex-wrap gap-1.5">
            {m.attachments.map((f) => (
              <li key={f.index}>
                <Button size="sm" variant="outline" title={`Save ${f.name}`} onClick={() => void saveMailFile(account, box, m.uid, f).catch(failed)}>
                  <Paperclip /> <span className="max-w-56 truncate">{f.name}</span> <span className="text-muted-foreground">{size(f.size)}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </header>
      {m.html ? (
        <>
          {!pictures && /<img[^>]+src\s*=\s*["']?https?:|url\(\s*["']?https?:/i.test(m.html) && (
            <div className="flex items-center gap-2 border-b px-4 py-1.5 text-xs text-muted-foreground">
              Pictures are off, so the sender can&apos;t tell you opened it.
              <Button size="xs" variant="ghost" className="text-foreground" onClick={() => setPictures(true)}>
                Show pictures
              </Button>
            </div>
          )}
          <iframe
            key={String(pictures)}
            title="The email"
            // No scripts, no forms and no way to reach the app: this is someone else's page.
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            srcDoc={emailPage(m.html, pictures)}
            className="min-h-40 w-full flex-1 bg-white"
          />
        </>
      ) : (
        <div className="min-h-40 flex-1 overflow-y-auto px-4 py-3 text-sm break-words whitespace-pre-wrap">
          <Words text={m.text || "This email has no words in it."} />
        </div>
      )}
      {answer && answering && (
        <div className="flex h-1/2 min-h-80 shrink-0 flex-col border-t">
          <MailWrite account={account} draft={answer} about={m} onClose={() => setAnswering(false)} onConnect={onConnect} />
        </div>
      )}
    </article>
  );
}

/** An email Orbit wrote, under its message. Opening it puts it in the writer, where you check it and send it. */
export function OrbitEmail({ email, mailbox }: { email: OrbitDraft; mailbox: string }) {
  const account = useMailAccounts().find((a) => a.id === mailbox);
  const [busy, setBusy] = useState(false);
  if (!account) return null;
  const openIt = async () => {
    setBusy(true);
    try {
      // An answer stays in its thread, with their words under it, but only when it goes to the person who wrote them.
      // To anyone else it opens as a new email, so an AI that was tricked can't pass one person's email to another.
      const about = email.uid ? await readMail(account, "inbox", email.uid).catch(() => undefined) : undefined;
      const answer = about && replyTo(about);
      const thread = answer && (!email.to || sameAddress(email.to, answer.to)) ? answer : undefined;
      writeWriting({ account: account.id, to: email.to || thread?.to || "", subject: email.subject || thread?.subject || "", text: email.text, inReplyTo: thread?.inReplyTo, references: thread?.references, quote: thread && about && quoteOf(about) });
      openInAgent({ pane: "mail" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div role="group" aria-label="Draft email" className="grid justify-items-start gap-2 rounded-lg border bg-card px-3 py-2.5 text-sm">
      <p className="text-muted-foreground">
        To {email.to || "nobody yet"}
        {email.subject && <>, {email.subject}</>}
      </p>
      <p className="break-words whitespace-pre-wrap">{email.text}</p>
      <Button size="sm" disabled={busy} onClick={() => void openIt()}>
        Check and send
      </Button>
    </div>
  );
}

/** The email as its own locked-up page: nothing loads from outside, except pictures once you say so. */
export const emailPage = (html: string, pictures: boolean) =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:${pictures ? " https: http:" : ""}; font-src data:"><meta http-equiv="x-dns-prefetch-control" content="off"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html{color-scheme:light}body{margin:16px;font:14px/1.5 system-ui,sans-serif;color:#1c1c1e;overflow-wrap:anywhere}img{max-width:100%;height:auto}${pictures ? "" : "img:not([src^='data:'],[src^='cid:']){display:none}"}</style>${html}`;

function Words({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>"')\]]+)/).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="text-link underline underline-offset-4">
        {part}
      </a>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
