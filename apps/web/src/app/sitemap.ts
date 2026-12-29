import { LESSONS_FLAT } from "@/components/site/course";
import type { MetadataRoute } from "next";
import { PAGES } from "@/components/site/pages";
import { KITS } from "@/lib/kit-data";

const SITE = "https://moonlightc.netlify.app";

/** The public pages, for search engines. The app itself (/app) is not listed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [...PAGES.map(([path]) => path), "/learn", ...LESSONS_FLAT.map((l) => `/course/${l.slug}`), "/questions", "/kits", ...KITS.map((k) => `/kits/${k.id}`), "/class", "/news", "/privacy", "/terms"].map((path) => ({ url: SITE + (path === "/" ? "" : path) }));
}
