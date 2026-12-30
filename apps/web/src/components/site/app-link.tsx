import Link from "next/link";
import type { ComponentProps } from "react";

/** The website as plain files on GitHub Pages (.github/workflows/site.yml). The web app itself isn't there. */
export const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === "1";
/** Put before the address of a file in public/ (Next adds it to links and imported pictures by itself). */
export const BASE = STATIC_SITE ? "/stjarna" : "";

/** A link that may open the web app. Where there is no web app it leads to the download instead. */
export function AppLink({ href = "/app", children, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href?: string }) {
  const away = STATIC_SITE && href.startsWith("/app");
  return (
    <Link prefetch={false} {...props} href={away ? "/download" : href}>
      {away ? "Get the app" : children}
    </Link>
  );
}
