"use client";

import { ExternalLink } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { desktop } from "@/lib/desktop";
import { SITE_URL } from "@/lib/site";
import { WHATS_NEW } from "@/lib/whats-new";

// The same repository lib/releases.ts reads (that file runs on the server only, so it isn't imported here).
const GITHUB = "https://github.com/robertpierson/stjarna";
const LINKS = [
  { label: "Website", href: `${SITE_URL}/` },
  { label: "Source code on GitHub", href: GITHUB },
  { label: "Report a problem or ask for a feature", href: `${GITHUB}/issues` },
  { label: "Download for Windows, Mac and Linux", href: `${SITE_URL}/download/` },
];
const BUILT_WITH = ["Electron", "Next.js", "React", "the AI SDK", "llama.cpp", "Tailwind CSS", "Lucide icons"];

/** What this copy of Stjarna is: version and build, where to find the project, and what it's built on (issue #195). */
export function About({ onWhatsNew }: { onWhatsNew: () => void }) {
  const d = desktop();
  const platform = d?.platform === "darwin" ? "Mac" : d?.platform === "win32" ? "Windows" : d ? "Linux" : undefined;
  const build = process.env.NEXT_PUBLIC_BUILD_ID?.slice(0, 7);
  const latest = WHATS_NEW[0];
  return (
    <section aria-labelledby="about-h" className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-6">
      <div className="flex items-center gap-4">
        <Logo className="size-14" />
        <div>
          <h2 id="about-h" className="text-xl font-semibold">
            Stjarna
          </h2>
          <p className="text-sm text-muted-foreground">Every AI in one place, with your own keys.</p>
        </div>
      </div>

      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Version</dt>
        <dd data-testid="about-version">{d ? `${d.version} for ${platform} (${d.arch})` : "The web app, always the newest version"}</dd>
        {build && (
          <>
            <dt className="text-muted-foreground">Build</dt>
            <dd className="font-mono">{build}</dd>
          </>
        )}
        {latest && (
          <>
            <dt className="text-muted-foreground">Latest changes</dt>
            <dd>
              {latest.version}, {latest.date}.{" "}
              <button className="text-link underline underline-offset-4" onClick={onWhatsNew}>
                See what&apos;s new
              </button>
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">License</dt>
        <dd>
          Open source under the{" "}
          <a className="text-link underline underline-offset-4" href={`${GITHUB}/blob/main/LICENSE`} target="_blank" rel="noreferrer">
            MIT License
          </a>
        </dd>
      </dl>

      <div className="grid gap-2">
        <h3 className="font-medium">Links</h3>
        <ul className="grid gap-1.5 text-sm">
          {LINKS.map((l) => (
            <li key={l.href}>
              <a className="inline-flex items-center gap-1 text-link underline underline-offset-4" href={l.href} target="_blank" rel="noreferrer">
                {l.label} <ExternalLink className="size-3" />
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid gap-2">
        <h3 className="font-medium">Built with</h3>
        <p className="text-sm text-muted-foreground">
          Stjarna stands on open source work: {BUILT_WITH.slice(0, -1).join(", ")} and {BUILT_WITH.at(-1)}. Each keeps its own license
          {d ? ", and the desktop app includes Chromium's licenses in its install folder" : ""}.
        </p>
      </div>
    </section>
  );
}
