import type { Metadata } from "next";
import { Suspense } from "react";
import { SHARED_ID } from "@/lib/kit-data";
import { ClassView } from "./class-view";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Link previews show the class name. Class links are never listed in search.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  let name = "Your class";
  if (URL && KEY && SHARED_ID.test(id)) {
    const r = await fetch(`${URL}/rest/v1/rpc/get_shared_class`, { method: "POST", headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: JSON.stringify({ p_class: id }) }).catch(() => undefined);
    const d = r?.ok ? ((await r.json()) as { name?: string } | null) : null;
    if (d?.name) name = d.name;
  }
  const description = "Study kits picked for your class. Open one in MoonlightC, free, no account.";
  return { title: `${name} · MoonlightC`, description, openGraph: { title: name, description, siteName: "MoonlightC" }, robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <Suspense>
      <ClassView />
    </Suspense>
  );
}
