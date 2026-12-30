// Films the real web app for the Learn page's lessons, and takes the screenshots used on the website.
// Needs: the app running with MOONC_ALLOW_PRIVATE_URLS=1 (BASE, default http://localhost:3000) and scripts/demo/demo-ai.mjs
// on :4011. Headless. For each lesson writes <out>/<lesson>/ frames + frames.txt (ffmpeg concat list) + steps.json
// (seconds where each step starts), and screenshots to <out>/shots/. scripts/demo/README.md has the ffmpeg step.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const out = process.argv[2];
const only = process.argv[3]?.split(","); // optional: film just these lessons (the connect lesson always runs first)
const BASE = process.env.BASE ?? "http://localhost:3000";
fs.mkdirSync(path.join(out, "shots"), { recursive: true });
// A smaller window filmed at 2x: the app's text comes out large enough to read when the film is shown small.
const W = +(process.env.W ?? 960);
const H = +(process.env.H ?? 600);
const SCALE = 2;
const browser = await chromium.launch({ channel: "chromium", headless: true });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, colorScheme: "light" });
// The calendar looks best early in a month, so the page believes it is Monday, December 7. The dev badge stays out of shot.
await page.addInitScript(() => {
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
  addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: "nextjs-portal{display:none}" })));
});
const pause = (ms) => page.waitForTimeout(ms);
page.setDefaultTimeout(10_000);
const shot = (name) => page.screenshot({ path: path.join(out, "shots", `${name}.png`), style: "[data-sonner-toaster]{display:none}" });
const type = (loc, text) => loc.pressSequentially(text, { delay: 34 });
const box = () => page.getByLabel("Message", { exact: true });
const settings = () => page.getByRole("button", { name: "Settings", exact: true });
/** Settings, then its tab, then the page in it (a tab with one page has no second step). */
const settingsPage = async (tab, name) => {
  await settings().click();
  await pause(700);
  await page.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: new RegExp(`^(${tab}|${name})$`) }).click();
  await pause(500);
  const pages = page.getByRole("navigation", { name: `${tab} pages` });
  if (await pages.count()) await pages.getByRole("button", { name, exact: true }).click();
};
const startMenu = async (item) => {
  await page.getByRole("button", { name: "More ways to start" }).click();
  await pause(700);
  await page.getByRole("menuitem", { name: item }).click();
};

