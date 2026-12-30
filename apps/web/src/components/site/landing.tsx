import { AppLink, STATIC_SITE } from "@/components/site/app-link";
import Image from "next/image";
import Link from "next/link";
import { Arrival } from "./arrival";
import { AskBox } from "./ask-box";
import { Cta, SectionTitle, SiteFooter, SiteHeader, Statement, Words } from "./chrome";
import { Moon } from "./moon";
import { CountUp } from "./motion";
import { DemoVideo } from "./scenes";
import { BRANDS, BrandMark } from "./brands";
import { SHOTS } from "./media";
import { COMPANIES } from "./pages";
import { QUESTIONS, QuestionList } from "./questions";
import { LearnTeaser } from "./more-sections";
import { Places, Superpowers } from "./showcase";


const EVERYTHING = [
  { shot: "chat", title: "Chat", body: "Every model your keys unlock, in one conversation." },
  { shot: "effort", title: "Ultra", body: "One effort bar for every model. At the top, the AI checks its own work before it answers." },
  { shot: "orbit", title: "Orbit", body: "Give it a job. It goes to the best of your models, now or every Monday at 8." },
  { shot: "calendar", title: "A calendar that does the work", body: "Jobs and reminders on any day, on repeat, in any time zone." },
  { shot: "folder", title: "Your own project folder", body: "Claude Code edits your files. You read every change and commit it." },
  { shot: "code", title: "Apps that run", body: "Describe an app and use it right away, beside the chat." },
  { shot: "import", title: "Bring your chats", body: "Your ChatGPT and Claude history comes along, straight from the export." },
  { shot: "models", title: "One menu for every model", body: "Switch whenever you like, mid-chat." },
  { shot: "private", title: "Private chat", body: "A chat that's never saved anywhere." },
  { shot: "memory", title: "Memory you control", body: "Off until you turn it on. See and delete every fact." },
  { shot: "plugins", title: "Claude plugins", body: "Install skills, slash commands and connectors made for Claude." },
  { shot: "theme", title: "Make it yours", body: "Pastel themes, light or dark, and a clear glass window on your PC." },
];

/** Newest real features, newest first (keep in step with lib/whats-new.ts). */
const LATEST = [
  { date: "December 30, 2026", title: "Ultra", body: "Slide the effort bar all the way up. The AI drafts, checks its own work, then answers.", href: "/models", action: "See how models work" },
  { date: "December 30, 2026", title: "Your own project folder", body: "Point Claude Code at a folder. See your branch, read every change and commit from the chat.", href: "/code", action: "See Code" },
  { date: "December 30, 2026", title: "Orbit", body: "Hand over a job and it goes to the best of your models. Put it on the calendar and it repeats.", href: "/#powers", action: "See Orbit" },
];

