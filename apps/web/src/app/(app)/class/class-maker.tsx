"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KITS } from "@/lib/kits";
import { handOn, myClassLinks, shareClass, useSharing } from "@/lib/share";
import { track } from "@/lib/analytics";
import { linkToast } from "../kits/kits-gallery";

const START = ["quiz-me", "flashcards", "explain-it"];
const noop = () => () => {};

/** For teachers: name a class, pick starter kits, get one link for students. */
export function ClassMaker() {
  const sharing = useSharing();
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [name, setName] = useState("");
  const [kits, setKits] = useState<string[]>(START);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<string>();
  const [, setTick] = useState(0);
  const earlier = mounted ? myClassLinks() : [];
  const make = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kits.length) return void toast.error("Pick at least one kit.");
    setBusy(true);
    try {
      const url = await shareClass({ name, kits });
      setMade(url);
      setTick((t) => t + 1);
      linkToast(await handOn(url, name), url, "class link");
      track("share.class", { kits: kits.length });
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-10">
      <header className="grid gap-2">
        <p className="text-sm font-medium text-violet-600 dark:text-violet-300">For teachers</p>
        <h1 className="text-3xl font-semibold">Make a class link</h1>
        <p className="text-muted-foreground">
          Pick the study kits your class should use and get one link. Students open it free, with no account and no sign-up. You see how many times it was opened, never who opened it.
        </p>
      </header>
      {sharing === undefined ? (
        <div className="h-64" aria-hidden />
      ) : sharing === false ? (
        <p className="rounded-xl border p-4 text-sm">Class links are made on the MoonlightC website. Open this page there to make one.</p>
      ) : (
        <form onSubmit={(e) => void make(e)} className="grid gap-5 rounded-2xl border bg-card p-5 shadow-sm">
          <div className="grid gap-1.5">
            <Label htmlFor="class-name">Class name</Label>
            <Input id="class-name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} placeholder="Biology, period 3" required />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Starter kits</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {KITS.map((k) => {
                const on = kits.includes(k.id);
                return (
                  <label key={k.id} className="flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm has-checked:border-violet-500 has-checked:bg-violet-50 dark:has-checked:bg-violet-950/40">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-violet-600"
                      checked={on}
                      onChange={() => setKits(on ? kits.filter((x) => x !== k.id) : [...kits, k.id])}
                    />
                    <span className="grid gap-0.5">
                      <span className="font-medium">{k.name}</span>
                      <span className="text-muted-foreground">{k.about}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <Button type="submit" disabled={busy || !name.trim() || !kits.length} className="justify-self-start">
            {busy ? "Making the link…" : "Make class link"}
          </Button>
          {made && (
            <p className="grid gap-1 text-sm">
              <span className="font-medium">Your class link</span>
              <a className="break-all text-link underline underline-offset-4" href={made}>
                {made}
              </a>
              <span className="text-muted-foreground">Post it in your class page or on the board. Open it any time to see how many times it was opened.</span>
            </p>
          )}
        </form>
      )}
      {earlier.length > 0 && (
        <section aria-labelledby="your-classes" className="grid gap-2">
          <h2 id="your-classes" className="font-semibold">
            Class links you made on this device
          </h2>
          <ul className="grid gap-1 text-sm">
            {earlier.map((c) => (
              <li key={c.id}>
                <a className="text-link underline underline-offset-4" href={c.url}>
                  {c.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p>
        <Link className="text-sm underline" href="/kits">
          See all study kits
        </Link>
      </p>
    </main>
  );
}
