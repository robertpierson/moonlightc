"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/analytics";
import { noteSource } from "@/lib/first-message";

/**
 * Counts one visit per page per browser tab session, with where the visitor came from: a ?ref= tag on the link
 * (like ?ref=hn), else the referring site's name. No cookies; nothing about the person.
 */
export function VisitPing() {
  const path = usePathname();
  useEffect(() => {
    noteSource();
    const page = path.toLowerCase();
    const key = `moonc:visit:${page}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    const tag = new URLSearchParams(location.search).get("ref") ?? new URLSearchParams(location.search).get("utm_source");
    let source = tag ?? "";
    if (!source && document.referrer) {
      try {
        const host = new URL(document.referrer).hostname.replace(/^www\./, "");
        source = host === location.hostname ? "" : host;
      } catch {}
    }
    track("site.visit", { page: page.slice(0, 60), source: source.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40) || "direct" });
  }, [path]);
  return null;
}
