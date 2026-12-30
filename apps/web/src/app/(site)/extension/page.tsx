import { BASE } from "@/components/site/app-link";
import type { Metadata } from "next";
import { FeatureList, TopicQuestions } from "@/components/site/more-sections";
import { Article, Eye, Flag, Keyboard, Link as LinkIcon, ListChecks, MagnifyingGlass, Textbox, Timer } from "@phosphor-icons/react/ssr";
import Image from "next/image";
import { Cta, PageHero, SectionTitle, SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { BrowserTab } from "@/components/site/demos";

export const metadata: Metadata = { title: "Chrome extension · Stjarna", description: "Chat with Stjarna beside any page. It can read and use the tab you're on when you let it." };
export const viewport = SITE_VIEWPORT;

const ZIP = BASE + "/downloads/moonlightc-chrome-extension.zip";

export default function Extension() {
  return (
    <SitePage>
      <PageHero title="Let the AI use your browser." body="Click the icon and a chat opens beside the page. Turn on one switch and it can read that tab, click, type and open links there.">
        <a href={ZIP} download className="btn-primary px-7 py-3">
          Download the extension
        </a>
      </PageHero>

      <section aria-label="A shared tab" className="scene scene-short">
        <div className="scene-sticky flex flex-col items-center justify-center px-4 sm:px-6">
          <div className="scene-title pointer-events-none absolute inset-x-0 top-[14vh] z-10 px-4 text-center">
            <h2 className="text-[clamp(2.2rem,5.5vw,4rem)] leading-[1.05]">You stay in charge.</h2>
          </div>
          <div className="scene-grow card h-[min(30rem,60svh)] w-[min(100%,46rem)] rounded-[2rem] p-5 sm:p-8">
            <BrowserTab />
          </div>
          <p className="scene-caption mt-6 max-w-[46ch] text-center text-[var(--mist)]">Buying, sending, posting and deleting wait for you to click Allow, in a window the page can&apos;t draw over.</p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {(
            [
              [Eye, "Only tabs you share.", "It sees nothing until you turn on Use the tab I'm on."],
              [Flag, "Always marked.", "A banner on every shared tab, with a Stop button."],
              [Keyboard, "One key to stop.", "Alt+Shift+M stops sharing every tab at once."],
              [Timer, "Ends on its own.", "Sharing stops after 15 minutes without use."],
            ] as const
          ).map(([Icon, t, b]) => (
            <div key={t}>
              <Icon className="size-8 text-[var(--tide)]" weight="light" aria-hidden />
              <h3 className="mt-4 text-lg">{t}</h3>
              <p className="mt-2 text-[var(--mist)]">{b}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-32 sm:px-6">
        <SectionTitle title="The real thing." body="Screenshots of the extension itself: a shared tab, the chat, and the window that asks before anything risky." />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {[
            [BASE + "/extension/1-shared-tab.webp", "A shared tab, with the banner and its Stop button."],
            [BASE + "/extension/2-panel.webp", "The chat beside your page, with your models, keys and chats."],
            [BASE + "/extension/3-confirm.webp", "Risky steps wait here until you click Allow."],
          ].map(([src, caption]) => (
            <figure key={src} className="">
              <div className="card overflow-hidden rounded-3xl p-2">
                <Image src={src} alt={caption} width={1280} height={800} className="h-auto w-full rounded-[1.1rem]" />
              </div>
              <figcaption className="mt-3 text-[var(--mist)]">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 pt-32 sm:px-6">
        <SectionTitle title="Install it in a minute." body="Works in Chrome and Edge on a computer." />
        <ol className="mt-12 grid divide-y divide-[var(--line)] overflow-hidden rounded-3xl bg-white ring-1 ring-[var(--line)]">
          {[
            ["Download and unzip it.", "Right-click the file, then Extract all."],
            ["Open chrome://extensions.", "Turn on Developer mode, top right."],
            ["Click Load unpacked.", "Pick the moonlightc-chrome-extension folder (the one with manifest.json in it)."],
            ["Click the Stjarna icon.", "A chat opens beside the page, with the models you already connected. Turn on Use the tab I'm on and ask."],
          ].map(([t, b], i) => (
            <li key={t} className="grid grid-cols-[3rem_1fr] gap-4 bg-white p-7 sm:p-8">
              <span className="text-3xl font-medium tracking-tight text-[#aeb6c4]">{i + 1}</span>
              <div>
                <h3 className="text-xl">{t}</h3>
                <p className="mt-1 text-[var(--mist)]">{b}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <FeatureList
        id="ask"
        title="What you can ask it."
        body="Open the chat on any page. A few ideas to start with:"
        columns={4}
        items={[
          { icon: Article, title: "Explain this page", body: "Summarize an article, a long email or a terms page, and ask questions about it." },
          { icon: MagnifyingGlass, title: "Find it for me", body: "Look through a site and point out the part you need." },
          { icon: Textbox, title: "Fill in this form", body: "It types the answers you give it. Sending waits for your OK." },
          { icon: ListChecks, title: "Compare these", body: "Open a few links and pull the details side by side." },
        ]}
      />
      <p className="mx-auto mt-10 max-w-6xl px-4 text-sm text-[var(--faint)] sm:px-6">
        <LinkIcon className="mr-1 inline size-4 align-[-3px]" aria-hidden />
        It can read a page, click, type and open links. Buying, sending, posting and deleting always wait for you to click Allow.
      </p>

      <TopicQuestions topic="The Chrome extension" />

      <Cta title="Give the AI a hand." body="Free, open source, and it sees a tab only when you let it.">
        <a href={ZIP} download className="btn-silver px-7 py-3">
          Download the extension
        </a>
      </Cta>
    </SitePage>
  );
}
