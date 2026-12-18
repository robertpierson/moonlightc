"use client";

import { getProvider } from "@moonc/core";
import { ExternalLink, KeyRound, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { track } from "@/lib/analytics";
import { FREE } from "@/lib/free-models";
import { updateNow, type SavedConnection } from "@/lib/store";
import { fetchModels, OpenRouterSignIn } from "./keys-dialog";

// For browsers that can't run the built-in AI: three short steps to a free Google key, right on the first screen,
// instead of two buttons that lead into a long settings window. Google's free plan needs no card.
export function FreeKeyStart({ onOpenKeys, onConnected, connectedNote = "Google connected. You're chatting free." }: { onOpenKeys: () => void; onConnected: () => void; connectedNote?: string }) {
  const google = getProvider("google");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    const apiKey = key.trim();
    if (!apiKey) return setError("Paste the key from Google in the box first.");
    setBusy(true);
    setError("");
    try {
      const models = await fetchModels({ providerId: "google", apiKey });
      const conn: SavedConnection = { id: crypto.randomUUID(), providerId: "google", apiKey, label: google.name, models, addedAt: Date.now() };
      // Free sends each message to Google's free models and moves on to the next one when one is at its limit.
      onConnected();
      updateNow((s) => ({ ...s, connections: [...s.connections, conn], lastModel: FREE }));
      setKey("");
      track("provider.connected", { provider: "google" });
      toast.success(connectedNote);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* A phone held sideways has no room for the steps: the two ways in, as before. */}
      <div className="hidden flex-wrap justify-center gap-2 [@media(max-height:560px)]:flex">
        <Button onClick={onOpenKeys}>
          <KeyRound /> Connect a model
        </Button>
        <OpenRouterSignIn compact />
      </div>
    <section aria-label="Get a free AI" className="grid w-full max-w-md gap-3 rounded-2xl border bg-card p-4 text-left text-sm [@media(max-height:560px)]:hidden">
      <h3 className="text-base font-semibold">Get a free AI in about a minute</h3>
      <ol className="grid list-decimal gap-2 pl-5">
        <li>
          <a
            href={google.keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
          >
            Open Google AI Studio <ExternalLink className="size-3.5" />
          </a>{" "}
          and sign in with any Google account. No card needed.
        </li>
        <li>Click Create API key, then copy the key.</li>
        <li>
          Paste it here.
          <form onSubmit={connect} className="mt-2 flex gap-2">
            <Input
              aria-label="Google key"
              placeholder="Paste your Google key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : null} Connect
            </Button>
          </form>
        </li>
      </ol>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">The key is saved in this browser. MoonlightC passes each message on to Google and doesn&apos;t keep it.</p>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <span className="text-xs text-muted-foreground">Other companies or your own server:</span>
        <Button type="button" variant="outline" size="sm" onClick={onOpenKeys}>
          <KeyRound /> Connect a model
        </Button>
        <OpenRouterSignIn compact />
      </div>
    </section>
    </>
  );
}