/** Films one lesson: `step(n)` marks where step n starts. */
async function film(name, run) {
  const dir = path.join(out, name);
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const file = `f${String(frames.length).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, "base64"));
    frames.push({ file, t: metadata.timestamp });
    await cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: W * SCALE, maxHeight: H * SCALE, everyNthFrame: 1 });
  const marks = [];
  await pause(500);
  try {
    await run((n) => (marks[n] = Date.now() / 1000));
  } catch (e) {
    await shot(`failed-${name}`);
    console.log(`FAILED ${name}: ${e.message.split("\n")[0]}`);
  }
  await pause(1200);
  await cdp.send("Page.stopScreencast");
  await cdp.detach();
  if (!frames.length) return;
  const lines = [];
  frames.forEach((f, i) => {
    const next = frames[i + 1]?.t ?? f.t + 0.5;
    lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
  });
  lines.push(`file '${frames.at(-1).file}'`);
  fs.writeFileSync(path.join(dir, "frames.txt"), lines.join("\n"));
  const t0 = frames[0].t;
  fs.writeFileSync(path.join(dir, "steps.json"), JSON.stringify(marks.map((m) => +Math.max(0, m - t0).toFixed(2))));
  console.log(`${name}: ${frames.length} frames, ${(frames.at(-1).t - t0).toFixed(1)} s, steps ${marks.length}`);
}
const want = (name) => !only || only.includes(name);

// 1. Connect a model (always filmed: every other lesson needs the connection).
await page.goto(`${BASE}/app`);
await box().waitFor();
await pause(800);
await film("connect", async (step) => {
  step(0);
  await page.getByRole("button", { name: "Connect a model" }).click();
  await pause(1600);
  step(1);
  await page.getByLabel("Provider", { exact: true }).click();
  await pause(1800);
  await page.getByRole("option", { name: /Custom/ }).click();
  await pause(600);
  step(2);
  await type(page.getByLabel("Base URL"), "http://127.0.0.1:4011/v1");
  await pause(400);
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await page.getByText("3 models unlocked").waitFor({ timeout: 15000 });
  await pause(1600);
  await page.keyboard.press("Escape");
  await pause(500);
  step(3);
  await box().click();
  await type(box(), "Plan a 3-day trip to Chicago on a budget");
  await page.getByRole("button", { name: "Send message" }).click();
  await page.getByText("Ventra day pass").waitFor({ timeout: 30000 });
});
await shot("chat");
// Name the stand-in connection honestly in the model menu (otherwise it shows the server's address).
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem("moonc:v1") ?? "{}");
  for (const c of s.connections ?? []) c.label = "Sample answers";
  localStorage.setItem("moonc:v1", JSON.stringify(s));
});
await page.reload();
await box().waitFor();
// Back into the trip chat, so the next lesson continues the same conversation.
await page.getByRole("region", { name: "Recent" }).getByText("Chicago trip on a budget").first().click();
await page.getByText("Ventra day pass").waitFor();
await pause(800);

if (want("switch"))
  await film("switch", async (step) => {
    step(0);
    await page.getByRole("combobox", { name: "Choose model" }).click();
    await pause(1500);
    await shot("models");
    step(1);
    await page.getByRole("option", { name: /^gpt/ }).click();
    await pause(700);
    step(2);
    await box().click();
    await type(box(), "Make it a packing list");
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByText("Sunglasses for the beach day").waitFor({ timeout: 30000 });
  });

if (want("projects"))
  await film("projects", async (step) => {
    step(0);
    await startMenu(/^New folder/);
    await pause(500);
    await type(page.getByPlaceholder("Folder name"), "Study buddy");
    await page.keyboard.press("Enter");
    await pause(900);
    step(1);
    await page.getByRole("button", { name: /^Study buddy/ }).first().hover();
    await page.getByRole("button", { name: "Folder settings for Study buddy" }).click();
    await pause(900);
    await page.getByRole("button", { name: "Edit project" }).click();
    await pause(600);
    await type(page.getByLabel(/^Instructions for every chat/), "Explain things simply and end with one quiz question.");
    await pause(500);
    await shot("projects");
    await page.getByRole("button", { name: "Save project" }).click();
    await pause(900);
    step(2);
    await page.getByRole("button", { name: /^New (chat|session) in this project/ }).first().click();
    await box().waitFor();
    await pause(500);
    await box().click();
    await type(box(), "How do volcanoes erupt?");
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByText("why does magma rise").waitFor({ timeout: 30000 });
  });

if (want("code"))
  await film("code", async (step) => {
    step(0);
    await startMenu(/^New code project/);
    await pause(400);
    await type(page.getByRole("dialog").getByLabel("Name"), "Tip calculator");
    await page.getByRole("button", { name: "Create project" }).click();
    await pause(800);
    step(1);
    const ask = page.getByLabel("Describe a change");
    await ask.click();
    await type(ask, "Build a tip calculator that splits the bill");
    await page.getByRole("button", { name: "Send to code assistant" }).click();
    await page.getByText("Built a tip calculator").first().waitFor({ timeout: 30000 });
    await pause(1200);
    step(2);
    await page.getByRole("tab", { name: "Preview" }).click();
    const app = page.getByTestId("code-preview").frameLocator("iframe").first();
    await app.getByRole("heading", { name: "Tip calculator" }).waitFor({ timeout: 60000 });
    await pause(1200);
    await shot("code");
    await app.getByRole("button", { name: "20%" }).click();
    await pause(700);
    await app.getByLabel("People").fill("3");
    await pause(1500);
    await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Chat" }).click();
    await pause(500);
  });

if (want("private"))
  await film("private", async (step) => {
    step(0);
    await startMenu(/^New private chat/);
    await pause(1500);
    await shot("private");
    step(1);
    await box().click();
    await type(box(), "Help me write a birthday message for my sister");
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByText("borrowed sweater").waitFor({ timeout: 30000 });
    await pause(1500);
    step(2);
    await page.getByRole("button", { name: "New", exact: true }).first().click();
    await pause(1800);
  });

if (want("memory"))
  await film("memory", async (step) => {
    step(0);
    await settingsPage("Memory", "Memory");
    await pause(1200);
    const toggle = page.getByLabel("Let the AI remember things");
    if (!(await toggle.isChecked())) {
      await toggle.click();
      await pause(700);
      await page.getByRole("button", { name: "Save changes" }).click();
    }
    await pause(900);
    step(1);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await type(page.getByLabel("New memory"), "I'm vegetarian and I live in Chicago.");
    await page.keyboard.press("Enter");
    await page.getByRole("list", { name: "Memories" }).waitFor();
    await pause(700);
    const save = page.getByRole("button", { name: "Save changes" });
    if (await save.isVisible()) await save.click();
    await pause(1500);
    await shot("memory");
    step(2);
    await page.getByRole("button", { name: "Delete memory" }).first().click();
    await pause(1800);
    await page.keyboard.press("Escape");
    await pause(400);
  });

if (want("theme"))
  await film("theme", async (step) => {
    step(0);
    await settingsPage("Appearance", "Appearance");
    await pause(1200);
    step(1);
    const radios = page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio");
    const n = await radios.count();
    for (let i = 1; i < Math.min(n, 4); i++) {
      await radios.nth(i).click();
      await pause(1300);
    }
    await shot("theme");
    step(2);
    await radios.nth(0).click();
    await pause(900);
    await page.getByRole("button", { name: "Save changes" }).click();
    await pause(1200);
    await page.keyboard.press("Escape");
  });

// The newer parts of the app. Orbit's list and calendar are filled with sample jobs first.
const reloadWith = async (url, fill) => {
  await page.evaluate(fill ?? (() => {}));
  await page.goto(`${BASE}${url}`);
  await pause(1500);
};

if (want("effort"))
  await film("effort", async (step) => {
    await reloadWith("/app");
    await box().waitFor();
    step(0);
    await page.getByRole("button", { name: /^Effort:/ }).click();
    await pause(1200);
    step(1);
    const bar = page.getByRole("slider", { name: "Effort" });
    const b = await bar.boundingBox();
    await page.mouse.move(b.x + 6, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width - 4, b.y + b.height / 2, { steps: 60 });
    await pause(700);
    await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2, { steps: 24 });
    await pause(500);
    // Rests on Ultra, so the message below shows its lights.
    await page.mouse.move(b.x + b.width - 4, b.y + b.height / 2, { steps: 24 });
    await page.mouse.up();
    await pause(1800);
    await shot("effort");
    step(2);
    await page.keyboard.press("Escape");
    await pause(400);
    await box().click();
    await type(box(), "How do volcanoes erupt?");
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByText("why does magma rise").waitFor({ timeout: 30000 });
  });

if (want("orbit"))
  await film("orbit", async (step) => {
    await reloadWith("/app?open=hub", () => {
      const at = (d, h) => {
        const x = new Date();
        x.setDate(x.getDate() + d);
        return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}T${h}`;
      };
      const tasks = [
        ["Call the dentist", 1, "10:00"],
        ["Send Maya the invoice", 2, "09:30"],
        ["Pick up the cake", 4, "16:00"],
        ["Renew the passport", 9, "12:00"],
      ].map(([text, d, h], i) => ({ id: `s${i}`, text, due: at(d, h), createdAt: Date.now() }));
      localStorage.setItem("moonc:hub", JSON.stringify({ tasks }));
    });
    step(0);
    const talk = page.getByLabel("Message Stjarna");
    await talk.waitFor();
    await talk.click();
    await type(talk, "How do volcanoes erupt? Keep it short for my class.");
    await page.keyboard.press("Enter");
    await page.getByText("why does magma rise").first().waitFor({ timeout: 30000 });
    await pause(1200);
    await shot("orbit");
    step(1);
    await page.getByRole("complementary", { name: "Tasks" }).getByRole("button", { name: "Calendar" }).click();
    await page.getByRole("group", { name: "Days" }).waitFor();
    await pause(1200);
    await shot("calendar");
    step(2);
    const form = page.getByRole("region", { name: new Date(2026, 11, 7).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) });
    await type(form.getByLabel("What"), "Sum up the week's AI news");
    await form.getByLabel("How often").click();
    await pause(700);
    await page.getByRole("option", { name: /^Every week/ }).first().click();
    await pause(500);
    await form.getByRole("button", { name: "Add", exact: true }).click();
    await pause(2200);
    await shot("calendar");
  });

