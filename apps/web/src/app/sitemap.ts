import type { MetadataRoute } from "next";
import { KITS } from "@/lib/kit-data";

const SITE = "https://moonlightc.vercel.app";

/** Pages only the web app has. The website lists its own (scripts/site/finish.mjs), at the address search engines should use. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/kits", ...KITS.map((k) => `/kits/${k.id}`), "/class"].map((path) => ({ url: SITE + path }));
}
