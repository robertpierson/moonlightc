"use client";

import { Check } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import type { HubTask } from "@/lib/hub-tasks";

/** Three dots, like someone typing. */
export function Typing({ label }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-sm">
      <span aria-hidden className="typing">
        <i />
        <i />
        <i />
      </span>
      <span className={label ? "" : "sr-only"}>{label ?? "Typing"}</span>
    </span>
  );
}

/**
 * Texts from Stjarna. `before` are the bubbles above the main one. `last` is the end of a run of texts, which carries
 * the star and the tail.
 */
export function Says({ label = "From Stjarna", title, before = [], last = true, children }: { label?: string; title?: string; before?: React.ReactNode[]; last?: boolean; children: React.ReactNode }) {
  const bubble = "agent-says max-w-full min-w-0 rounded-[1.35rem] px-4 py-2.5 text-[15px] leading-relaxed";
  return (
    <article aria-label={label} title={title} className="grid max-w-[94%] grid-cols-[1.75rem_minmax(0,1fr)] items-end gap-2 justify-self-start sm:max-w-[82%]">
      <span className="size-7">{last && <Logo className="size-7 object-contain" />}</span>
      <div className="grid min-w-0 justify-items-start gap-1">
        {before.map((b, i) => (
          <div key={i} className={bubble}>
            {b}
          </div>
        ))}
        <div className={`${bubble} grid gap-2.5 ${last ? "rounded-bl-md" : ""}`}>{children}</div>
      </div>
    </article>
  );
}

/** Who's doing what on a job: one line per helper, and what happens next. */
export function Team({ task }: { task: HubTask }) {
  const parts = task.job?.parts ?? [];
  const working = task.job?.state === "working";
  if (!parts.length) return working ? <Typing label="Working out a plan" /> : null;
  return (
    <div className="grid gap-1.5 text-sm">
      <ul aria-label="Who's doing what" className="grid gap-1.5">
        {parts.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="grid w-6 shrink-0 place-items-center">
              {p.state === "done" ? (
                <Check aria-hidden className="size-4" />
              ) : p.state === "working" && working ? (
                <span aria-hidden className="typing">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <span aria-hidden className="size-1.5 rounded-full bg-current opacity-40" />
              )}
            </span>
            <span className={p.state === "done" ? "" : "text-foreground/75"}>{p.title}</span>
            {p.by && p.state !== "waiting" && <span className="text-xs text-foreground/75">{p.by}</span>}
            <span className={p.state === "failed" ? "text-xs text-foreground/75" : "sr-only"}>{p.state === "done" ? "Done" : p.state === "failed" ? "Didn't work out" : p.state === "working" && working ? "Working" : "Up next"}</span>
          </li>
        ))}
      </ul>
      {working && parts.every((p) => p.state === "done" || p.state === "failed") && <Typing label="Checking it all and putting it together" />}
    </div>
  );
}
