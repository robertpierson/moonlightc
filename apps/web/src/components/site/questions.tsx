import { JsonLd } from "./json-ld";
import { COMPANIES } from "./pages";

type QA = [q: string, a: string];

/** Questions people ask: `basics` on the home page, `keys` under Features, `install` under Download. */
export const QUESTIONS: Record<"basics" | "keys" | "install", QA[]> = {
  basics: [
    ["Is Stjarna free?", "Yes. It's free and open source under the MIT license. You pay the AI companies directly for what you use, at their prices. We don't add a markup or limits."],
    [
      "Can I use AI without paying anything?",
      "Yes, two ways. Google Gemini, Groq, Cerebras, NVIDIA, Mistral, Cohere and OpenRouter have free plans: add a key and pick Free in the model menu. When one is at its limit, the next one answers. Or download an open model and run it on your own PC, with no key at all.",
    ],
    ["What do I need to start?", "A Windows, Mac or Linux computer, and either one free key or a model you download. The tutorial inside the app shows every click."],
    [
      "Can I use my Claude Pro or ChatGPT Plus subscription?",
      "Those companies don't let other apps use a subscription sign-in for chat. If you use Claude Code on your PC, Stjarna can run it for you with your own sign-in. For everything else, use an API key.",
    ],
    ["Does it work on my phone?", "No. Stjarna is for your computer."],
    ["Can I change it?", "Yes. The code is on GitHub. Fork it, change it, run your own copy."],
  ],
  keys: [
    ["Where are my keys stored?", "On your computer. When you send a message, the key goes with that one request to the AI company you picked."],
    ["How much will I pay?", "Whatever the AI company charges for what you use, billed by them. Stjarna adds nothing on top. Settings, then Usage, shows how much you've used."],
    ["Which companies work?", `${COMPANIES.join(", ")}. Also open models on your own PC, and any server that speaks the OpenAI API.`],
    ["What is Auto?", "Pick one model for coding, one for deep thinking and a fast one for quick questions. Auto sends each message to the right one."],
    ["Do you read my chats?", "No. Your chats are saved on your computer. A message goes to the AI company you picked, and nowhere at all when the model runs on your own PC."],
    ["What does Memory remember?", "Only what you allow. Memory is off until you turn it on, and you can edit or delete every fact it keeps."],
  ],
  install: [
    [
      "Why does Windows or macOS warn me when I install it?",
      "The installers aren't code-signed yet, which costs money every year. On Windows click More info, then Run anyway. On a Mac open System Settings, then Privacy & Security, and click Open Anyway.",
    ],
    ["Which computers does it run on?", "Windows 10 and 11, Macs with Apple silicon or Intel, and Linux on x64 and ARM64."],
    ["Does it update by itself?", "On Windows, yes. It downloads the new version, checks it against the fingerprint GitHub lists, and installs it when you say so. On Mac and Linux, download the new version here."],
    ["Do I need a strong PC?", "Not for Claude, GPT or Gemini, which run on their companies' computers. To run open models yourself, more memory and a good graphics card let you use bigger ones."],
  ],
};

/** The questions with their answers, for people and (as structured data) for search engines. */
export function Questions({ items }: { items: QA[] }) {
  return (
    <section aria-labelledby="questions" className="faq mx-auto grid max-w-6xl gap-x-16 gap-y-8 px-4 pt-28 sm:px-6 lg:grid-cols-[1fr_1.8fr]">
      <JsonLd data={{ "@type": "FAQPage", mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
      <h2 id="questions" className="text-[clamp(2.1rem,5vw,3.5rem)] leading-[1.05]">
        Questions
      </h2>
      <div className="border-t border-[var(--line)]">
        {items.map(([q, a]) => (
          <details key={q} className="border-b border-[var(--line)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-medium">
              {q}
              <span aria-hidden className="plus text-2xl leading-none font-light text-[var(--faint)]">
                +
              </span>
            </summary>
            <p className="max-w-[62ch] pb-6 text-[17px] leading-relaxed text-[var(--mist)]">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
