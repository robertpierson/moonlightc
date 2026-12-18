"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { kitAppHref, loadKit, readyKit, type Kit } from "@/lib/kits";
import { countOpen, handOn, kitUrl, opensLine, opensOf, shareToken, unshareKit } from "@/lib/share";
import { track } from "@/lib/analytics";
import { linkToast } from "../kits-gallery";

/** One study kit: what it does, and a button that opens MoonlightC with it on. */
export function KitView() {
  const { id } = useParams<{ id: string }>();
  const [kit, setKit] = useState<Kit | null | undefined>(() => readyKit(id));
  const [mine, setMine] = useState(false);
  const [opens, setOpens] = useState<number | null>(null);
  useEffect(() => {
    if (readyKit(id)) return;
    let live = true;
    loadKit(id).then(
      (k) => {
        if (!live) return;
        setKit(k ?? null);
        if (!k) return;
        const own = !!shareToken(id);
        setMine(own);
        if (own) void opensOf("kit", id).then((n) => live && setOpens(n));
        else countOpen("kit", id);
      },
      () => live && setKit(null),
    );
    return () => {
      live = false;
    };
  }, [id]);
  const share = async () => {
    if (!kit) return;
    const url = kitUrl(id);
    linkToast(await handOn(url, kit.name), url, "kit");
    track("share.kit", { kit: readyKit(id) ? id : "shared" });
  };
  const stop = async () => {
    if (await unshareKit(id)) {
      setMine(false);
      setKit(null);
    }
  };
  return (
    <main className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10">
      {kit === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : kit === null ? (
        <p>This kit link doesn&apos;t work anymore. Whoever made it may have stopped sharing it.</p>
      ) : (
        <>
          <header className="grid gap-2">
            <p className="text-sm font-medium text-violet-600 dark:text-violet-300">Study kit</p>
            <h1 className="text-3xl font-semibold">{kit.name}</h1>
            {kit.about && <p className="text-lg text-muted-foreground">{kit.about}</p>}
          </header>
          <div className="grid gap-3 rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="lg">
                <a href={kitAppHref({ id })} onClick={() => !readyKit(id) && !mine && track("share.asked", { kind: "kit" })}>
                  Use this kit
                </a>
              </Button>
              <Button variant="ghost" onClick={() => void share()}>
                <Share2 /> Share this kit
              </Button>
              {mine && (
                <Button variant="link" className="px-0" onClick={() => void stop()}>
                  Stop sharing
                </Button>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              Free, no account. It opens MoonlightC with this kit turned on{kit.first ? `. Then: ${kit.first}` : "."}
            </p>
            {mine && opens !== null && <p className="text-sm font-medium">{opensLine(opens)}.</p>}
          </div>
          <details className="rounded-xl border p-4">
            <summary className="cursor-pointer font-medium">What it tells the AI</summary>
            <p className="mt-3 text-sm whitespace-pre-wrap text-muted-foreground">{kit.instructions}</p>
          </details>
        </>
      )}
      <p>
        <Link className="text-sm underline" href="/kits">
          More study kits
        </Link>
      </p>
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
