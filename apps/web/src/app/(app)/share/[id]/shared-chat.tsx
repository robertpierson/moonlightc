"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics";
import { countOpen, opensLine, opensOf, shareToken, unshareAnswer } from "@/lib/share";

const Markdown = dynamic(() => import("@/components/chat/markdown"), { ssr: false, loading: () => <div className="h-5" /> });

type Shared = { title: string; created_at: string; messages: { role: "user" | "assistant"; text: string; model?: string }[] };

/** A Compare showdown: two or more answers, each labeled with its model. */
const showdown = (c: Shared) => c.messages.filter((m) => m.role === "assistant" && m.model).length >= 2;

/** A chat or answer someone shared: read-only, with a box to ask your own question. */
export function SharedChat() {
  const { id } = useParams<{ id: string }>();
  const [chat, setChat] = useState<Shared | null>();
  const [mine, setMine] = useState(false);
  const [opens, setOpens] = useState<number | null>(null);
  const [ask, setAsk] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`/api/share/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Shared>) : null))
      .then(
        (d) => {
          if (!live) return;
          setChat(d?.messages ? d : null);
          if (!d?.messages) return;
          const own = !!shareToken(id);
          setMine(own);
          if (own) void opensOf("answer", id).then((n) => live && setOpens(n));
          else countOpen("answer", id);
        },
        () => live && setChat(null),
      );
    return () => {
      live = false;
    };
  }, [id]);
  const stop = async () => {
    if (await unshareAnswer(id)) {
      setMine(false);
      setChat(null);
    }
  };
  const go = () => {
    const q = ask.trim();
    if (!mine) track("share.asked", { kind: "answer" });
    location.href = `/app?${new URLSearchParams({ ...(q ? { q } : {}), ref: "share" })}`;
  };
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      {chat === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : chat === null ? (
        <p>This shared link doesn&apos;t work anymore. Whoever made it may have stopped sharing it.</p>
      ) : (
        <>
          <header className="grid gap-1">
            <h1 className="text-2xl font-semibold">{chat.title}</h1>
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              Shared {new Date(chat.created_at).toLocaleDateString()} · read-only
              {mine && opens !== null && <span>· {opensLine(opens)}</span>}
              {mine && (
                <Button variant="link" size="sm" className="h-auto p-0 text-sm" onClick={() => void stop()}>
                  Stop sharing
                </Button>
              )}
            </p>
          </header>
          {showdown(chat) ? (
            <>
              <div className="max-w-[85%] justify-self-end rounded-2xl bg-muted px-4 py-2 whitespace-pre-wrap">{chat.messages.find((m) => m.role === "user")?.text}</div>
              <div className={`grid gap-3 ${chat.messages.length > 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                {chat.messages
                  .filter((m) => m.role === "assistant")
                  .map((m, i) => (
                    <section key={i} aria-label={m.model} className="grid min-w-0 content-start gap-2 rounded-xl border bg-card p-3">
                      <h2 className="text-sm font-semibold text-violet-600 dark:text-violet-300">{m.model}</h2>
                      <div className="min-w-0 text-sm">
                        <Markdown text={m.text} streaming={false} />
                      </div>
                    </section>
                  ))}
              </div>
              <p className="text-sm text-muted-foreground">Same question, different models. Which one would you trust?</p>
            </>
          ) : (
            chat.messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="max-w-[85%] justify-self-end rounded-2xl bg-muted px-4 py-2 whitespace-pre-wrap">
                  {m.text}
                </div>
              ) : (
                <div key={i} className="min-w-0">
                  <Markdown text={m.text} streaming={false} />
                </div>
              ),
            )
          )}
        </>
      )}
      <form
        className="grid gap-2 rounded-2xl border bg-card p-4 shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          go();
        }}
      >
        <label htmlFor="ask-own" className="font-medium">
          Ask your own question. Free, no account.
        </label>
        <div className="flex items-end gap-2">
          <textarea
            id="ask-own"
            value={ask}
            onChange={(e) => setAsk(e.target.value.slice(0, 2000))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                go();
              }
            }}
            rows={2}
            placeholder="Ask anything"
            className="min-h-11 flex-1 resize-none rounded-xl border bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <Button type="submit" size="icon" aria-label="Ask MoonlightC" className="size-11 rounded-xl">
            <ArrowUp />
          </Button>
        </div>
      </form>
      <footer className="border-t pt-4 text-sm text-muted-foreground">
        Made with{" "}
        <Link className="underline" href="/">
          MoonlightC
        </Link>
        .
      </footer>
    </main>
  );
}
