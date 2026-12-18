import type { Metadata } from "next";
import { SITE_VIEWPORT } from "@/components/site/chrome";
import { DocPage } from "@/components/site/doc-page";
import { WHATS_NEW } from "@/lib/whats-new";

export const metadata: Metadata = { title: "What's new · MoonlightC", description: "Every MoonlightC update in plain words, newest first." };
export const viewport = SITE_VIEWPORT;

export default function News() {
  return (
    <DocPage title="What's new">
      <p>Every update, newest first. The desktop app updates by itself.</p>
      {WHATS_NEW.map((r) => (
        <article key={r.version} id={`v${r.version}`} aria-labelledby={`h${r.version}`}>
          <h2 id={`h${r.version}`}>{r.title ?? `Version ${r.version}`}</h2>
          <p className="text-sm">
            <time>{r.date}</time>, version {r.version}
          </p>
          <ul>
            {r.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </article>
      ))}
    </DocPage>
  );
}