export function Landing() {
  return (
    <div className="site relative min-h-dvh overflow-x-clip">
      <Arrival />
      <SiteHeader />
      <main className="relative">
        {/* Hero: the headline and buttons on a silver sky, then a moon wider than the screen rising below them. */}
        <section className="hero sky relative -mt-16 flex flex-col overflow-hidden pt-16">
          <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-4 pt-[clamp(2.5rem,9vh,6rem)] text-center sm:px-6">
            <h1 className="text-[clamp(3rem,8.2vw,6.25rem)] leading-[0.98]">
              <Words text={STATIC_SITE ? "Every AI," : "Free AI,"} />
              <br />
              <Words text={STATIC_SITE ? "in one app." : "in your browser."} start={2} />
            </h1>
            <p className="fade-up mt-6 max-w-[40ch] text-lg text-[var(--mist)] sm:text-xl" style={{ "--d": "0.6s" } as React.CSSProperties}>
              {STATIC_SITE
                ? "Chat, code and hand off jobs with Claude, GPT, Gemini and more. Start with a free key, or models on your own PC. Open source."
                : "Start chatting with no key and no account. When you want more, add a free Google or Groq key, or bring Claude and GPT. Open source."}
            </p>
            {/* No entrance animation here: the buttons are the one thing a visitor must see right away. */}
            <div className="hero-ctas mt-8 flex flex-wrap justify-center gap-3">
              <AppLink className="cta-web btn-primary px-7 py-3 text-base">Start chatting free</AppLink>
              {STATIC_SITE ? (
                <a href="#see" className="cta-download btn-silver px-7 py-3 text-base">
                  See it work
                </a>
              ) : (
                <Link href="/download" className="cta-download btn-silver px-7 py-3 text-base">
                  Download
                </Link>
              )}
            </div>
            <p className="mt-4 max-w-[46ch] text-sm text-[var(--faint)]">
              {STATIC_SITE
                ? "Free for Windows, Mac and Linux. No account needed."
                : "The no-key AI is small and runs on your computer's graphics chip. Where a device can't run it, the app shows the free keys instead."}
            </p>
          </div>
          <div
            aria-hidden
            className="hero-moon pointer-events-none relative -mt-[calc(160px-clamp(1.5rem,5vh,3.5rem))] min-h-[22rem] flex-1 [mask-image:linear-gradient(black_60%,transparent)]"
          >
            <div className="moon-in absolute inset-0">
              <Moon className="absolute inset-0 h-full w-full" />
            </div>
          </div>
        </section>

        <Statement text="One window for every AI you use. Your keys, your devices, your rules. No subscription, no markup, nothing hidden." />

        {/* The real app on film. The window grows to fill the screen as you scroll; the buttons jump to each part. */}
        <section aria-labelledby="see" className="scene night">
          <div className="scene-sticky flex flex-col items-center justify-center px-3 pt-16 sm:px-6">
            <div className="scene-title pointer-events-none absolute inset-x-0 top-[14vh] z-10 px-4 text-center">
              <h2 id="see" className="on-night text-[clamp(2.6rem,6.5vw,5rem)] leading-[1.0]">
                See it work.
              </h2>
              <p className="on-night-soft mx-auto mt-3 max-w-[40ch] text-lg">The real app, start to finish, in half a minute.</p>
            </div>
            <div className="w-[min(100%,72rem,calc((100svh-15rem)*1.6))]">
              <DemoVideo
                frameClassName="scene-grow rounded-[1.25rem] shadow-[0_50px_120px_-40px_rgb(14_22_40/0.6)] ring-1 ring-black/5"
                chipsClassName="scene-caption"
              />
              <p className="scene-caption mt-3 text-center text-xs">
                <span className="on-night-soft">
                  Filmed in the real app, with sample answers.
                </span>
              </p>
            </div>
          </div>
        </section>

        {!STATIC_SITE && (
        <section aria-labelledby="try" className="px-4 pt-32 text-center sm:px-6">
          <h2 id="try" className="text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.0]">
            Try it now.
          </h2>
          <p className="mx-auto mt-4 mb-10 max-w-[44ch] text-lg text-[var(--mist)]">
            Type a question. The app opens with it ready to send. Start free in your browser, or connect any model.
          </p>
          <AskBox />
        </section>
        )}

        {/* Giant names sliding past. */}
        <section aria-label="Works with" className="edge-fade overflow-hidden pt-28 pb-10">
          <p className="mb-6 text-center text-sm text-[var(--faint)]">Works with keys from</p>
          <div className="slide-x flex w-max gap-[0.4em] text-[clamp(3.5rem,11vw,9.5rem)] leading-none font-medium tracking-[-0.05em] whitespace-nowrap text-[var(--ink)]">
            {COMPANIES.map((c, i) => (
              <span key={c} className={i % 2 ? "text-[#7d88ad]" : ""}>
                {c}
                {i < COMPANIES.length - 1 && "."}
              </span>
            ))}
          </div>
          <div
            aria-hidden
            className="slide-x-rev mt-4 flex w-max gap-[0.9em] text-[clamp(1.8rem,5vw,4rem)] leading-none font-normal tracking-[-0.04em] whitespace-nowrap text-[#7d88ad]"
          >
            {[...BRANDS, ...BRANDS].map(([icon, name], i) => (
              <span key={i} className="flex items-center gap-[0.35em]">
                <BrandMark icon={icon} className="size-[0.85em]" />
                {name}
              </span>
            ))}
          </div>
        </section>

        {/* Everything else in the app, travelling sideways as you scroll down. */}
        <section aria-labelledby="all" className="gallery">
          <div className="gallery-sticky">
            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
              <h2 id="all" className="text-[clamp(2.4rem,6vw,4.5rem)] leading-[1.0]">
                Everything in one app.
              </h2>
              <p className="mt-4 max-w-[46ch] text-lg text-[var(--mist)]">Not just chat. Jobs, a calendar, your code, your old chats, all with your own keys.</p>
            </div>
            <div className="mt-12 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
              <div className="gallery-track flex w-max gap-5 pr-[10vw] pl-[max(1rem,calc((100vw-72rem)/2+1.5rem))]">
                {EVERYTHING.map(({ shot, title, body }) => (
                  <figure key={title} className="w-[20rem] shrink-0 sm:w-[30rem]">
                    <div className="card overflow-hidden rounded-3xl p-2">
                      <Image src={SHOTS[shot]} alt={`Stjarna: ${title}`} sizes="(min-width: 640px) 30rem, 20rem" className="h-auto w-full rounded-[1.1rem]" />
                    </div>
                    <figcaption className="mt-4 px-1">
                      <span className="block text-lg font-medium">{title}</span>
                      <span className="mt-1 block text-[var(--mist)]">{body}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="powers" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-28 sm:px-6">
          <SectionTitle title="One workspace. Five capabilities." />
          <Superpowers />
        </section>

        <section className="mx-auto max-w-6xl px-4 pt-32 sm:px-6">
          <div className="grid divide-y divide-[var(--line)] metal overflow-hidden rounded-3xl ring-1 ring-[var(--line)] md:grid-cols-3 md:divide-x md:divide-y-0">
            {[
              [String(COMPANIES.length), "AI companies", "Add a key from any of them. Models are listed live, so new ones appear on their own."],
              ["0%", "Markup", "You pay the AI company directly, at their prices. We don't resell AI."],
              ["MIT", "Open source", "Read every line on GitHub, change it, or run your own copy."],
            ].map(([big, title, body]) => (
              <div key={title} className="p-8 sm:p-10">
                <p className="text-[clamp(3rem,6vw,4.5rem)] leading-none font-medium tracking-[-0.04em]">
                  <CountUp value={big} />
                </p>
                <h3 className="mt-4 text-xl">{title}</h3>
                <p className="mt-1.5 text-[var(--mist)]">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pt-32 sm:px-6">
          <SectionTitle title="Wherever you are." body={STATIC_SITE ? "On your computer and inside Chrome. Free on both." : "On your computer, in any browser, and inside Chrome. Free on every one."} />
          <Places />
        </section>

        <section aria-labelledby="new" className="mx-auto max-w-6xl px-4 pt-32 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="new" className="text-[clamp(2.2rem,5.5vw,3.75rem)] leading-[1.05]">
              What&apos;s new
            </h2>
            <a href="https://github.com/robertpierson/stjarna/releases" className="text-sm font-medium text-[var(--tide)] underline-offset-4 hover:underline">
              Every release on GitHub
            </a>
          </div>
          <ul className="mt-10 grid gap-8 md:grid-cols-3 md:gap-6">
            {LATEST.map((n) => (
              <li key={n.title} className="border-t border-[var(--line)] pt-5">
                <p className="text-sm text-[var(--faint)]">{n.date}</p>
                <h3 className="mt-2 text-xl">{n.title}</h3>
                <p className="mt-2 text-[var(--mist)]">{n.body}</p>
                <Link href={n.href} className="mt-3 inline-block text-sm font-medium text-[var(--tide)] underline-offset-4 hover:underline">
                  {n.action}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <LearnTeaser />

        <section aria-labelledby="faq" className="faq mx-auto max-w-3xl px-4 pt-32 sm:px-6">
          <h2 id="faq" className="text-center text-[clamp(2rem,4.5vw,2.75rem)]">
            Questions
          </h2>
          <div className="mt-10">
            <QuestionList items={QUESTIONS[0].items} />
          </div>
          <p className="mt-6 text-center">
            <Link href="/questions" className="text-sm font-medium text-[var(--tide)] underline-offset-4 hover:underline">
              See all questions
            </Link>
          </p>
        </section>

        <Cta title="Every AI, on every device you own." body={STATIC_SITE ? "Install it in a minute. Add a free key and ask your first question." : "Start in your browser in a minute. Add the desktop app when you want your PC in the mix."}>
          {!STATIC_SITE && (
            <Link href="/download" className="btn-silver px-7 py-3 text-base">
              Download
            </Link>
          )}
          <AppLink className="btn-primary px-7 py-3 text-base"
          >
            Open web app
          </AppLink>
        </Cta>
      </main>
      <SiteFooter />
    </div>
  );
}
