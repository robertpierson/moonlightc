// The YouTube videos, scene by scene: what the voice says, and what happens on screen meanwhile. youtube.mjs films them.
import { pcSide } from "./pc.mjs";

const SITE = "https://robertpierson.github.io/stjarna";
const FREE = `Stjarna is free and open source, for Windows, Mac and Linux.\nDownload: ${SITE}/download/`;
const SAMPLE = "The app on screen is the real one. Answers are written samples and downloads are sped up.";
const end = (line) => ({
  say: line,
  chapter: "Get it",
  do: (t) => t.card("<h1>Get Stjarna free</h1><p>robertpierson.github.io/stjarna</p><p>Windows, Mac and Linux. The link is in the description.</p>"),
});
const connection = { id: "demo", providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4011/v1", label: "Sample answers", models: ["claude", "gpt", "gemini"].map((id) => ({ id, name: id })), addedAt: 1 };
/** The big names in the menu. standIn answers for all of them. */
const COMPANIES = [["anthropic", "Claude"], ["openai", "GPT"], ["google", "Gemini"]].map(([id, name]) => ({ id, providerId: id, apiKey: "not-a-key", label: name, models: [{ id: name.toLowerCase(), name }], addedAt: 1 }));
const seed = (page, more = {}) =>
  page.addInitScript((s) => {
    if (!localStorage.getItem("moonc:v1")) localStorage.setItem("moonc:v1", JSON.stringify(s));
  }, { tour: -1, chats: [], connections: [connection], lastModel: { connectionId: "demo", modelId: "claude" }, ...more });
const send = (t) => t.click(t.page.getByRole("button", { name: "Send message" }));

/** The stand-in AI answers, whatever model is picked: no key is used, and nothing leaves this computer. */
const standIn = (page) =>
  page.route("**/api/chat", (r) => {
    const body = r.request().postDataJSON();
    return r.continue({ postData: JSON.stringify({ ...body, pool: undefined, connection: { ...body.connection, ...connection, models: body.connection.models } }) });
  });
const about = (text, slug) => `${text}\n\n${FREE}${slug ? `\nThe written guide: ${SITE}/blog/${slug}/` : `\nEverything it does: ${SITE}/features/`}`;

/** Runs in the page. A calendar looks best early in a month, so the page believes it is Monday, December 7. */
function decemberSeventh() {
  const back = Date.now() - new Date(2026, 11, 7, 8, 40).getTime();
  const Real = Date;
  window.Date = class extends Real {
    constructor(...a) {
      if (a.length) super(...a);
      else super(Real.now() - back);
    }
    static now() {
      return Real.now() - back;
    }
  };
}

/** Runs in the page: a few things to do in the coming days. */
function someTasks() {
  if (localStorage.getItem("moonc:hub")) return;
  const pad = (n) => String(n).padStart(2, "0");
  const at = (d, h) => {
    const x = new Date();
    x.setDate(x.getDate() + d);
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${h}`;
  };
  const tasks = [["Call the paper supplier", 1, "10:00"], ["Send Maya the invoice", 2, "09:30"], ["Pick up the labels", 4, "16:00"], ["Renew the lease", 9, "12:00"]];
  localStorage.setItem("moonc:hub", JSON.stringify({ tasks: tasks.map(([text, d, h], i) => ({ id: `s${i}`, text, due: at(d, h), createdAt: Date.now() })) }));
}

const calendar = async (t) => {
  await t.click(t.page.getByRole("button", { name: /^Calendar/ }).locator("visible=true").first());
  await t.page.getByRole("group", { name: "Days" }).waitFor();
};
const everyWeek = async (t, what) => {
  await t.type(t.page.getByLabel("What", { exact: true }), what);
  await t.click(t.page.getByLabel("How often"));
  await t.click(t.page.getByRole("option", { name: /^Every week/ }).first());
  await t.click(t.page.getByRole("button", { name: "Add", exact: true }));
};
const settingsPage = async (t, tab, name) => {
  await t.click(t.page.getByRole("button", { name: "Settings", exact: true }));
  await t.click(t.page.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: tab }));
  await t.click(t.page.getByRole("navigation", { name: `${tab} pages` }).getByRole("button", { name, exact: true }));
};
const newProject = async (t, model) => {
  await t.click(t.page.getByRole("button", { name: "More ways to start" }));
  await t.click(t.page.getByRole("menuitem", { name: /^New code project/ }));
  await t.type(t.page.getByRole("dialog").getByLabel("Name"), "Tip calculator");
  await t.click(t.page.getByRole("button", { name: "Create project" }));
  if (model) {
    await t.click(t.page.getByRole("combobox", { name: /model/i }).first());
    await t.click(t.page.getByRole("option", { name: new RegExp(`^${model}`) }).first());
    await t.click(t.page.getByRole("option", { name: new RegExp(`^${model}`) }).first());
  }
  await t.type(t.page.getByLabel("Describe a change"), "Build a tip calculator that splits the bill");
  await t.click(t.page.getByRole("button", { name: "Send to code assistant" }));
  await t.page.getByText("Built a tip calculator").first().waitFor({ timeout: 30_000 });
};
const tryApp = async (t) => {
  await t.click(t.page.getByRole("tab", { name: "Preview" }));
  const app = t.page.getByTestId("code-preview").frameLocator("iframe").first();
  await app.getByRole("heading", { name: "Tip calculator" }).waitFor({ timeout: 60_000 });
  await t.wait(500);
  await t.click(app.getByRole("button", { name: "20%" }));
  await app.getByLabel("People").fill("3");
};

/** A PC without the engine or any model yet. Downloads take seconds here. */
function freshPc() {
  let installed = false;
  const have = [];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  window.moonc.claude.status = async () => ({ installed: false });
  const real = window.moonc.engine;
  const status = async () => ({ installed, backend: "cuda", running: have.length > 0, port: 4011 });
  window.moonc.engine = {
    status, ensure: status, stop: async () => {}, cancel: async () => {}, remove: async () => {}, size: real.size, fit: real.fit,
    models: async () => [...have],
    install: async (say) => {
      for (let p = 0; p <= 100; p += 4) {
        say(p, "Downloading the engine");
        await sleep(80);
      }
      installed = true;
      return status();
    },
    download: async (name, say) => {
      const { size } = await real.size(name);
      for (let p = 0; p <= 100; p++) {
        say({ name, got: (size * p) / 100, total: size });
        await sleep(55);
      }
      const id = `stj/${name.split("/").at(-1).toLowerCase()}`;
      have.push({ id, name: window.shortName, size, source: "moonlightc" });
      return { name, id };
    },
  };
}

function localVideo({ id, name, spoken, row, short, size, opening, facts, table, tableSay, title, about, thumb, tags, slug, tip }) {
  return {
    id, title, thumb, tags, shot: "blog/abliterated-models",
    about: `${about}\n\n${FREE}\nThe written guide, with every version and link: ${SITE}/blog/${slug}/\n\nAbliterated models answer things the original refuses. They are for adults, and you are responsible for what you do with the answers.`,
    tail: SAMPLE,
    opening: `<h1>${name}, on your own PC</h1><p>No key, no subscription, no internet once it is downloaded.</p>`,
    setup: async (t) => {
      await t.page.addInitScript(pcSide);
      await t.page.addInitScript((n) => (window.shortName = n), short);
      await t.page.addInitScript(freshPc);
      await seed(t.page, { connections: [], lastModel: undefined });
      await standIn(t.page);
      await t.go("/app?open=settings");
      await t.page.getByRole("navigation", { name: "Settings", exact: true }).waitFor();
    },
    scenes: [
      { chapter: "What you get", say: opening },
      { chapter: "What abliterated means", say: "Abliterated means someone edited the model so it stops refusing. It is about as clever as before, it just says no far less often. It's for adults, and you are responsible for what you do with it.", do: (t) => t.card("<h1>Abliterated: most refusals removed</h1><p>Same model, far fewer refusals. For adults only.</p>") },
      { chapter: "What you need", say: facts.say, do: (t) => t.card(`<h1>What you need</h1><ul>${facts.list.map((x) => `<li>${x}</li>`).join("")}</ul>`) },
      {
        chapter: "Install it", say: "Open Stjarna and go to Settings, then Models, then Local models.",
        do: async (t) => {
          await t.uncard();
          await t.click(t.page.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: "Models" }));
          await t.click(t.page.getByRole("navigation", { name: "Models pages" }).getByRole("button", { name: "Local models" }));
        },
      },
      {
        say: "Press Get the engine. That is the part that runs models. You only do this once, and nothing else has to be installed.",
        do: async (t) => {
          await t.click(t.page.getByRole("button", { name: "Get the engine" }));
          await t.page.getByText("Uses your NVIDIA graphics card").waitFor();
        },
      },
      {
        say: "Now scroll down to Abliterated models and turn on the switch. It asks if you are eighteen or older.",
        do: async (t) => {
          await t.click(t.page.getByRole("switch", { name: "Show abliterated models" }));
          await t.page.getByText(row).waitFor();
        },
      },
      {
        chapter: "Download the model", say: `Here is ${spoken}. The line under it says how it will run on your PC. Press Download. It's ${size}, so this takes a while. You can pause it and carry on later.`,
        do: async (t) => {
          const item = t.page.getByRole("listitem").filter({ hasText: row });
          await t.to(item);
          await t.wait(4200);
          await t.click(item.getByRole("button", { name: /Download|Get/ }));
          await t.note("Sped up");
          await t.page.getByText("is ready in the model menu").waitFor({ timeout: 20_000 });
          await t.note("");
        },
      },
      {
        chapter: "Chat with it", say: "When it's ready, press Chat and ask away. A large model on a normal gaming PC writes about as fast as you read. This all happens on your computer. Nothing you type leaves it.",
        do: async (t) => {
          await t.click(t.page.getByRole("button", { name: "Chat", exact: true }).last());
          await t.box().waitFor();
          if (!(await t.page.getByRole("combobox", { name: "Choose model" }).textContent())?.includes(short)) {
            await t.click(t.page.getByRole("combobox", { name: "Choose model" }));
            await t.click(t.page.getByRole("option", { name: new RegExp(short, "i") }).first());
          }
          await t.type(t.box(), "My thriller has a locksmith in it. How does picking a lock work?");
          await send(t);
          await t.note("Sample answer");
          await t.page.getByText("fake the click").waitFor({ timeout: 40_000 });
        },
      },
      { chapter: "Which version to take", say: tableSay, do: (t) => t.card(`<h1>Which version to take</h1><table>${table.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`) },
      { chapter: "If it is slow", say: tip.say, do: (t) => t.card(`<h1>If it's slow</h1><ul>${tip.list.map((x) => `<li>${x}</li>`).join("")}</ul>`) },
      end("That's it. Stjarna is free, and the written guide with every version is linked below."),
    ],
  };
}

