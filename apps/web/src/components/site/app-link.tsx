import Link from "next/link";
import type { ComponentProps } from "react";
import { BASE, STATIC_SITE } from "@/lib/site";

export { BASE, STATIC_SITE };

/** A link that may open the web app. Where there is no web app it leads to the download instead. */
export function AppLink({ href = "/app", children, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href?: string }) {
  const away = STATIC_SITE && href.startsWith("/app");
  return (
    <Link prefetch={false} {...props} href={away ? "/download" : href}>
      {away ? "Get the app" : children}
    </Link>
  );
}
