"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { kitAppHref, readyKit, type Kit } from "@/lib/kits";
import { classUrl, countOpen, handOn, opensOf, shareToken, unshareClass } from "@/lib/share";
import { track } from "@/lib/analytics";
import { linkToast } from "../../kits/kits-gallery";

type Shared = { name: string; kits: string[]; created_at: string };

/** A class link: the kits a teacher picked, each one tap from MoonlightC. The teacher also sees how many opened it. */
export function ClassView() {
  const { id } = useParams<{ id: string }>();
  const [cls, setCls] = useState<Shared | null>();
  const [mine, setMine] = useState(false);
  const [opens, setOpens] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/class/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Shared>) : null))
      .then(
        (d) => {
          if (!live) return;
          setCls(d?.kits ? d : null);
          if (!d?.kits) return;
          const own = !!shareToken(id);
          setMine(own);
          if (own) void opensOf("class", id).then((n) => live && setOpens(n));
          else countOpen("class", id);
        },
        () => live && setCls(null),
      );
    return () => {
      live = false;
    };
  }, [id]);
  const kits = (cls?.kits ?? []).map(readyKit).filter((k): k is Kit => !!k);
  const share = async () => {
    if (!cls) return;
    const url = classUrl(id);
    linkToast(await handOn(url, cls.name), url, "class link");
  };
  const stop = async () => {
    if (await unshareClass(id)) {
      setMine(false);
      setCls(null);
    }
  };
  return (
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-10">
      {cls === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : cls === null ? (
        <p>This class link doesn&apos;t work anymore. Ask your teacher for a new one.</p>
      ) : (
        <>
          <header className="grid gap-2">
            <p className="text-sm font-medium text-violet-600 dark:text-violet-300">Class</p>
            <h1 className="text-3xl font-semibold">{cls.name}</h1>
            <p className="text-muted-foreground">Your teacher picked these study kits. Pick one to open it in MoonlightC. Free, no account.</p>
          </header>
          {mine && (
            <section aria-label="For the teacher" className="grid gap-2 rounded-xl border border-violet-300 bg-violet-50 p-4 text-sm dark:border-violet-800 dark:bg-violet-950/40">
              <p className="font-medium">{opens === null ? "You made this link." : opens === 1 ? "Opened 1 time." : `Opened ${opens} times.`}</p>
              <p className="text-muted-foreground">Only you see this. It never shows who opened it.</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => void share()}>
                  <Share2 /> Copy the class link
                </Button>
                <Button size="sm" variant="link" className="px-0" onClick={() => void stop()}>
                  Stop sharing
                </Button>
              </div>
            </section>
          )}
          <ul className="grid gap-3 sm:grid-cols-2">
            {kits.map((k) => (
              <li key={k.id} className="grid content-between gap-3 rounded-xl border bg-card p-4 shadow-xs">
                <div className="grid gap-1">
                  <h2 className="text-lg font-semibold">{k.name}</h2>
                  <p className="text-sm text-muted-foreground">{k.about}</p>
                </div>
                <Button asChild size="sm" className="justify-self-start">
                  <a href={`${kitAppHref(k)}&ref=class`} aria-label={`Open ${k.name}`} onClick={() => !mine && track("share.asked", { kind: "class" })}>
                    Open this kit
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <footer className="border-t pt-4 text-sm text-muted-foreground">
        Made with{" "}
        <Link className="underline" href="/">
          MoonlightC
        </Link>
        . Teachers can{" "}
        <Link className="underline" href="/class">
          make a class link
        </Link>{" "}
        for free.
      </footer>
    </main>
  );
}
