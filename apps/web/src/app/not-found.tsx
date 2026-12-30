import Link from "next/link";
import { SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { SiteLight } from "@/components/site/site-light";

export const viewport = SITE_VIEWPORT;
export const metadata = { title: "Page not found · Stjarna" };

/** Any address that doesn't exist: say so plainly and offer the two places people usually want. */
export default function NotFound() {
  return (
    <SitePage>
      <SiteLight />
      <section className="band flex min-h-[70svh] flex-col items-start justify-center">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <h1 className="text-[clamp(2.75rem,7vw,5rem)] leading-[1.02]">This page isn&apos;t here.</h1>
          <p className="mt-5 max-w-[44ch] text-lg text-[var(--mist)] sm:text-xl">The link may be old or mistyped.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/" className="btn-primary px-7 py-3.5 text-lg">
              Go to the home page
            </Link>
            <Link href="/blog" className="btn-plain px-7 py-3.5 text-lg">
              Read the blog
            </Link>
          </div>
        </div>
      </section>
    </SitePage>
  );
}
