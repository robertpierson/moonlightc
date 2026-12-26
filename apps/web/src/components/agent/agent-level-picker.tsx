"use client";

import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type AgentLevel, LEVELS, levelName, setAgentLevel, setBypassAllowed, useAgentLevel, useBypassAllowed } from "@/lib/agent-level";
import { callExtension, hasExtension } from "@/lib/browser-ext";
import { desktop } from "@/lib/desktop";

const OFF = "bypass-off";

/** Asks the tab and PC gates for their own yes to Bypass (each shows its own window). Says which still ask. */
async function allowAtGates() {
  const pc = desktop()?.computer;
  const still: string[] = [];
  if (pc?.allowBypass && !(await pc.allowBypass().catch(() => false))) still.push("this PC");
  if (hasExtension()) {
    const tabs = await callExtension<{ levels?: boolean }>("levels", undefined, 3000).catch(() => undefined);
    if (tabs?.levels && !(await callExtension<boolean>("allowBypass", undefined, 130_000).catch(() => false))) still.push("your tabs");
  }
  if (still.length) toast(`Bypass is on, but ${still.join(" and ")} will still ask until you allow it there.`);
}

async function offAtGates() {
  await desktop()?.computer.bypassOff?.().catch(() => {});
  if (hasExtension()) await callExtension("bypassOff", undefined, 3000).catch(() => {});
}

/** The permission level, always in view where the AI acts. Changing it applies from the next step, mid-job too. */
export function AgentLevelPicker({ className = "" }: { className?: string }) {
  const level = useAgentLevel();
  const allowed = useBypassAllowed();
  const [warn, setWarn] = useState(false);
  const pick = (v: string) => {
    if (v === OFF) {
      setBypassAllowed(false);
      void offAtGates();
      toast("Bypass is off. The AI asks before risky steps again.");
      return;
    }
    if (v === "bypass" && !allowed) return setWarn(true);
    setAgentLevel(v as AgentLevel);
  };
  return (
    <>
      <Select value={level} onValueChange={(v) => v && pick(v)}>
        <SelectTrigger
          size="sm"
          aria-label="Permission level"
          title="What the AI may do on its own when it acts in a tab or on this PC"
          className={`h-8 w-auto gap-1 ${level === "bypass" ? "border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300" : ""} ${className}`}
        >
          {level === "bypass" && <ShieldAlert className="size-4" />}
          <SelectValue>{levelName(level)}</SelectValue>
        </SelectTrigger>
        <SelectContent align="end" className="max-w-80">
          {LEVELS.map((l) => (
            <SelectItem key={l.id} value={l.id}>
              <span className="grid">
                <span>{l.name}</span>
                <span className="text-xs whitespace-normal text-muted-foreground">{l.id === "bypass" && !allowed ? "Off. Pick it to see the warning and turn it on." : l.line}</span>
              </span>
            </SelectItem>
          ))}
          {allowed && (
            <SelectItem value={OFF}>
              <span className="text-xs text-muted-foreground">Turn Bypass off</span>
            </SelectItem>
          )}
        </SelectContent>
      </Select>
      <Dialog open={warn} onOpenChange={setWarn}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Turn on Bypass?</DialogTitle>
            <DialogDescription>
              With Bypass, the AI clicks, types, opens apps, runs commands, sends, buys, deletes and installs without asking you first. Web pages and files can carry hidden instructions, and models with their refusals removed won&apos;t push back. Use it only for work you&apos;d be fine letting run on its own. The stop shortcut (Ctrl+Alt+Shift+M on this PC, Alt+Shift+M in Chrome) still works, and you can switch levels at any time.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setWarn(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                setWarn(false);
                setBypassAllowed(true);
                setAgentLevel("bypass");
                await allowAtGates();
              }}
            >
              Turn on Bypass
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
