"use client";

import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { desktop } from "@/lib/desktop";
import { useHubTasks } from "@/lib/hub-tasks";
import { updateNow, useStore, type State } from "@/lib/store";

export type TourPlace = "chat" | "keys" | "orbit" | "local";

interface Step {
  title: string;
  text: string;
  /** Where it happens, opened by the step's button. */
  place: TourPlace;
  button: string;
  /** The control to point at. */
  target?: string;
  /** Text the button puts in the message box, unsent. */
  write?: string;
  /** Something that changes once the person has done it. */
  watch: (s: State, jobs: number) => unknown;
  /** Already so before the step began. */
  already?: (s: State) => boolean;
  /** Its control only shows once an AI is connected. */
  needsAi?: boolean;
  pcOnly?: boolean;
}

const STEPS: Step[] = [
  {
    title: "Connect an AI",
    text: "Paste a key from any AI company. Google's is free and needs no card.",
    place: "keys",
    button: "Add a key",
    watch: (s) => s.connections.length,
    already: (s) => s.connections.length > 0,
  },
  {
    title: "Ask something",
    text: "Type a question and press Enter. No idea what to ask? The button writes one. You send it.",
    place: "chat",
    button: "Write one for me",
    target: 'textarea[aria-label="Message"]',
    write: "Plan a free Saturday for me. Ask me three questions first.",
    watch: (s) => s.chats.reduce((n, c) => n + c.messages.filter((m) => m.role === "user").length, 0),
  },
  {
    title: "Switch the AI",
    text: "Open the model menu under the message box and pick another. The chat carries on with the new one.",
    place: "chat",
    button: "Show me",
    target: "#composer-model",
    needsAi: true,
    watch: (s) => JSON.stringify([s.lastModel, s.chats.map((c) => c.model)]),
  },
  {
    title: "Set the effort",
    text: "Low answers fast. Ultra drafts, checks its work, then answers. Move the bar.",
    place: "chat",
    button: "Show me",
    target: "[data-tour=effort]",
    needsAi: true,
    watch: (s) => s.thinking,
  },
  {
    title: "Give Orbit a job",
    text: "Orbit remembers and gets things done. Text it: remind me to call the dentist tomorrow at 10. It goes in your calendar.",
    place: "orbit",
    button: "Open Orbit",
    watch: (_, jobs) => jobs,
  },
  {
    title: "Run an AI on this PC",
    text: "Pick a model that fits your PC and download it. It works offline, and nothing you type leaves this computer.",
    place: "local",
    button: "See the models",
    watch: () => 0,
    pcOnly: true,
  },
];

const steps = () => STEPS.filter((s) => !s.pcOnly || desktop());
const set = (tour: number | undefined) => updateNow((s) => ({ ...s, tour: tour ?? -1 }));
export const startTour = () => set(0);

/** On a new person's first screen: an offer, never a wall. */
export function TourOffer() {
  const offer = useStore((s) => s.tour === undefined && s.chats.length === 0);
  if (!offer) return null;
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-1 text-sm text-muted-foreground">
      New here?
      <Button variant="link" size="sm" className="px-1" onClick={startTour}>
        Take the two minute tour
      </Button>
      <Button variant="ghost" size="sm" onClick={() => set(undefined)}>
        No thanks
      </Button>
    </p>
  );
}

/** One step at a time, beside the real app: the person does each thing themselves, or skips it. */
export function Tour({ onOpen }: { onOpen: (place: TourPlace, write?: string) => void }) {
  const at = useStore((s) => s.tour) ?? -1;
  const step = steps()[at];
  return step ? <Card key={at} step={step} at={at} onOpen={onOpen} /> : null;
}

function Card({ step, at, onOpen }: { step: Step; at: number; onOpen: (place: TourPlace, write?: string) => void }) {
  const jobs = useHubTasks().length;
  const now = useStore((s) => step.watch(s, jobs));
  const already = useStore((s) => !!step.already?.(s));
  const [before] = useState(now);
  const noAi = useStore((s) => s.connections.length === 0) && step.needsAi;
  const done = already || now !== before;
  const last = at === steps().length - 1;
  const [shown, setShown] = useState(0);

  // Rings the control the step is about. It may only appear once the button has opened its screen.
  useEffect(() => {
    if (!step.target || done) return;
    let el: Element | null = null;
    const ring = () => {
      const next = document.querySelector(step.target!);
      if (next === el) return;
      el?.removeAttribute("data-tour-ring");
      el = next;
      el?.setAttribute("data-tour-ring", "");
    };
    ring();
    const timer = setInterval(ring, 400);
    return () => (clearInterval(timer), el?.removeAttribute("data-tour-ring"));
  }, [step.target, done, shown]);

  return (
    <section
      aria-label="Tour"
      className="fixed inset-x-3 top-14 z-40 grid gap-2 rounded-2xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg sm:left-auto sm:w-80"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          Step {at + 1} of {steps().length}
        </span>
        <Button variant="ghost" size="icon-xs" aria-label="Close the tour" onClick={() => set(undefined)}>
          <X />
        </Button>
      </div>
      <h3 className="text-base font-semibold">{step.title}</h3>
      <p className="text-muted-foreground">{noAi ? "This shows up in the message box once an AI is connected. Add a key first, Google's is free." : step.text}</p>
      <div className="mt-1 flex items-center gap-2">
        {done ? (
          <span role="status" className="inline-flex items-center gap-1.5 font-medium">
            <Check className="size-4" /> Done
          </span>
        ) : (
          <Button size="sm" onClick={() => (noAi ? onOpen("keys") : onOpen(step.place, step.write), setShown((n) => n + 1))}>
            {noAi ? "Add a key" : step.button}
          </Button>
        )}
        <span className="flex-1" />
        {at > 0 && (
          <Button size="sm" variant="ghost" onClick={() => set(at - 1)}>
            Back
          </Button>
        )}
        <Button size="sm" variant={done || last ? "default" : "ghost"} onClick={() => set(last ? undefined : at + 1)}>
          {last ? "Finish" : done ? "Next" : "Skip"}
        </Button>
      </div>
      {last && <p className="text-xs text-muted-foreground">You can take the tour again from Settings, Profile.</p>}
    </section>
  );
}
