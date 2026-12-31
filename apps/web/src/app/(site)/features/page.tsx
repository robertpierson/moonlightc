import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { BASE } from "@/components/site/app-link";
import { Cta, PageHero, SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { SHOTS } from "@/components/site/media";
import { QUESTIONS, Questions } from "@/components/site/questions";
import { getLatestRelease } from "@/lib/releases";
import { pageMeta } from "@/lib/site";

export const viewport = SITE_VIEWPORT;
export const metadata = pageMeta(
  "/features",
  "Features: chat, code, jobs and local AI in one app · Stjarna",
  "What Stjarna does: every AI model in one menu, jobs on a calendar, Claude Code in your own folder, open models on your PC, a Chrome extension, connectors and plugins.",
);

interface Part {
  id: string;
  name: string;
  title: string;
  body: string;
  shot: StaticImageData | string;
  alt: string;
  /** Title, text and, for something the download only has from that version on, the version. */
  points: [string, string, since?: string][];
  more?: [href: string, label: string];
}

const PARTS: Part[] = [
  {
    id: "models",
    name: "Models",
    title: "Every model in one menu",
    body: "Paste a key from any AI company. Stjarna checks it and lists every model it unlocks, live. Start a chat with one and finish it with another.",
    shot: SHOTS.models,
    alt: "The model menu open under a chat about a trip to Chicago",
    points: [
      ["Free", "Pick Free and your free plans work together. When one is at its limit, the next one answers."],
      ["Auto", "Coding questions go to your coding model, hard ones to your best thinker, quick ones to a fast model."],
      ["Files and pictures", "Drop in PDFs, photos, spreadsheets and code. Record your voice and it types."],
      ["Web search and Deep Research", "The AI looks things up, reads the pages and shows its sources."],
    ],
    more: ["/blog/free-ai-api-keys", "How to use AI for free"],
  },
  {
    id: "effort",
    name: "Effort",
    title: "Choose how hard it thinks",
    body: "One bar for every model. Very low answers right away. Ultra drafts an answer, checks its own work, fixes it and only then replies.",
    shot: SHOTS.effort,
    alt: "The effort bar slid all the way up to Ultra",
    points: [
      ["The same six levels everywhere", "Very low, Low, Medium, High, Max and Ultra, whichever company the model comes from."],
      ["See what you use", "A ring next to Send shows how full the chat is and what you spent this month. Compact shortens a long chat."],
      ["It keeps going", "Open Settings or another chat while an AI writes. It finishes and tells you. A live counter shows every token as it's used.", "0.8.1"],
    ],
  },
  {
    id: "orbit",
    name: "Orbit",
    title: "Hand over a job and get on with your day",
    body: "Orbit is like texting a friend who happens to run a team. Say what you need. The best of your models takes it, brings in helpers for big jobs, checks the result and writes back.",
    shot: SHOTS.orbit,
    alt: "Orbit answering a question, with tasks at the side",
    points: [
      ["A calendar that works", "Put a job on any day, once or on repeat, in any time zone. Your reminders sit beside them."],
      ["Your email", "Add Gmail, iCloud, Yahoo or work mail. Orbit tells you what needs an answer and writes the draft. Only you can press Send.", "0.8.0"],
      ["Your other calendars", "Google, Outlook and Apple calendars in the same view, with a Join button on video calls.", "0.8.0"],
      ["Morning brief", "What's on today, ready when you sit down."],
      ["No dead ends", "If a model is down or out of credit, the next one picks up the job."],
      ["You set the limits", "Look only, ask first, or go ahead. Risky steps wait for your OK."],
    ],
  },
  {
    id: "code",
    name: "Code",
    title: "Build real software, in your own folder",
    body: "Point Claude Code at a project on your PC and ask in plain words. See your branch, read every change line by line, commit what you like and put the rest aside.",
    shot: SHOTS.folder,
    alt: "Claude Code working in a project folder, with the changed files listed",
    points: [
      ["Apps that run beside the chat", "No project yet? Describe an app and try it a few seconds later. Every change can be undone."],
      ["Your own sign-in", "Claude Code runs with your account on your PC. Terminals are one click away."],
      ["Take it with you", "Download the project or publish it to your own GitHub."],
      ["Nothing runs without trust", "A folder does nothing until you say you trust it."],
    ],
  },
  {
    id: "local",
    name: "On your PC",
    title: "AI that never leaves your computer",
    body: "Download an open model with one click and chat with it. No key, no cost per message, and it works with the internet off. The engine is built in, so there is nothing else to install.",
    shot: SHOTS.local,
    alt: "The Local models screen, with models ready to download and how each one fits this PC",
    points: [
      ["Says what fits", "Every model shows its size and whether it runs on your graphics card, your memory or both."],
      ["All of Hugging Face", "Search it from the app, or paste a model's name."],
      ["Bigger than your graphics card", "Large models are split between the card and normal memory by themselves."],
      ["Abliterated models", "Open models with most refusals removed, behind an 18+ switch. You decide what you run."],
    ],
    more: ["/blog/abliterated-qwen4", "Run abliterated Qwen4"],
  },
  {
    id: "chrome",
    name: "Chrome",
    title: "AI that can use your browser",
    body: "Share a tab with the Chrome extension and the AI in the app can read it, click, type and open links there. It sees nothing else.",
    shot: BASE + "/extension/1-shared-tab.webp",
    alt: "A shop page shared with Stjarna, with a banner and a Stop button at its top",
    points: [
      ["Always marked", "A banner sits on every shared tab, with a Stop button. Alt+Shift+M stops them all."],
      ["Risky steps wait", "Buying, sending, posting and deleting need your click, in a window the page can't draw over."],
    ],
    more: ["/download#chrome", "Install the extension"],
  },
  {
    id: "plugins",
    name: "Plugins",
    title: "Plugins and connectors",
    body: "Plugins made for Claude work here, with their skills, slash commands and connectors. So does any MCP server.",
    shot: SHOTS.plugins,
    alt: "Plugins and mods in Settings",
    points: [
      ["Work apps", "Notion, Linear, Jira, Asana, monday.com, Airtable, Stripe, Figma, Canva and more, each with its own sign-in."],
      ["Your own", "Paste a server's address, or ask the AI to write a command or mode for you."],
    ],
  },
  {
    id: "private",
    name: "Privacy",
    title: "Private when you want it",
    body: "Your chats and keys are saved on your computer. A private chat isn't saved at all. Memory stays off until you turn it on, and every fact it keeps is yours to edit or delete.",
    shot: SHOTS.private,
    alt: "A private chat",
    points: [
      ["Locked chats", "Hide chats behind a PIN."],
      ["Open source", "Anyone can read exactly what the app does with your data."],
    ],
  },
  {
    id: "yours",
    name: "Your look",
    title: "Bring your chats, make it yours",
    body: "Stjarna finds your ChatGPT and Claude exports and brings the history in. Then pick a theme, light or dark, or a glass window that shows your desktop through it.",
    shot: SHOTS.theme,
    alt: "Themes in Settings",
    points: [
      ["Several windows", "One model in one window, another in the next. Ctrl+N opens one."],
      ["Folders", "Every chat in a folder follows the same instructions and knows the same files."],
    ],
    more: ["/blog/move-chatgpt-history", "Move your ChatGPT history"],
  },
];

export default async function Features() {
  const newest = (await getLatestRelease())?.version ?? "0";
  return (
    <SitePage>
      <PageHero title="What Stjarna does" body="It puts every AI you use in one app on your computer: the big names, with your own keys, and open models that run on your PC. Then it lets them do real work.">
        <Link href="/download" className="btn-primary px-7 py-3.5 text-lg">
          Download free
        </Link>
      </PageHero>
      <div className="mx-auto grid max-w-6xl gap-x-16 px-4 pt-16 sm:px-6 lg:grid-cols-[9rem_1fr]">
        <nav aria-label="On this page" className="sticky top-24 hidden self-start lg:block">
          <ul className="grid gap-3">
            {PARTS.map((p) => (
              <li key={p.id}>
                <a href={`#${p.id}`} className="nav-link">
                  {p.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid min-w-0 gap-24">
          {PARTS.map((p) => (
            <section key={p.id} id={p.id} aria-labelledby={`${p.id}-h`} className="scroll-mt-24">
              <h2 id={`${p.id}-h`} className="max-w-[20ch] text-[clamp(2.1rem,4.6vw,3.25rem)] leading-[1.05]">
                {p.title}
              </h2>
              <p className="mt-4 max-w-[60ch] text-lg text-[var(--mist)] sm:text-xl">{p.body}</p>
              <Image src={p.shot} alt={p.alt} width={1280} height={800} sizes="(min-width: 1024px) 60rem, 92vw" className="frame mt-9 h-auto w-full" />
              <dl className="mt-9 grid gap-x-12 gap-y-7 sm:grid-cols-2">
                {p.points.filter(([, , since]) => !since || newest.localeCompare(since, "en", { numeric: true }) >= 0).map(([t, d]) => (
                  <div key={t}>
                    <dt className="text-lg font-semibold tracking-tight">{t}</dt>
                    <dd className="mt-1 text-[17px] text-[var(--mist)]">{d}</dd>
                  </div>
                ))}
              </dl>
              {p.more && (
                <Link href={p.more[0]} className="link mt-7 inline-block text-lg">
                  {p.more[1]}
                </Link>
              )}
            </section>
          ))}
        </div>
      </div>
      <Questions items={QUESTIONS.keys} />
      <Cta title="See it on your own screen." body="Free, open source, and yours in a minute.">
        <Link href="/download" className="btn-primary px-7 py-3.5 text-lg">
          Download free
        </Link>
      </Cta>
    </SitePage>
  );
}
