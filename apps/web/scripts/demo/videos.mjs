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
const seed = (page, more = {}) =>
  page.addInitScript((s) => {
    if (!localStorage.getItem("moonc:v1")) localStorage.setItem("moonc:v1", JSON.stringify(s));
  }, { tour: -1, chats: [], connections: [connection], lastModel: "demo:claude", ...more });
const send = (t) => t.click(t.page.getByRole("button", { name: "Send message" }));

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
      // Outside the PC app the server won't talk to a model on this computer, so the stand-in AI answers for it.
      await t.page.route("**/api/chat", (r) => {
        const body = r.request().postDataJSON();
        return r.continue({ postData: JSON.stringify({ ...body, connection: { ...body.connection, ...connection, models: body.connection.models } }) });
      });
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
];
