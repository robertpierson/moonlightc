"use client";

import type { UIMessage } from "ai";
import { Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LimitBar, usePlanLimits } from "@/components/settings/usage";
import type { Note } from "@/lib/compact";
import { openSettingsAt } from "@/lib/open-settings";
import { useStore, type ModelRef } from "@/lib/store";
import { budgetState, contextUse, money, monthValue } from "@/lib/usage";

/** The ring next to Send: how full this chat is, a button to compact it, and how much of your limits is left. */
export function UsageRing({ messages, model, note, chatId, onCompact }: { messages: UIMessage[]; model?: ModelRef; note?: Note; chatId: string; onCompact: () => Promise<void> }) {
  const connections = useStore((s) => s.connections);
  const chats = useStore((s) => s.chats);
  const budget = useStore((s) => s.budget);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const limits = usePlanLimits(open ? 60_000 : 300_000);
  const models = useMemo(() => connections.flatMap((c) => c.models), [connections]);
  // Free and Auto pick per message, so the last answer says which model this chat is really using.
  const answered = (messages.findLast((m) => m.role === "assistant")?.metadata as { modelId?: string } | undefined)?.modelId;
  const conn = connections.find((c) => c.id === model?.connectionId);
  // Claude and models on this PC don't list their size: Claude's standard one, and what the engine is started with (engine-core.mjs).
  const usual = { "claude-code": 200_000, anthropic: 200_000, engine: 16_384, ollama: 16_384 }[conn?.providerId ?? ""];
  const size = conn?.models.find((m) => m.id === model?.modelId)?.contextLength ?? models.find((m) => m.id === answered)?.contextLength ?? usual;
  const use = contextUse(messages, size, note);
  const pct = Math.round((use?.pct ?? 0) * 100);
  const month = useMemo(() => (open ? monthValue(chats, models) : undefined), [open, chats, models]);
  const spent = month && budgetState(month.spent, budget?.monthly);
  const plan = [limits?.fiveHour, limits?.week].flatMap((w) => (w ? [w.used] : []));
  const limit = Math.round(Math.max(0, ...plan));
  // The ring turns to the plan when that is closer to its end than the chat is.
  const warn = limit >= 80 && limit > pct ? `${limit}% of plan` : pct >= 70 ? `${pct}% full` : undefined;
  const c = 2 * Math.PI * 6;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className={`h-8 gap-1.5 px-2 text-[0.8125rem] font-normal ${warn ? "text-amber-700 dark:text-amber-300" : ""}`} aria-label={`Context and usage: ${pct}% of context used`} title="Context and usage">
          <svg aria-hidden viewBox="0 0 16 16" className="size-4 -rotate-90" fill="none" stroke="currentColor" strokeWidth="2.25">
            <circle cx="8" cy="8" r="6" strokeOpacity="0.22" />
            <circle cx="8" cy="8" r="6" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(use?.pct ?? 0, 0.001))} strokeLinecap="round" className="transition-[stroke-dashoffset] duration-500" />
          </svg>
          {warn}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-72 gap-3.5 rounded-2xl p-3.5">
        <section aria-label="Context window" className="grid gap-2">
          <LimitBar label="Context window" used={pct} note={use ? `${use.used.toLocaleString()} of ${size!.toLocaleString()} tokens` : messages.length ? "This model doesn't say how much it can hold." : "Fills up as you chat."} />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={busy || !messages.length}
              onClick={() => {
                setBusy(true);
                void onCompact().finally(() => setBusy(false));
              }}
            >
              {busy && <Loader2 className="animate-spin" />} {busy ? "Compacting…" : "Compact"}
            </Button>
            {pct >= 70 && (
              <Button type="button" size="sm" variant="ghost" className="rounded-full" onClick={() => dispatchEvent(new CustomEvent("moonc:continue", { detail: chatId }))}>
                Continue in a new chat
              </Button>
            )}
          </div>
        </section>
        <section aria-label="Limits" className="grid gap-2.5 border-t pt-3">
          {limits?.fiveHour && <LimitBar label="Plan, 5 hours" used={limits.fiveHour.used} resetsAt={limits.fiveHour.resetsAt} />}
          {limits?.week && <LimitBar label="Plan, this week" used={limits.week.used} resetsAt={limits.week.resetsAt} />}
          {spent ? <LimitBar label="Monthly budget" used={spent.pct * 100} note={`${money(month!.spent)} of ${money(budget!.monthly!)}`} /> : <p className="flex justify-between"><span>Paid this month</span><span className="tabular-nums">{money(month?.spent ?? 0)}</span></p>}
          <button type="button" className="justify-self-start text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => (setOpen(false), openSettingsAt("usage"))}>
            All usage
          </button>
        </section>
      </PopoverContent>
    </Popover>
  );
}
