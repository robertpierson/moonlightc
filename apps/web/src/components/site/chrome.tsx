import type { Viewport } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { REPO } from "@/lib/releases";
import { AppLink, STATIC_SITE } from "./app-link";
import { MenuButton, NavLinks } from "./nav";
import { PAGES } from "./pages";
import "./site.css";

/** Marketing pages are always light, so the browser bar matches. */
export const SITE_VIEWPORT: Viewport = { themeColor: "#eceffb" };

export function SiteHeader() {
  return (
    <header className="site-header sticky top-0 z-50">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-9 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-[19px] font-semibold tracking-tight">
          <Logo className="size-7" />
          Stjarna
        </Link>
        <NavLinks />
        <div className="ml-auto flex items-center gap-1.5">
          {!STATIC_SITE && <AppLink className="btn-plain hidden px-4 py-2 text-[15px] sm:inline-flex">Open web app</AppLink>}
          <Link href="/download" className="btn-primary px-5 py-2 text-[15px]">
            Get Stjarna
          </Link>
          <MenuButton />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-28 border-t border-[var(--line)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 text-[var(--mist)] sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <span className="flex items-center gap-2 text-lg font-semibold text-[var(--ink)]">
            <Logo className="size-6" />
            Stjarna
          </span>
          <p className="mt-3 max-w-[34ch]">Every AI in one app, with your own keys. Free and open source under the MIT license.</p>
        </div>
        <nav aria-label="Footer" className="grid content-start gap-2.5">
          {PAGES.map(([href, label]) => (
            <Link key={href} href={href} className="w-fit hover:text-[var(--ink)]">
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="More" className="grid content-start gap-2.5">
          <a href={`https://github.com/${REPO}`} className="w-fit hover:text-[var(--ink)]">
            Source code
          </a>
          <a href={`https://github.com/${REPO}/releases`} className="w-fit hover:text-[var(--ink)]">
            Every release
          </a>
          <Link href="/privacy" className="w-fit hover:text-[var(--ink)]">
            Privacy
          </Link>
          <Link href="/terms" className="w-fit hover:text-[var(--ink)]">
            Terms
          </Link>
        </nav>
      </div>
    </footer>
  );
}

/** The top of every page but home: a big title on the pastel band. */
export function PageHero({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <section className="band pt-14 pb-16 sm:pt-20 sm:pb-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h1 className="max-w-[16ch] text-[clamp(2.75rem,7vw,5rem)] leading-[1.02]">{title}</h1>
        <p className="mt-5 max-w-[52ch] text-lg text-[var(--mist)] sm:text-xl">{body}</p>
        {children && <div className="mt-8 flex flex-wrap items-center gap-3">{children}</div>}
      </div>
    </section>
  );
}

/** The closing band on every page. */
export function Cta({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <section className="px-3 pt-28 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 rounded-[2rem] bg-[var(--peach)] px-6 py-14 sm:px-14 sm:py-20 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="max-w-[18ch] text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.05]">{title}</h2>
          <p className="mt-4 max-w-[46ch] text-lg text-[var(--mist)]">{body}</p>
        </div>
        <div className="flex flex-wrap gap-3">{children}</div>
      </div>
    </section>
  );
}

export function SitePage({ children }: { children: React.ReactNode }) {
  return (
    <div className="site relative flex min-h-dvh flex-col overflow-x-clip">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
