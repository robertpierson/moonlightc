"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EXPLAINERS, HOW_THEY_FIT, type Place } from "@/lib/explainers";
import { updateNow, useStore } from "@/lib/store";

const seen = (place: Place) => updateNow((s) => ({ ...s, intros: [...new Set([...(s.intros ?? []), place])] }));
export const showIntrosAgain = () => updateNow((s) => ({ ...s, intros: [] }));

/** The first time you open a tab: what it's for, in two lines, until you close it. Never over the tour. */
export function SectionIntro({ place }: { place: Place }) {
  // Only for people new to the tab: someone who already has chats there knows what it's for.
  const show = useStore(
    (s) =>
      !(s.intros ?? []).includes(place) &&
      !(s.tour !== undefined && s.tour >= 0) &&
      (place === "hub" || !s.chats.some((c) => (place === "cowork") === (c.workspace === "cowork") && c.messages.length > 0)),
  );
  if (!show) return null;
  const e = EXPLAINERS[place];
  return (
    <section aria-label={`About ${e.name}`} className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-[var(--chat-width,52rem)] shrink-0 rounded-xl border bg-muted/40 px-4 py-3 text-sm">
      <div className="flex items-start gap-3">
        <div className="grid min-w-0 flex-1 gap-1">
          <p className="font-medium">{e.name}</p>
          <p className="text-muted-foreground">{e.line}</p>
          <ul className="grid gap-0.5 text-muted-foreground">
            {e.points.map((p) => (
              <li key={p} className="before:mr-2 before:content-['·']">
                {p}
              </li>
            ))}
          </ul>
          <p className="pt-1 text-xs text-muted-foreground">{HOW_THEY_FIT}</p>
        </div>
        <Button variant="ghost" size="icon-xs" aria-label={`Close the note about ${e.name}`} onClick={() => seen(place)}>
          <X />
        </Button>
      </div>
      <div className="mt-2 flex justify-end">
        <Button size="sm" variant="outline" onClick={() => seen(place)}>
          Got it
        </Button>
      </div>
    </section>
  );
}
