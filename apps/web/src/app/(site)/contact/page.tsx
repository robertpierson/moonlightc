import { PageHero, SITE_VIEWPORT, SitePage } from "@/components/site/chrome";
import { REPO } from "@/lib/releases";
import { pageMeta } from "@/lib/site";

export const viewport = SITE_VIEWPORT;
export const metadata = pageMeta("/contact", "Contact · Stjarna", "Report a problem, ask a question or suggest a feature for Stjarna. Every message is public and gets a public answer.");

const issue = (title: string, body: string) => `https://github.com/${REPO}/issues/new?${new URLSearchParams({ title, body })}`;

const WAYS = [
  {
    title: "Something is broken",
    body: "Say what you did, what happened, and what you expected. A screenshot helps. The version is in Settings.",
    action: "Report a problem",
    href: issue("Problem: ", "What I did:\n\nWhat happened:\n\nWhat I expected:\n\nVersion and computer:\n"),
  },
  {
    title: "I have a question",
    body: "Anything about installing it, keys, models or running AI on your own PC.",
    action: "Ask a question",
    href: issue("Question: ", ""),
  },
  {
    title: "I want it to do something new",
    body: "Tell us what you're trying to get done. That says more than the name of a feature.",
    action: "Suggest a feature",
    href: issue("Idea: ", "What I'm trying to get done:\n"),
  },
  {
    title: "Business and press",
    body: "Using Stjarna in a company, or writing about it? Start here and say who you are.",
    action: "Get in touch",
    href: issue("Business: ", ""),
  },
];

export default function Contact() {
  return (
    <SitePage>
      <PageHero title="Contact" body="We answer on GitHub, where the app is built. A free GitHub account is all you need. Messages there are public, so leave out keys, passwords and private details." />
      <ul className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {WAYS.map((w) => (
          <li key={w.title} className="grid items-center gap-x-10 gap-y-4 border-b border-[var(--line)] py-9 md:grid-cols-[1fr_1.2fr_auto]">
            <h2 className="text-2xl">{w.title}</h2>
            <p className="text-lg text-[var(--mist)]">{w.body}</p>
            <a href={w.href} className="btn-plain w-fit px-6 py-3">
              {w.action}
            </a>
          </li>
        ))}
      </ul>
      <p className="mx-auto mt-10 max-w-6xl px-4 text-lg text-[var(--mist)] sm:px-6">
        Someone may have had the same problem.{" "}
        <a href={`https://github.com/${REPO}/issues?q=is%3Aissue`} className="link">
          Look through earlier messages
        </a>
      </p>
    </SitePage>
  );
}
