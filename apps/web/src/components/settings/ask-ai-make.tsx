"use client";

import { Loader2, WandSparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askModel, pickModel } from "@/lib/ask";

/** Pulls the first {...} out of a reply (models like to wrap JSON in prose or code fences). */
export function firstJson(text: string): Record<string, unknown> | undefined {
  const m = text.match(/\{[\s\S]*\}/);
  try {
    return m ? (JSON.parse(m[0]) as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** "Describe it and the AI fills in the form": asks your last-used model for JSON with the given fields. */
export function AskAiToMake({ what, fields, onMade }: { what: string; fields: string; onMade: (made: Record<string, unknown>) => void }) {
  const [idea, setIdea] = useState("");
  const [busy, setBusy] = useState(false);
  const model = pickModel();
  if (!model) return null;
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) return;
    setBusy(true);
    try {
      const reply = await askModel(model, [{ role: "user", text: `Make a ${what} for a chat app from this description: "${idea.trim()}".\nReply with only JSON: ${fields}` }], `make-${Date.now()}`, AbortSignal.timeout(90_000));
      const made = firstJson(reply);
      if (!made) throw new Error("The model didn't send back something usable. Try again or describe it differently.");
      onMade(made);
      setIdea("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={go} className="flex flex-wrap gap-2" aria-label={`Ask AI to make a ${what}`}>
      <Input aria-label={`Describe the ${what}`} placeholder={`Describe a ${what} and ${model.name} fills it in`} value={idea} onChange={(e) => setIdea(e.target.value)} className="min-w-0 flex-1" />
      <Button type="submit" variant="outline" disabled={busy || !idea.trim()}>
        {busy ? <Loader2 className="animate-spin" /> : <WandSparkles />} Make it
      </Button>
    </form>
  );
}
