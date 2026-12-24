import { cookies } from "next/headers";
import { accountsEnabled, serverSupabase } from "@/lib/supabase/server";

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

/**
 * The sign-in, for the Chrome side panel. A page in the extension's frame can't read document.cookie, though the browser
 * still sends the cookies, so this hands them to MoonlightC's own page (which reads the same cookies in a normal tab).
 * Renewing happens here too, so the panel and your open tabs always share one sign-in.
 */
export async function GET(req: Request) {
  // Browsers set this header themselves; other sites and other extensions can't fake it.
  if (req.headers.get("sec-fetch-site") !== "same-origin") return json({ error: "Requests must come from MoonlightC itself." }, 403);
  if (!accountsEnabled) return json({ cookies: [] });
  const sb = await serverSupabase();
  const { data } = await sb.auth.getSession();
  if (data.session?.expires_at && data.session.expires_at * 1000 - Date.now() < 10 * 60_000) await sb.auth.refreshSession();
  const store = await cookies();
  return json({ cookies: store.getAll().filter((c) => c.name.startsWith("sb-") && c.value) });
}