export const VIDEOS = [
  localVideo({
    id: "abliterated-qwen4", slug: "abliterated-qwen4", name: "Abliterated Qwen4", spoken: "Qwen4 abliterated", row: "Qwen4 35B-A3B abliterated", short: "Qwen4 abliterated", size: "about 32 GB",
    title: "How to run abliterated Qwen4 on your own PC (12 GB graphics card is enough)",
    thumb: "Abliterated Qwen4 on your PC",
    about: "Run abliterated Qwen4 35B-A3B on your own computer, step by step. On a PC with a 12 GB graphics card and 32 GB of memory it loaded in 11 seconds and wrote about 10 tokens a second.",
    tags: "abliterated qwen4, qwen4 35b, uncensored local llm, run qwen4 locally, local ai, 12gb vram, gguf, stjarna",
    opening: "This is how to run abliterated Qwen4 on your own PC. It's a 35 billion parameter model, and it works even with a 12 GB graphics card. We tested that. It loaded in 11 seconds and wrote about ten tokens a second.",
    facts: { say: "You need 32 GB of memory, a graphics card with 12 GB, and about 32 GB of free disk space. With more, it gets faster.", list: ["32 GB of memory", "A graphics card with 12 GB", "About 32 GB of free disk space"] },
    tableSay: "The Download button gets the middle version. If you are short on memory, take the smaller one. If you have 16 GB or more on your graphics card, take the bigger one. The guide has the names to paste.",
    table: [["Short on memory", "UD-IQ2_XS", "25.4 GB"], ["12 GB card, 32 GB memory", "UD-Q3_K_XL", "31.8 GB"], ["16 GB card or more", "UD-Q4_K_M", "36.1 GB"]],
    tip: { say: "If it's slow, close games and browser windows, because it needs the memory. And set the effort bar to Low for simple questions.", list: ["Close games and heavy browser windows", "Set Effort to Low for simple questions", "Still slow? Take the smaller version"] },
  }),
  localVideo({
    id: "abliterated-muse-glimmer", slug: "abliterated-muse-glimmer-1-5", name: "Abliterated Muse Glimmer 1.5", spoken: "Muse Glimmer 1.5 abliterated", row: "Muse Glimmer 1.5 30B abliterated", short: "Muse Glimmer 1.5 abliterated", size: "about 22 GB",
    title: "How to run abliterated Muse Glimmer 1.5 on your own PC, step by step",
    thumb: "Abliterated Muse Glimmer 1.5",
    about: "Get Muse Glimmer 1.5 30B with its refusals removed, running on your own computer in a few clicks. Which size to pick for 12, 16 or 24 GB, and what to do when it is slow.",
    tags: "abliterated muse glimmer, muse glimmer 1.5, uncensored local llm, run ai locally, local ai, gguf, stjarna",
    opening: "This is how to run abliterated Muse Glimmer 1.5 on your own PC. It's Meta's open model with 30 billion parameters, it can read pictures too, and it takes a few clicks.",
    facts: { say: "A graphics card with 12 GB or more is best. If it has less than 24, you also want 32 GB of memory, because the rest of the model goes there. And keep 22 GB of disk space free.", list: ["A graphics card with 12 GB or more", "32 GB of memory if the card has less than 24 GB", "About 22 GB of free disk space"] },
    tableSay: "The Download button gets the biggest of these. It fits a 24 GB card completely. For 16 or 12 GB there are smaller versions that lose a bit of quality. The guide has the names to paste.",
    table: [["24 GB card", "Q4_K_M", "18.0 GB"], ["16 GB card, text only", "IQ4_XS", "16.3 GB"], ["16 GB card, with pictures", "IQ3_XS", "12.6 GB"], ["12 GB card", "IQ2_M", "10.7 GB"]],
    tip: { say: "If answers are slow, part of the model is running in normal memory. Close other heavy apps, or take a smaller version.", list: ["Close games and other heavy apps", "Take a smaller version", "Seeing pictures adds one more file, 3.85 GB"] },
  }),
  {
    id: "what-is-stjarna", title: "Every AI in one free app: Claude, GPT, Gemini and models on your own PC", thumb: "Every AI in one app", shot: "shots/models", side: "0%",
    about: about("Stjarna puts Claude, GPT, Gemini, Grok and models on your own computer in one app. Switch in the middle of a chat, build small apps, and let Orbit take care of your calendar and to-dos."),
    tags: "ai app, claude gpt gemini in one app, free ai app, ai router, local ai, open source ai app, stjarna", tail: SAMPLE,
    opening: "<h1>Every AI in one app</h1><p>What Stjarna does, in 90 seconds.</p>",
    setup: async (t) => {
      await t.page.addInitScript(decemberSeventh);
      await t.page.addInitScript(pcSide);
      await t.page.addInitScript(() => (window.moonc.claude.status = async () => ({ installed: false })));
      await t.page.addInitScript(someTasks);
      await standIn(t.page);
      await seed(t.page, { connections: COMPANIES, lastModel: { connectionId: "anthropic", modelId: "claude" } });
      await t.go("/app");
      await t.box().waitFor();
    },
    scenes: [
      { chapter: "One app", say: "Most people use more than one AI, each in its own app. Stjarna puts them in one place. It's free, and this is how it works." },
      {
        chapter: "Ask anything", say: "You type, and it answers. Here, a cheap weekend in Chicago.",
        do: async (t) => {
          await t.uncard();
          await t.note("Sample answers");
          await t.type(t.box(), "Plan a 3-day trip to Chicago on a budget");
          await send(t);
          await t.page.getByText("Ventra day pass").waitFor({ timeout: 40_000 });
        },
      },
      {
        chapter: "Switch AI in the same chat", say: "Now pick another AI from the menu and keep going. It reads what the first one wrote, so you never copy and paste.",
        do: async (t) => {
          await t.click(t.page.getByRole("combobox", { name: "Choose model" }));
          await t.wait(700);
          await t.click(t.page.getByRole("option", { name: /^GPT/ }).first());
          await t.wait(500);
          await t.click(t.page.getByRole("option", { name: /^GPT/ }));
          await t.type(t.box(), "Make it a packing list");
          await send(t);
          await t.page.getByText("Sunglasses for the beach day").waitFor({ timeout: 40_000 });
        },
      },
      {
        chapter: "Choose how hard it thinks", say: "The effort bar sets how hard it thinks. Low is quick and cheap. Ultra takes its time.",
        do: async (t) => {
          await t.click(t.page.getByRole("button", { name: /^Effort:/ }));
          const bar = await t.page.getByRole("slider", { name: "Effort" }).boundingBox();
          const y = bar.y + bar.height / 2;
          await t.move(bar.x + 8, y);
          await t.page.mouse.down();
          await t.move(bar.x + bar.width - 6, y);
          await t.wait(600);
          await t.move(bar.x + bar.width * 0.5, y);
          await t.page.mouse.up();
          await t.wait(500);
          await t.page.keyboard.press("Escape");
        },
      },
      { chapter: "Build small apps", say: "It builds things too. Start a code project, say what you want, and it writes the files.", do: newProject },
      { say: "Then you try it right there, next to the chat.", do: tryApp },
      {
        chapter: "Orbit", say: "Orbit is the part that remembers things for you. It has your calendar and your to-dos, and you can give it jobs that repeat, like summing up the news every week.",
        do: async (t) => {
          await t.page.evaluate(() => document.getElementById("yt-note")?.remove());
          await t.click(t.page.getByRole("button", { name: "Orbit", exact: true }).or(t.page.getByRole("tab", { name: "Orbit", exact: true })).first());
          await calendar(t);
          await everyWeek(t, "Sum up the week's AI news");
        },
      },
      {
        chapter: "Models on your own PC", say: "And if you'd rather not send anything anywhere, download a model and run it on your own computer. It works without internet.",
        do: async (t) => {
          await settingsPage(t, "Models", "Local models");
          await t.to(t.page.getByText("Good models to start with"));
        },
      },
      end("Stjarna is free and open source. Get it from the link in the description, and tell me in the comments what you'd like to see next."),
    ],
  },
  {
    id: "orbit", title: "An AI that reads your email and writes the answers. You press Send", thumb: "AI that does your email", shot: "blog/orbit-calendar", side: "60%",
    about: about("Orbit is the assistant inside Stjarna. It goes through your unread email, writes answers for you to check, keeps your calendar and does jobs that repeat.", "ai-for-small-business"),
    tags: "ai email assistant, ai for small business, ai calendar, ai assistant free, automate email, stjarna", tail: `${SAMPLE} The mailbox is made up.`,
    opening: "<h1>Let AI go through your email</h1><p>Nothing is sent until you press Send.</p>",
    setup: async (t) => {
      await fetch("http://127.0.0.1:4050/reset?who=hello@candleshop.example");
      await t.page.addInitScript(someTasks);
      await seed(t.page);
      await t.go("/app?open=hub");
      await t.page.getByLabel("Message Stjarna").waitFor();
    },
    scenes: [
      { chapter: "What it does", say: "This is Orbit, the assistant inside Stjarna. It reads your email, writes the answers, and keeps your calendar. Here it is with the mailbox of a small candle shop." },
      {
        chapter: "Add your mailbox", say: "In the app on your computer, open Orbit, then Email. Type your address. With Gmail you need an app password, which is a separate password just for this. The link takes you to the right page. It's saved on your computer.",
        do: async (t) => {
          await t.uncard();
          await t.click(t.page.getByRole("button", { name: /^Email/ }).locator("visible=true").first());
          await t.type(t.page.getByRole("form", { name: "Add a mailbox" }).getByLabel("Email address"), "candleshop@gmail.com");
          await t.to(t.page.getByRole("link", { name: /Make one at Gmail/ }));
        },
      },
      {
        chapter: "Catch up", say: "Now press Catch me up. It looks through what you haven't read and tells you what needs you. Here, Ann wants forty boxes by Friday.",
        do: async (t) => {
          await t.card("<h1>Mailbox added</h1><p>Now let Orbit read it.</p>");
          await t.page.evaluate(() => {
            localStorage.setItem("moonc:mail", JSON.stringify([{ id: "m1", address: "hello@candleshop.example", name: "Sam", imap: "127.0.0.1", smtp: "127.0.0.1", smtpPort: 465 }]));
            localStorage.setItem("moonc:secret:mail:m1", "app-pass");
          });
          await t.go("/app?open=hub");
          await t.click(t.page.getByRole("button", { name: /^Email/ }).locator("visible=true").first());
          await t.page.getByRole("button", { name: /Ann Ray/ }).waitFor();
          await t.wait(700);
          await t.click(t.page.getByRole("button", { name: "Catch me up" }));
          await t.note("Sample answers", "left:auto;right:18px;top:14px;bottom:auto");
          await t.page.getByText("She is waiting for a yes or no").waitFor({ timeout: 40_000 });
        },
      },
      {
        chapter: "Answer", say: "Tell it what to say, in your own words. It writes the email and shows it to you.",
        do: async (t) => {
          await t.type(t.page.getByRole("textbox", { name: /message/i }).last(), "Answer Ann, say yes");
          await t.page.keyboard.press("Enter");
          await t.to(t.page.getByRole("group", { name: "Draft email" }).getByRole("button", { name: "Check and send" }));
        },
      },
      {
        chapter: "Check and send", say: "Read it, change what you like, and press Send. Only you can press it. The AI can't send email by itself.",
        do: async (t) => {
          await t.note("");
          await t.click(t.page.getByRole("group", { name: "Draft email" }).getByRole("button", { name: "Check and send" }));
          const form = t.page.getByRole("form", { name: "Answer" });
          await t.to(form.getByLabel("Message"));
          await t.wait(2200);
          await t.click(form.getByRole("button", { name: "Send" }));
          await t.page.getByText("Sent.", { exact: true }).waitFor();
        },
      },
      {
        chapter: "Calendar and jobs", say: "The calendar has your to-dos. Add something once, or let it repeat. A job like this one runs by itself every week, and the answer is waiting for you.",
        do: async (t) => {
          await calendar(t);
          await everyWeek(t, "List this week's unpaid invoices");
          await t.wait(1500);
        },
      },
      end("That's Orbit. Stjarna is free and open source, and the link is in the description."),
    ],
  },
  {
    id: "free-ai-key", width: 1040, title: "Free AI without a subscription: get a Google Gemini key in one minute", thumb: "Free AI in one minute", shot: "blog/free-key", side: "50%",
    about: about("How to get a free Google Gemini API key and chat with it, without a card. What the limits are, and how to add more free AIs so the next one takes over.", "free-ai-api-keys"),
    tags: "free ai api key, gemini api key free, free ai no subscription, free chatgpt alternative, groq free, stjarna", tail: `${SAMPLE} The key shown is not a real one.`,
    opening: "<h1>Free AI, no subscription</h1><p>One free key from Google, about a minute.</p>",
    setup: async (t) => {
      await t.page.addInitScript(() => Object.defineProperty(Navigator.prototype, "gpu", { configurable: true, get: () => ({ requestAdapter: async () => null }) }));
      await t.page.route("**/api/models", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ models: [{ id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" }] }) }));
      await standIn(t.page);
      await t.go("/app");
      await t.page.getByRole("region", { name: "Get a free AI" }).waitFor();
    },
    scenes: [
      { chapter: "What you get", say: "You can use Google's Gemini for free, without a subscription or a card. You need a key, which is a long password that lets an app use the AI for you. It takes about a minute." },
      {
        chapter: "Get the key", say: "Open Stjarna. The first screen has a link to Google A I Studio. Sign in with your Google account, press Create A P I key, and copy it.",
        do: async (t) => {
          await t.uncard();
          await t.to(t.page.getByRole("link", { name: "Open Google AI Studio" }));
        },
      },
      {
        chapter: "Paste it", say: "Come back, paste it in the box, and press Connect. That's it. The key stays on your computer.",
        do: async (t) => {
          const box = t.page.getByRole("region", { name: "Get a free AI" });
          await t.click(box.getByLabel("Google key"));
          await box.getByLabel("Google key").fill("AIzaSyNotARealKey00000000000000000000000");
          await t.wait(500);
          await t.click(box.getByRole("button", { name: "Connect", exact: true }));
          await t.page.getByText("Google connected").waitFor();
        },
      },
      {
        chapter: "Ask something", say: "Now ask something. It costs nothing.",
        do: async (t) => {
          await t.note("Sample answer");
          await t.type(t.box(), "How do volcanoes erupt?");
          await send(t);
          await t.page.getByText("why does magma rise").waitFor({ timeout: 40_000 });
        },
      },
      { chapter: "The catch", say: "What's the catch? There's a limit per minute and per day. And on free plans, the company may use what you type to improve its AI. So don't send anything private.", do: (t) => t.card("<h1>The catch</h1><ul><li>A limit per minute and per day</li><li>Google may learn from what you type</li><li>The biggest models cost money</li></ul>") },
      { chapter: "Add more", say: "Groq, Cerebras, Mistral and others give out free keys too. Add a few, pick Free in the menu, and when one is at its limit, the next one answers. The guide has every link.", do: (t) => t.card("<h1>More free keys</h1><ul><li>Groq and Cerebras: very fast</li><li>Mistral: turn on free mode first</li><li>OpenRouter: one key, many models</li></ul>") },
      end("Stjarna is free and open source. The link is in the description."),
    ],
  },
  {
    id: "code-in-your-folder", title: "Let AI change your code, and check every line before you commit", thumb: "AI code you can check", shot: "shots/folder", side: "50%",
    about: about("Open a folder, say what to change, look at every changed line, and commit it from the chat. Stjarna uses the Claude Code you already have. No folder yet? Build a small app from nothing."),
    tags: "ai coding, claude code gui, claude code windows, ai code review, vibe coding, build app with ai, stjarna", tail: SAMPLE,
    opening: "<h1>Let AI change your code</h1><p>And check every line before you keep it.</p>",
    setup: async (t) => {
      await t.page.addInitScript(pcSide);
      await standIn(t.page);
      await seed(t.page, { connections: COMPANIES, lastModel: undefined });
      await t.go("/app");
      await t.box().waitFor();
    },
    scenes: [
      { chapter: "What you see here", say: "This is how to let AI work on your code and still know exactly what it changed. If you have Claude Code on your PC, Stjarna uses it, with the plan you already pay for." },
      {
        chapter: "Pick a folder", say: "Pick Claude Code in the model menu, and then the folder it may work in.",
        do: async (t) => {
          await t.uncard();
          await t.click(t.page.getByRole("combobox", { name: "Choose model" }));
          await t.click(t.page.getByRole("option", { name: /Claude Code/ }).first());
          await t.wait(500);
          const model = t.page.getByRole("option", { name: /Opus|Sonnet/ }).first();
          if (await model.isVisible()) await t.click(model);
          await t.click(t.page.getByRole("main").getByRole("button", { name: "Pick a folder to work in" }));
          await t.click(t.page.getByRole("menuitem", { name: /candle-shop/ }));
        },
      },
      {
        chapter: "Say what to change", say: "Say what you want in plain words. It reads the code, changes the files and runs the tests.",
        do: async (t) => {
          await t.note("Sample answer");
          await t.type(t.box(), "Make shipping free over $50");
          await send(t);
          await t.page.getByText("18 tests pass").waitFor();
        },
      },
      {
        chapter: "Check every line", say: "This button shows what changed. Red is what was there, green is new. Go through the files one by one.",
        do: async (t) => {
          await t.note("");
          await t.click(t.page.getByRole("main").getByRole("button", { name: /free-shipping/ }));
          await t.page.getByRole("dialog").getByText("Free over $50").waitFor();
          await t.wait(1500);
          await t.click(t.page.getByRole("dialog").getByRole("button", { name: /checkout\.test/ }));
        },
      },
      {
        chapter: "Keep it", say: "Happy with it? Write what changed and commit it. If not, set it aside, and your code is as it was.",
        do: async (t) => {
          await t.type(t.page.getByLabel("What changed", { exact: true }), "Free shipping over $50");
          await t.wait(400);
          await t.click(t.page.getByRole("dialog").getByRole("button", { name: /^Commit/ }));
        },
      },
      {
        chapter: "No code yet?", say: "No code yet, or no Claude Code? Start a code project instead, with any AI, and say what you want.",
        do: async (t) => {
          await t.page.keyboard.press("Escape");
          await t.wait(400);
          await newProject(t, "GPT");
        },
      },
      { say: "It writes the app, and you try it on the spot.", do: tryApp },
      end("Stjarna is free and open source. The link is in the description."),
    ],
  },
];
