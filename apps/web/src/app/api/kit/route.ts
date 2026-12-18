import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";

// Share a study kit (a name and its instructions) at a link, signed in or not. Like shared answers: the browser sends
// a random id of its own (for the rate limit) and a secret token it keeps (to delete the link later).

const ID = /^[A-Za-z0-9_-]{16,40}$/;
const randomId = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");

export async function POST(req: Request) {
  if (!accountsEnabled) return Response.json({ error: "Sharing isn't set up on this server." }, { status: 503 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const name = str(b.name).replace(/\s+/g, " ").trim().slice(0, 60);
  const about = str(b.about).trim().slice(0, 200);
  const instructions = str(b.instructions).trim();
  const temperature = typeof b.temperature === "number" && b.temperature >= 0 && b.temperature <= 2 ? b.temperature : null;
  const browser = str(b.browser);
  const token = str(b.token);
  if (!ID.test(browser) || token.length < 16 || token.length > 100 || !name || !instructions) return Response.json({ error: "Give the kit a name and instructions." }, { status: 400 });
  if (instructions.length > 8000) return Response.json({ error: "These instructions are too long to share (8,000 characters at most)." }, { status: 413 });
  const id = randomId();
  const sb = await serverSupabase();
  const { error } = await sb.rpc("share_kit", { p_kit: id, p_name: name, p_about: about, p_instructions: instructions, p_temperature: temperature, p_browser: browser, p_token: token });
  if (error) {
    if (/slow down/.test(error.message)) return Response.json({ error: "You've shared a lot in the last hour. Try again a bit later." }, { status: 429 });
    if (/busy/.test(error.message)) return Response.json({ error: "Sharing is busy right now. Try again in a minute." }, { status: 503 });
    if (/too long/.test(error.message)) return Response.json({ error: "These instructions are too long to share." }, { status: 413 });
    return Response.json({ error: "Couldn't make the link. Try again." }, { status: 500 });
  }
  return Response.json({ id });
}
