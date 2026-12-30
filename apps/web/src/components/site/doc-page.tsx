import { SitePage } from "./chrome";

export function DocPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <SitePage>
      <div className="prose-site mx-auto w-full max-w-3xl px-4 sm:px-6">
        <h1 className="pt-16 text-[clamp(2.6rem,7vw,4rem)] leading-none">{title}</h1>
        {updated && <p>Last updated {updated}.</p>}
        {children}
      </div>
    </SitePage>
  );
}
