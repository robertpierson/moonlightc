"use client";

import Link from "next/link";
import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { KITS, kitAppHref, type Kit } from "@/lib/kits";
import { handOn, kitUrl, shareKit, useSharing } from "@/lib/share";
import { track } from "@/lib/analytics";

const TONES = ["text-amber-600 dark:text-amber-300", "text-sky-600 dark:text-sky-300", "text-emerald-600 dark:text-emerald-300", "text-violet-600 dark:text-violet-300", "text-rose-600 dark:text-rose-300"];

/** Say what happened to a link: shared, copied, or here it is to copy by hand. */
export function linkToast(how: "shared" | "copied" | "shown", url: string, what: string) {
  if (how === "copied") toast.success("Link copied", { description: `${url}\nAnyone with it can open this ${what}.`, duration: 8000 });
  else if (how === "shown") toast("Here's the link", { description: url, duration: 15000 });
}

export async function shareReadyKit(k: Kit) {
  const url = kitUrl(k.id);
  linkToast(await handOn(url, k.name), url, "kit");
  track("share.kit", { kit: k.id });
}

/** The ten ready-made study kits, and a form to make and share your own. */
export function KitsGallery() {
  const sharing = useSharing();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string>();
  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const url = await shareKit({ name, about, instructions });
      setMade(url);
      linkToast(await handOn(url, name), url, "kit");
      track("share.kit", { kit: "own" });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto grid w-full max-w-5xl gap-8 px-4 py-10">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold">Study kits</h1>
        <p className="max-w-2xl text-muted-foreground">
          Ready-made learning tools. Each one helps you understand the material, not skip it: hints before answers, questions that check your understanding, and feedback that leaves your writing yours. Pick one and it opens in MoonlightC, free and with no account. Share any kit with a classmate or a class as a link.
        </p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {KITS.map((k, i) => (
          <li key={k.id} className="grid content-between gap-3 rounded-xl border bg-card p-4 shadow-xs">
            <div className="grid gap-1">
              <h2 className={`text-lg font-semibold ${TONES[i % TONES.length]}`}>{k.name}</h2>
              <p className="text-sm text-muted-foreground">{k.about}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm">
                <a href={kitAppHref(k)} aria-label={`Use ${k.name}`}>
                  Use this kit
                </a>
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href={`/kits/${k.id}`} aria-label={`About ${k.name}`}>
                  See what it does
                </Link>
              </Button>
              <Button size="icon" variant="ghost" className="ml-auto" aria-label={`Share ${k.name}`} onClick={() => void shareReadyKit(k)}>
                <Share2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <section aria-labelledby="for-teachers" className="flex flex-wrap items-center gap-3 rounded-2xl border border-violet-300 bg-violet-50 p-5 dark:border-violet-800 dark:bg-violet-950/40">
        <div className="grid flex-1 gap-1">
          <h2 id="for-teachers" className="text-lg font-semibold">
            Teaching a class?
          </h2>
          <p className="text-sm text-muted-foreground">Pick kits for your students and get one link. They open it with no account, and you see how many opened it.</p>
        </div>
        <Button asChild>
          <Link href="/class">Make a class link</Link>
        </Button>
      </section>
      <section aria-labelledby="make-kit" className="grid gap-3 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 id="make-kit" className="text-xl font-semibold">
          Make your own kit
        </h2>
        {sharing ? (
          <form onSubmit={(e) => void make(e)} className="grid gap-3">
            <p className="text-sm text-muted-foreground">
              Write what the AI should do, then share the link. Whoever opens it gets MoonlightC with your kit turned on. No account needed.
            </p>
            <div className="grid gap-1.5">
              <Label htmlFor="kit-name">Name</Label>
              <Input id="kit-name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Bio 101 quiz" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="kit-about">One line about it (optional)</Label>
              <Input id="kit-about" maxLength={200} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Quizzes you on cells and genetics" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="kit-instructions">What the AI should do</Label>
              <Textarea
                id="kit-instructions"
                required
                maxLength={8000}
                className="min-h-32"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Ask me 5 questions about cells and genetics, one at a time. Tell me if I'm right and explain what I missed."
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={busy}>
                <Share2 /> {busy ? "Making the link…" : "Make a link"}
              </Button>
              {made && (
                <a className="text-sm break-all underline" href={made}>
                  {made}
                </a>
              )}
            </div>
          </form>
        ) : sharing === false ? (
          <p className="text-sm text-muted-foreground">You can make your own in MoonlightC under Modes, then share it from there.</p>
        ) : (
          <div className="h-24" aria-hidden />
        )}
      </section>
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
