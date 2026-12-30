// Makes the Chrome Web Store images in apps/extension/store/ from the real extension (headless, nothing pops up).
// Run from the repo, with the web app running on localhost:3000: node apps/extension/scripts/store-shots.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const EXT = path.join(here, "..");
const OUT = path.join(EXT, "store");
const { chromium } = createRequire(path.join(EXT, "..", "web", "package.json"))("@playwright/test");

const SHOP = "https://shop.example/";
const SHOP_HTML = `<!doctype html><title>Lamp Shop</title><style>
body{margin:0;font:16px system-ui;color:#0b1530;background:#f6f8fb}header{padding:28px 64px;background:#fff;border-bottom:1px solid #e3e7ee;font-weight:700;font-size:22px}
main{display:grid;grid-template-columns:1.2fr 1fr;gap:48px;padding:56px 64px}.img{aspect-ratio:4/3;border-radius:20px;background:#e2e8fb;display:grid;place-items:center}.img svg{height:78%}
h1{margin:0;font-size:40px;letter-spacing:-.02em}p{color:#4f5a74;line-height:1.6}.price{font-size:28px;font-weight:600;margin:16px 0}
button{font:inherit;font-weight:600;padding:14px 26px;border-radius:999px;border:0;background:#0b1530;color:#fff}</style>
<header>Lamp Shop</header><main><div class="img"><svg viewBox="0 0 200 220" fill="none" stroke="#5b6b95" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M60 200h80M100 200v-20L62 112l58-62"/><path d="M104 34l44 40c16-14 16-34 4-46s-34-10-48 6z" fill="#ffcf99" stroke="#e39a55"/></svg></div><div><h1>Desk lamp, brushed steel</h1><div class="price">$48.00</div>
<p>Warm light, a weighted base and a 2 m cable. Ships in 2 days.</p><button>Add to cart</button></div></main>`;

const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
const worker = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker"));
const id = new URL(worker.url()).host;
await ctx.route(`${SHOP}**`, (r) => r.fulfill({ contentType: "text/html", body: SHOP_HTML }));

// 1: a shared tab, with the banner the extension shows on it.
const shop = await ctx.newPage();
await shop.goto(SHOP);
const tabId = await worker.evaluate(async () => (await chrome.tabs.query({ url: "https://shop.example/*" }))[0].id);
await worker.evaluate((t) => globalThis.mooncShare(t), tabId);
await shop.waitForSelector("#moonc-shared-banner");
await shop.screenshot({ path: path.join(OUT, "1-shared-tab.png") });

// 2: the side panel beside the shop, with the web app's chat in it, and 3: the "allow this step?" window.
// The chat needs a model, so this throwaway profile gets a made-up one. Nothing is sent anywhere.
const APP = "https://moonlightc.vercel.app";
// The panel opens the web app at its public address. Here that is the copy on this computer.
await ctx.route(`${APP}/**`, async (r) => r.fulfill({ response: await r.fetch({ url: r.request().url().replace(APP, "http://localhost:3000") }) }));
// The dev server's page waits for its live-reload connection, so that is passed on too.
await ctx.routeWebSocket(/_next\/hmr/, (ws) => {
  const real = new WebSocket(ws.url().replace("wss://moonlightc.vercel.app", "ws://localhost:3000"));
  real.binaryType = "arraybuffer";
  real.onmessage = (m) => ws.send(typeof m.data === "string" ? m.data : Buffer.from(m.data));
  ws.onMessage((m) => real.readyState === 1 && real.send(m));
});
const site = await ctx.newPage();
await site.goto(`${APP}/panel`);
await site.evaluate((state) => localStorage.setItem("moonc:v1", JSON.stringify(state)), {
  connections: [{ id: "c1", providerId: "custom", label: "My model", apiKey: "", baseURL: "http://127.0.0.1:1/v1", models: [{ id: "m1", name: "My model" }] }],
});
await site.close();
const panel = await ctx.newPage();
await panel.setViewportSize({ width: 400, height: 800 });
await panel.goto(`chrome-extension://${id}/sidepanel.html`);
const chat = panel.frameLocator("#app");
await chat.getByLabel("Message", { exact: true }).fill("Is this lamp any good for a small desk?");
await panel.evaluate(() => chrome.storage.local.set({ follow: true }));
await shop.setViewportSize({ width: 879, height: 800 });
await shop.bringToFront();
await panel.locator("#status", { hasText: "Using Lamp Shop" }).waitFor();
await chat.locator("body").evaluate((b) => b.append(Object.assign(document.createElement("style"), { textContent: "nextjs-portal{display:none}" })));
await panel.waitForTimeout(800);
const [left, right] = [await shop.screenshot(), await panel.screenshot()].map((b) => `data:image/png;base64,${b.toString("base64")}`);
const side = await ctx.newPage();
await side.setViewportSize({ width: 1280, height: 800 });
await side.setContent(`<body style="margin:0;display:flex;gap:1px;background:#c9d1dd"><img src="${left}"><img src="${right}"></body>`);
await side.screenshot({ path: path.join(OUT, "2-panel.png") });

const ask = await ctx.newPage();
await ask.setViewportSize({ width: 440, height: 190 });
await ask.goto(`chrome-extension://${id}/confirm.html?${new URLSearchParams({ id: "x", what: 'click "Add to cart"', site: "shop.example" })}`);
await ask.waitForTimeout(600);
const png = (await ask.screenshot()).toString("base64");
await side.setContent(`<body style="margin:0;height:800px;display:grid;place-items:center;background:linear-gradient(180deg,#cdd6e6,#f4f6fa)">
  <img src="data:image/png;base64,${png}" style="width:660px;border-radius:16px;box-shadow:0 30px 80px -20px rgba(11,21,48,.45)"></body>`);
await side.screenshot({ path: path.join(OUT, "3-confirm.png") });

// Small promo tile, 440x280.
const tile = await ctx.newPage();
await tile.setViewportSize({ width: 440, height: 280 });
await tile.setContent(`<body style="margin:0;height:280px;display:grid;place-items:center;font:600 30px system-ui;letter-spacing:-.02em;color:#0b1530;background:linear-gradient(180deg,#cdd6e6,#f4f6fa)">
  <div style="display:flex;gap:16px;align-items:center"><img src="data:image/png;base64,${fs.readFileSync(path.join(EXT, "icons", "128.png")).toString("base64")}" width="72" height="72">Stjarna</div></body>`);
await tile.waitForTimeout(500);
await tile.screenshot({ path: path.join(OUT, "promo-440x280.png") });

await ctx.close();
console.log("ok");
