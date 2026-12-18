import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SITE_VIEWPORT } from "@/components/site/chrome";
import { DocPage } from "@/components/site/doc-page";
import { serverSupabase, accountsEnabled } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sorry to see you go · MoonlightC", robots: { index: false } };
export const viewport = SITE_VIEWPORT;
// Reads ?sent= per request, so it can't be prerendered.
export const instant = false;

const REASONS: [string, string][] = [
  ["slow", "Too slow"],
  ["confusing", "Hard to figure out"],
  ["missing", "Missing something I need"],
  ["bugs", "Too many bugs"],
  ["other-app", "I use another app"],
  ["not-needed", "I don't need it anymore"],
  ["other", "Something else"],
];

async function send(form: FormData) {
  "use server";
  const reason = String(form.get("reason") ?? "");
  if (accountsEnabled && REASONS.some(([id]) => id === reason)) {
    const sb = await serverSupabase();
    await sb.rpc("log_feedback", { reason, note: String(form.get("note") ?? "").slice(0, 1000) });
  }
  redirect("/goodbye?sent=1");
}

// The uninstaller opens this page. One question, one optional note, no account needed.
export default async function Goodbye({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const sent = (await searchParams).sent === "1";
  return (
    <DocPage title={sent ? "Thanks for telling us" : "Sorry to see you go"}>
      {sent ? (
        <p>We read every answer. Your note shows us what to fix first.</p>
      ) : (
        <>
          <p>MoonlightC is off your PC. Your chats and settings stay in AppData\Roaming\MoonlightC. Reinstall and they come back. Delete the folder to remove them.</p>
          <p>One question before you go: what made you leave?</p>
          <form action={send} className="not-prose grid gap-3">
            <fieldset className="grid gap-2">
              <legend className="mb-1 font-medium">Main reason</legend>
              {REASONS.map(([id, label]) => (
                <label key={id} className="flex items-center gap-2">
                  <input type="radio" name="reason" value={id} required className="accent-current" /> {label}
                </label>
              ))}
            </fieldset>
            <label className="grid gap-1">
              <span className="font-medium">Anything else? (optional)</span>
              <textarea name="note" rows={4} maxLength={1000} className="rounded-md border bg-transparent p-2" placeholder="What should we fix?" />
            </label>
            <button type="submit" className="justify-self-start rounded-md border px-4 py-2 font-medium hover:bg-muted">
              Send
            </button>
            <p className="text-sm opacity-70">We keep your answer and note. No name, no email.</p>
          </form>
        </>
      )}
    </DocPage>
  );
}
