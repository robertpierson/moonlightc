"use client";

import { EFFORTS, readEffort } from "@moonc/core";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SlideBar } from "@/components/ui/slide-bar";
import { update, useStore } from "@/lib/store";

/** How hard the AI thinks: the same six levels for every model (packages/core/src/thinking.ts turns them into each one's own setting). */
export function ThinkingSelect() {
  const chosen = readEffort(useStore((s) => s.thinking));
  const at = EFFORTS.findIndex((e) => e.id === chosen);
  const now = EFFORTS[at];
  const set = (i?: number) => update((s) => ({ ...s, thinking: i === undefined ? undefined : EFFORTS[i].id }));
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2 font-normal" aria-label={`Effort: ${now?.name ?? "Auto"}`}>
          <span aria-hidden className="flex h-3 items-end gap-0.5">
            {EFFORTS.map((e, i) => (
              <span key={e.id} className={`w-0.5 rounded-full ${i <= at ? "bg-current" : "bg-current/25"}`} style={{ height: `${35 + i * 13}%` }} />
            ))}
          </span>
          {now?.name ?? "Effort"}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-80 gap-3 rounded-2xl p-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-lg font-medium">{now?.name ?? "Auto"}</p>
          {now && (
            <button type="button" onClick={() => set()} className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Back to auto
            </button>
          )}
        </div>
        <SlideBar label="Effort" stops max={EFFORTS.length - 1} value={now ? at : 2} muted={!now} shown={now?.name ?? "Auto"} onChange={set} />
        <p className="text-muted-foreground">{now?.hint ?? "The model decides how long to think."}</p>
      </PopoverContent>
    </Popover>
  );
}
