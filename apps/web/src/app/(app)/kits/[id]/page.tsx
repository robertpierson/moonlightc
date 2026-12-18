import type { Metadata } from "next";
import { Suspense } from "react";
import { readyKit, SHARED_ID } from "@/lib/kit-data";
import { KitView } from "./kit-view";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Link previews show the kit's name and what it does. Ready-made kits can be found in search; shared ones can't.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const ready = readyKit(id);
  let name = ready?.name ?? "Study kit";
  let about = ready?.about ?? "";
  if (!ready && URL && KEY && SHARED_ID.test(id)) {
    const r = await fetch(`${URL}/rest/v1/rpc/get_shared_kit`, { method: "POST", headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: JSON.stringify({ p_kit: id }) }).catch(() => undefined);
    const d = r?.ok ? ((await r.json()) as { name?: string; about?: string } | null) : null;
    if (d?.name) name = d.name;
    if (d?.about) about = d.about;
  }
  const description = `${about ? `${about} ` : ""}A study kit for MoonlightC. Open it free, no account.`;
  return { title: `${name} · Study kit · MoonlightC`, description, openGraph: { title: name, description, siteName: "MoonlightC" }, robots: ready ? undefined : { index: false, follow: false } };
}

export default function Page() {
  return (
    <Suspense>
      <KitView />
    </Suspense>
  );
}
