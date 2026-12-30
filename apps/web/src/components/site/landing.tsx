import Image from "next/image";
import Link from "next/link";
import { allPosts } from "@/lib/blog";
import { SITE_URL } from "@/lib/site";
import { AppLink, STATIC_SITE } from "./app-link";
import { BRANDS, BrandMark } from "./brands";
import { Cta, SitePage } from "./chrome";
import { DemoVideo } from "./demo-video";
import { JsonLd } from "./json-ld";
import { SHOTS } from "./media";
import { COMPANIES } from "./pages";
import { PostList } from "./post-list";
import { QUESTIONS, Questions } from "./questions";

/** What the app does, each with a picture of the real screen and the part of Features that explains it. */
const PARTS = [
  { shot: "models", id: "models", title: "One menu for every model", body: "Claude, GPT, Gemini and more, from your own keys. Switch in the middle of a chat and keep going." },
  { shot: "orbit", id: "orbit", title: "Hand over a job", body: "Text Orbit what you need. The best of your models takes it, now or every Monday at 8." },
  { shot: "folder", id: "code", title: "Build real software", body: "Claude Code works in your own folder. You read every change and commit what you like." },
  { shot: "plugins", id: "plugins", title: "Add what you need", body: "Plugins, slash commands and connectors, including the ones made for Claude." },
] as const;

export function Landing() {
  return (
    <SitePage>
      <JsonLd
        data={{
          "@type": "SoftwareApplication",
          name: "Stjarna",
          url: `${SITE_URL}/`,
          description: "Every AI in one app: chat, code and scheduled jobs with Claude, GPT, Gemini and open models on your own PC.",
          applicationCategory: "ProductivityApplication",
          operatingSystem: "Windows, macOS, Linux",
          downloadUrl: `${SITE_URL}/download/`,
          image: `${SITE_URL}/icons/icon-512.png`,
          isAccessibleForFree: true,
          license: "https://opensource.org/license/mit",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }}
      />
      {/* The band ends behind the film, so the film sits half on it. */}
      <section className="relative px-4 pt-14 sm:px-6 sm:pt-20">
        <div aria-hidden className="band absolute inset-x-0 top-0 bottom-[9rem] sm:bottom-[16rem]" />
        <div className="relative mx-auto max-w-6xl text-center">
          <h1 className="text-[clamp(3.25rem,9.5vw,7rem)] leading-[0.95]">
            Every AI,
            <br />
            in one app.
          </h1>
          <p className="mx-auto mt-6 max-w-[42ch] text-lg text-[var(--mist)] sm:text-xl">
            Chat, code and hand off jobs with Claude, GPT, Gemini and more. Or run open models on your own PC. Free and open source.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/download" className="btn-primary px-7 py-3.5 text-lg">
              Download free
            </Link>
            {STATIC_SITE ? (
              <Link href="/features" className="btn-plain px-7 py-3.5 text-lg">
                See what it does
              </Link>
            ) : (
              <AppLink className="btn-plain px-7 py-3.5 text-lg">Open web app</AppLink>
            )}
          </div>
          <p className="mt-4 text-[var(--faint)]">For Windows, Mac and Linux. No account needed.</p>
          <DemoVideo className="mt-12 sm:mt-16" />
        </div>
      </section>

      <section aria-label="Works with" className="edge-fade overflow-hidden pt-20">
        <div className="marquee flex w-max text-[1.65rem] font-semibold tracking-[-0.03em] whitespace-nowrap text-[#7480a6]">
          {[0, 1].map((copy) => (
            <div key={copy} aria-hidden={copy === 1} className="flex gap-14 pr-14">
              {BRANDS.map(([icon, name]) => (
                <span key={icon} className="flex items-center gap-3">
                  <BrandMark icon={icon} />
                  {name}
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="parts" className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h2 id="parts" className="max-w-[14ch] text-[clamp(2.3rem,5.5vw,4rem)] leading-[1.02]">
            More than a chat box.
          </h2>
          <Link href="/features" className="link pb-1 text-lg">
            See every feature
          </Link>
        </div>
        <div className="mt-12 grid gap-x-6 gap-y-14 sm:grid-cols-2">
          {PARTS.map(({ shot, id, title, body }) => (
            <Link key={id} href={`/features#${id}`} className="group block">
              <Image src={SHOTS[shot]} alt={`Stjarna: ${title}`} sizes="(min-width: 1152px) 34rem, (min-width: 640px) 46vw, 92vw" className="frame h-auto w-full" />
              <h3 className="mt-5 text-2xl group-hover:underline group-hover:decoration-2 group-hover:underline-offset-4">{title}</h3>
              <p className="mt-2 max-w-[48ch] text-lg text-[var(--mist)]">{body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="deal" className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
        <h2 id="deal" className="max-w-[20ch] text-[clamp(2.3rem,5.5vw,4rem)] leading-[1.02]">
          Your keys. Your PC. No subscription to us.
        </h2>
        <dl className="mt-12 grid gap-10 border-t border-[var(--line)] pt-10 md:grid-cols-3">
          {[
            [`${COMPANIES.length} AI companies`, "Add a key from any of them. Models are listed live, so new ones appear on their own. Many have free plans."],
            ["No markup", "You pay the AI company directly, at its prices. We don't resell AI and we don't take a cut."],
            ["MIT license", "Read every line on GitHub, change it, or build your own copy."],
          ].map(([t, d]) => (
            <div key={t}>
              <dt className="text-2xl font-semibold tracking-tight">{t}</dt>
              <dd className="mt-2 text-lg text-[var(--mist)]">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="posts" className="mx-auto max-w-6xl px-4 pt-28 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="posts" className="text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.05]">
            Guides
          </h2>
          <Link href="/blog" className="link pb-1 text-lg">
            Read the blog
          </Link>
        </div>
        <PostList posts={allPosts().slice(0, 3)} />
      </section>

      <Questions items={QUESTIONS.basics} />

      <Cta title="Ask your first question in a minute." body="Install it, add a free key, and start. No account and no card.">
        <Link href="/download" className="btn-primary px-7 py-3.5 text-lg">
          Download free
        </Link>
      </Cta>
    </SitePage>
  );
}
