import { connection } from "next/server";
import { configured, originOf } from "@/lib/oauth";

const SITE = "https://moonlightc.vercel.app";

// Which sign-in connectors can be offered, and which server each sign-in starts on. The desktop app signs in to Google
// by itself. The others need a secret it doesn't have, so they run through the website. Both come back via a
// moonlightc:// link.
export async function GET(req: Request) {
  await connection();
  const base = process.env.MOONC_DESKTOP === "1" ? originOf(req) : "";
  const here = configured().map((p) => ({ id: p.id, name: p.name, base }));
  if (!base) return Response.json({ providers: here });
  const site: { providers?: { id: string; name: string }[] } = await fetch(`${SITE}/api/oauth/providers`, { signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}));
  return Response.json({ providers: [...here, ...(site.providers ?? []).filter((p) => !here.some((h) => h.id === p.id)).map((p) => ({ ...p, base: SITE }))] });
}