// Screens only the PC app has. The page is the real one; the PC side (a sample folder, a sample export) is a stand-in.
if (["folder", "import", "local"].some(want)) {
  const pc = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, colorScheme: "light" });
  pc.setDefaultTimeout(10_000);
  await pc.addInitScript(() => {
    const quiet = (known = {}) => new Proxy(known, { get: (t, k) => (k in t ? t[k] : String(k).startsWith("on") ? () => () => {} : async () => undefined) });
    const folder = "C:\\Code\\candle-shop";
    const files = [
      { path: "src/checkout.ts", state: "changed", added: 6, removed: 2 },
      { path: "src/checkout.test.ts", state: "new", added: 18, removed: 0 },
      { path: "src/cart.tsx", state: "changed", added: 3, removed: 1 },
    ];
    let hear = () => {};
    const chats = [{ uuid: "55555555-5555-4555-8555-555555555555", name: "Bread for beginners", updated_at: "2026-10-01T10:00:00Z", chat_messages: [{ sender: "human", text: "How long to proof?" }] }];
    window.moonc = {
      platform: "win32",
      version: "0.7.9",
      hardware: async () => ({ ramGB: 32, cores: 8, gpus: [] }),
      // A PC with a 12 GB graphics card and 32 GB of memory. Sizes are the real downloads (Dec 30, 2026).
      engine: quiet({
        status: async () => ({ installed: true, backend: "cuda", running: false, port: 39391 }),
        models: async () => [{ id: "stj/qwen3.5-9b", name: "qwen3.5:9b", size: 6.6e9, source: "moonlightc" }],
        size: async (name) => ({ name, size: { "qwen3.5:9b": 6.6e9, "muse-glimmer-1.5:30b": 17.4e9, "huihui_ai/qwen3.5-abliterated:9b": 6.6e9, "huihui_ai/qwen3-abliterated:14b": 9e9, "huihui_ai/gemma-4-abliterated:12b": 7.6e9, "huihui_ai/Qwen3.6-abliterated:35b": 23.9e9, "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q3_K_XL": 31.8e9 }[name] ?? 21.9e9 }),
        fit: async (bytes) => ({ where: bytes < 9.6e9 ? "gpu" : "split", fits: true, vramGB: 12, ramGB: 32 }),
      }),
      ...Object.fromEntries(["projects", "mini", "clipboard"].map((k) => [k, quiet()])),
      computer: quiet({ status: async () => ({ active: false }) }),
      remote: quiet({ state: async () => [], grants: async () => [], audit: async () => [] }),
      device: { info: async () => ({ id: "d1", name: "Home PC" }) },
      exports: { find: async () => (location.hash === "#import" ? [{ id: "e1", name: "conversations.json" }] : []), read: async () => new TextEncoder().encode(JSON.stringify(chats)) },
      settings: quiet({ clearWindow: false, get: async () => ({ openAtLogin: false, keepRunning: false }) }),
      secrets: { get: async () => null, set: async () => {} },
      keys: { scan: async () => [] },
      notify: async () => {},
      onDeepLink: () => () => {},
      ollama: { status: async () => ({ installed: false, running: false, models: [] }) },
      terminals: quiet({ tools: async () => [] }),
      files: { grants: async () => [folder], grant: async () => [folder], audit: async () => [] },
      claude: {
        status: async () => ({ installed: true, version: "2.1.0" }),
        onEvent: (cb) => ((hear = cb), () => {}),
        onTool: () => () => {},
        stop: async () => true,
        signIn: async () => true,
        run: async (id) => {
          setTimeout(() => {
            hear(id, JSON.stringify({ type: "assistant", session_id: "s1", message: { content: [{ type: "text", text: "Shipping is free over $50 now, and the cart says how much is left to go. I added a test for both. **18 tests pass.**" }] } }));
            hear(id, JSON.stringify({ type: "result", subtype: "success", session_id: "s1" }));
          }, 600);
          return true;
        },
      },
      repo: {
        trust: async () => true,
        status: async () => ({ root: folder, branch: "free-shipping", files }),
        diff: async (_f, p) => `diff --git a/${p} b/${p}\n--- a/${p}\n+++ b/${p}\n@@ -8,6 +8,10 @@\n export function shipping(cart: Cart) {\n-  return 4.99;\n+  const total = subtotal(cart);\n+  // Free over $50, after discounts.\n+  if (total >= 50) return 0;\n+  return 4.99;\n }\n`,
        commit: async () => "abc1234",
        putAside: async () => {},
        bringBack: async () => {},
      },
    };
  });
  const save = (name) => pc.screenshot({ path: path.join(out, "shots", `${name}.png`) });
  const hide = () => pc.addStyleTag({ content: "nextjs-portal{display:none}" });
  if (want("folder")) {
    await pc.goto(`${BASE}/app`);
    await hide();
    await pc.getByRole("combobox", { name: "Choose model" }).click();
    await pc.getByRole("option", { name: /Claude|Sonnet|Opus/ }).first().click();
    const main = pc.getByRole("main");
    await main.getByRole("button", { name: "Pick a folder to work in" }).click();
    await pc.getByRole("menuitem", { name: /candle-shop/ }).click();
    await pc.getByLabel("Message", { exact: true }).fill("Make shipping free over $50");
    await pc.getByRole("button", { name: "Send message" }).click();
    await pc.getByText("18 tests pass").waitFor();
    await main.getByRole("button", { name: /free-shipping/ }).click();
    await pc.getByRole("dialog").getByText("Free over $50").waitFor();
    await pc.waitForTimeout(900);
    await save("folder");
  }
  if (want("import")) {
    await pc.goto(`${BASE}/app?new#import`);
    await hide();
    await pc.getByRole("button", { name: "Bring them in" }).waitFor();
    await pc.waitForTimeout(900);
    await save("import");
    await pc.goto(`${BASE}/app?open=settings`);
    await hide();
    await pc.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: "Privacy & data" }).click();
    await pc.getByRole("button", { name: "Find on this PC" }).waitFor();
    await pc.waitForTimeout(700);
    await save("import-chats");
  }
  if (want("local")) {
    await pc.evaluate(() => localStorage.setItem("moonc:abliterated-on", "1"));
    await pc.goto(`${BASE}/app?open=settings`);
    await hide();
    await pc.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: "Models" }).click();
    await pc.getByRole("navigation", { name: "Models pages" }).getByRole("button", { name: "Local models" }).click();
    await pc.getByText("17.4 GB").waitFor();
    await pc.waitForTimeout(700);
    await save("local");
    await pc.getByRole("heading", { name: "Abliterated models" }).evaluate((e) => e.scrollIntoView({ block: "start" }));
    await pc.waitForTimeout(400);
    await save("abliterated-models");
  }
  await pc.close();
}

// The first screen, before any key is added.
if (want("free-key")) {
  const fresh = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, colorScheme: "light" })).newPage();
  // A computer that can't run the built-in AI, as most can't.
  await fresh.addInitScript(() => Object.defineProperty(Navigator.prototype, "gpu", { configurable: true, get: () => ({ requestAdapter: async () => null }) }));
  await fresh.goto(`${BASE}/app`);
  await fresh.addStyleTag({ content: "nextjs-portal{display:none}" });
  await fresh.getByText("Get a free AI in about a minute").waitFor();
  await fresh.waitForTimeout(900);
  await fresh.screenshot({ path: path.join(out, "shots", "free-key.png") });
  await fresh.context().close();
}

for (const [name, tab, title] of [["plugins", "Add-ons", "Plugins & mods"], ["connections", "Add-ons", "Connectors"]]) {
  if (!want(name)) continue;
  try {
    await page.goto(`${BASE}/app`);
    await box().waitFor();
    await settingsPage(tab, title);
    await pause(1500);
    await shot(name);
  } catch (e) {
    console.log(`no shot ${name}: ${e.message.split("\n")[0]}`);
  }
}
await browser.close();
