"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { PAGES } from "./pages";

/** "/blog" is current on a post too. The plain-files site ends every address with a slash. */
const isOn = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function NavLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-7 text-[15px] md:flex">
      {PAGES.map(([href, label]) => (
        <Link key={href} href={href} aria-current={isOn(path, href) ? "page" : undefined} className="nav-link">
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Phones and small windows: the same links in a drop-down. Closes when you pick a page, click outside or press Escape. */
export function MenuButton() {
  const path = usePathname();
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    ref.current?.removeAttribute("open");
  }, [path]);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (d?.open && (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node))) d.removeAttribute("open");
    };
    addEventListener("pointerdown", close);
    addEventListener("keydown", close);
    return () => {
      removeEventListener("pointerdown", close);
      removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={ref} className="menu relative md:hidden">
      <summary className="grid size-11 cursor-pointer list-none place-items-center rounded-full" aria-label="Menu">
        <svg viewBox="0 0 20 20" className="size-6" aria-hidden>
          <path d="M3 7h14M3 13h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </summary>
      <nav aria-label="Pages" className="menu-panel absolute top-13 right-0 grid w-56 rounded-2xl bg-[var(--raised)] p-2 shadow-xl ring-1 ring-[var(--line)]">
        {PAGES.map(([href, label]) => (
          <Link key={href} href={href} aria-current={isOn(path, href) ? "page" : undefined} className="nav-link rounded-xl px-4 py-3 text-[17px]">
            {label}
          </Link>
        ))}
      </nav>
    </details>
  );
}
