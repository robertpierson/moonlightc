"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { accountsEnabled, supabase, useUser } from "@/lib/supabase/client";

/**
 * The last step before deleting everything: your password and two-step code when your account has them,
 * otherwise typing DELETE. Stops a child, a stranger at your desk or a misclick from wiping the device.
 */
export function ConfirmWipe({ onConfirmed, onCancel }: { onConfirmed: () => void; onCancel: () => void }) {
  const user = useUser();
  const hasPassword = !!user?.email && !!user.identities?.some((i) => i.provider === "email");
  const [factorId, setFactorId] = useState<string | null>();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!accountsEnabled || !user) return;
    supabase()
      .auth.mfa.listFactors()
      .then(({ data }) => setFactorId(data?.totp.find((f) => f.status === "verified")?.id ?? null), () => setFactorId(null));
  }, [user]);

  const strong = accountsEnabled && !!user && (hasPassword || !!factorId);
  if (accountsEnabled && user && factorId === undefined) return <Loader2 className="size-4 animate-spin" aria-label="Checking your account" />;
  const ready = strong ? (!hasPassword || password) && (!factorId || code.trim().length === 6) : typed.trim() === "DELETE";

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError("");
    try {
      if (strong && hasPassword) {
        const { error: bad } = await supabase().auth.signInWithPassword({ email: user!.email!, password });
        if (bad) throw new Error("Wrong password.");
      }
      if (strong && factorId) {
        const { error: bad } = await supabase().auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
        if (bad) throw new Error("That code didn't match. Use the newest code from your authenticator app.");
      }
      onConfirmed();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={go} className="grid gap-3" aria-label="Confirm deleting everything">
      {strong ? (
        <>
          {hasPassword && <Input type="password" aria-label="Your password" placeholder="Your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          {factorId && <Input aria-label="6-digit code" placeholder="6-digit code from your authenticator" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />}
        </>
      ) : (
        <label className="grid gap-1 text-sm">
          Type DELETE to confirm
          <Input aria-label="Type DELETE to confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="destructive" disabled={!ready || busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Trash2 />} Delete everything
        </Button>
      </div>
    </form>
  );
}
