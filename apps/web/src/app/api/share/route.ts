import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";

// Share one question and answer at a link, signed in or not. The browser sends a random id of its own (for the rate
// limit) and a secret token it keeps (to delete the link later). Only the text is stored.

const ID = /^[A-Za-z0-9_-]{16,40}$/;
const randomId = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");

export async function POST(req: Request) {
  if (!accountsEnabled) return Response.json({ error: "Sharing isn't set up on this server." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const question = str(b.question).trim();
  const answer = str(b.answer).trim();
  const title = str(b.title).trim().slice(0, 200);
  const browser = str(b.browser);
  const token = str(b.token);
  if (!answer || !ID.test(browser) || token.length < 16 || token.length > 100) return Response.json({ error: "Nothing to share." }, { status: 400 });
  if (question.length > 4000 || answer.length > 40000) return Response.json({ error: "This answer is too long to share." }, { status: 413 });
  const id = randomId();
  const sb = await serverSupabase();
  const { error } = await sb.rpc("share_answer", { p_share: id, p_title: title, p_question: question, p_answer: answer, p_browser: browser, p_token: token });
  if (error) {
    if (/slow down/.test(error.message)) return Response.json({ error: "You've shared a lot in the last hour. Try again a bit later." }, { status: 429 });
    if (/busy/.test(error.message)) return Response.json({ error: "Sharing is busy right now. Try again in a minute." }, { status: 503 });
    if (/too long/.test(error.message)) return Response.json({ error: "This answer is too long to share." }, { status: 413 });
    return Response.json({ error: "Couldn't make the link. Try again." }, { status: 500 });
  }
  return Response.json({ id });
}

/** Whether this server can make share links (the app hides the Share button when it can't). */
export function GET() {
  return Response.json({ on: accountsEnabled });
}
