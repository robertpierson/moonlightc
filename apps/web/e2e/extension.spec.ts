import path from "node:path";
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from "@playwright/test";

// Loads the real (unpacked) Chrome extension. Desktop Chromium only; it needs its own browser profile.
test.skip(({ isMobile }) => isMobile, "Chrome extensions are desktop-only");
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

const EXT = path.resolve(__dirname, "../../extension");
const SHOP = "https://shop.example/";
const SHOP_HTML = `<!doctype html><title>Moon Shop</title><h1>Moon Shop</h1><p id="msg">Welcome</p>
<button onclick="document.getElementById('msg').textContent='Hi there!'">Say hi</button>
<button onclick="document.getElementById('msg').textContent='Bought!'">Buy now</button>`;

// Each step waits on a model reply plus the extension; give it room when the whole suite runs in parallel.
const slow = expect.configure({ timeout: 15_000 });

let context: BrowserContext;
let worker: Worker;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext("", { channel: "chromium", headless: true, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  await context.route(`${SHOP}**`, (r) => r.fulfill({ contentType: "text/html", body: SHOP_HTML }));
});
test.afterAll(() => context?.close());

/** Clicks Allow or Deny in the extension's window. The window closes itself right away, so wait for that instead of
 * letting the click race it (the click lands; the "page closed" error was only the race). */
async function answer(prompt: Page, name: "Allow" | "Deny") {
  await prompt.getByRole("button", { name }).waitFor();
  // The click closes the prompt window, so the evaluate call can lose its page
  // before it returns. That is the expected outcome, not a failure.
  await Promise.all([
    prompt.waitForEvent("close"),
    prompt
      .getByRole("button", { name })
      .evaluate((b: HTMLElement) => b.click())
      .catch((e: Error) => {
        if (!/closed/.test(e.message)) throw e;
      }),
  ]);
}

async function send(app: Page, text: string) {
  await app.getByLabel("Message", { exact: true }).fill(text);
  await app.getByRole("button", { name: "Send message" }).click();
}

/** Connects the mock model from the form that's open. The browser profile keeps it, so once is enough for the file. */
let connected = false;
async function connect(app: Page) {
  if (connected) return;
  await app.getByRole("button", { name: "Connect a model" }).click();
  await app.getByLabel("Provider", { exact: true }).click();
  await app.getByRole("option", { name: /Custom/ }).click();
  await app.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await app.getByRole("button", { name: "Check key and connect" }).click();
  await slow(app.getByText("2 models unlocked")).toBeVisible();
  await app.keyboard.press("Escape");
  connected = true;
}

test("the AI reads a shared tab, clicks, and risky clicks wait for the person", async ({ baseURL }) => {
  const shop = await context.newPage();
  await shop.goto(SHOP);
  const app = await context.newPage();
  await app.goto(`${baseURL}/app`);
  await slow(app.locator("html")).toHaveAttribute("data-moonc-extension", /\d/);

  // Browser tabs are a Cowork thing. Nothing is shared yet: the AI is told to ask for a tab.
  await app.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Cloud" }).click();
  await connect(app);
  await send(app, "read my tab");
  await slow(app.locator('[data-role="assistant"]').last()).toContainText("No tab is shared");

  // Share the shop tab (what "Use the tab I'm on" in the side panel does).
  await worker.evaluate(async (url) => {
    const g = globalThis as unknown as { chrome: { tabs: { query: (q: object) => Promise<{ id: number }[]> } }; mooncShare: (id: number) => Promise<void> };
    const [tab] = await g.chrome.tabs.query({ url: `${url}*` });
    await g.mooncShare(tab.id);
  }, SHOP);

  await send(app, "read my tab");
  await slow(app.getByText("Read a shared tab").first()).toBeVisible();
  await slow(app.locator('[data-role="assistant"]').last()).toContainText("Moon Shop");

  await send(app, "click say hi");
  await slow(shop.locator("#msg")).toHaveText("Hi there!");

  // "Buy now" is risky: the extension asks in its own window (web pages can't draw over it), and Deny is the default.
  let ask = context.waitForEvent("page");
  await send(app, "buy it");
  let prompt = await ask;
  await slow(prompt.getByRole("heading")).toHaveText('The AI wants to click "Buy now"');
  await answer(prompt, "Deny");
  await slow(app.locator('[data-role="assistant"]').last()).toContainText("said no");
  await slow(shop.locator("#msg")).toHaveText("Hi there!");

  ask = context.waitForEvent("page");
  await send(app, "buy it");
  prompt = await ask;
  await answer(prompt, "Allow");
  await slow(shop.locator("#msg")).toHaveText("Bought!");
  await slow(app.locator('[data-role="assistant"]').last()).toContainText("Buy now");
});

test("the side panel is a chat that uses the tab you're on, only while its switch is on", async ({ baseURL }) => {
  const app = await context.newPage();
  await app.goto(`${baseURL}/app`);
  if (!connected) await app.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Cloud" }).click();
  await connect(app);
  await app.close();

  // The test above leaves its tab shared.
  await worker.evaluate(() => (globalThis as unknown as { mooncStop: () => Promise<void> }).mooncStop());
  const shop = await context.newPage();
  await shop.goto(SHOP);
  // Chrome only opens the real side panel on a real click on the toolbar, so its page is opened as a tab here.
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 400, height: 860 });
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html?app=${encodeURIComponent(baseURL!)}`);
  const chat = panel.frameLocator("#app");
  const last = chat.locator('[data-role="assistant"]').last();
  const ask = async (text: string) => {
    // The shop is the tab in front, as it is when the panel sits beside it.
    await shop.bringToFront();
    await chat.getByLabel("Message", { exact: true }).fill(text);
    // Here the panel is a tab behind the shop, and Playwright's mouse clicks can get lost in a tab that isn't in front
    // (any page, even a bare form). The real panel is always on screen. So send the form itself.
    const button = chat.getByRole("button", { name: "Send message" });
    await expect(button).toBeEnabled();
    await button.evaluate((b: HTMLButtonElement) => b.form!.requestSubmit(b));
  };
  const flip = async () => {
    await panel.bringToFront();
    await follow.click();
  };

  // The model connected in the full app is ready here too, and only the chat is shown.
  await slow(chat.getByRole("button", { name: "Sum up this page" })).toBeVisible();
  await expect(chat.getByRole("button", { name: "Connect a model" })).toHaveCount(0);
  await expect(chat.getByRole("group", { name: "Mode" })).toHaveCount(0);

  // Off until the person turns it on, and the web page inside can't turn it on.
  const follow = panel.getByRole("switch", { name: "Use the tab I'm on" });
  await expect(follow).not.toBeChecked();
  const refused = await panel.frames()[1].evaluate(
    () =>
      new Promise((done) => {
        addEventListener("message", (e) => e.data?.source === "moonc-ext" && e.data.id === "x" && done(e.data.error));
        postMessage({ source: "moonc-app", id: "x", method: "follow", params: { on: true } }, location.origin);
      }),
  );
  expect(refused).toMatch(/No tab is shared|Unknown request/);
  await expect(follow).not.toBeChecked();
  await ask("read my tab");
  await slow(last).toContainText("No tab is shared");

  await flip();
  await expect(follow).toBeChecked();
  await ask("read my tab");
  await slow(last).toContainText("Moon Shop");
  await slow(shop.locator("#moonc-shared-banner")).toHaveCount(1);
  await slow(panel.locator("#status")).toHaveText("Using Moon Shop");
  await ask("click say hi");
  await slow(shop.locator("#msg")).toHaveText("Hi there!");
  // The page changes before the answer is finished, and a message can't go out until it is.
  await slow(last).toContainText("Tool says");
  await slow(chat.getByRole("button", { name: "Stop generating" })).toHaveCount(0);
  if (process.env.CALL_SHOT) await panel.screenshot({ path: "shots/panel.png" });

  // Off means off for every tab: the banners go, and the next message doesn't pick a tab up again.
  const other = await context.newPage();
  await other.goto(`${SHOP}other`);
  await worker.evaluate(async (url) => {
    const g = globalThis as unknown as { chrome: { tabs: { query: (q: object) => Promise<{ id: number }[]> } }; mooncShare: (id: number) => Promise<void> };
    await g.mooncShare((await g.chrome.tabs.query({ url }))[0].id);
  }, `${SHOP}other`);
  await slow(other.locator("#moonc-shared-banner")).toHaveCount(1);
  await flip();
  await slow(shop.locator("#moonc-shared-banner")).toHaveCount(0);
  await slow(other.locator("#moonc-shared-banner")).toHaveCount(0);
  await other.close();
  await ask("read my tab");
  await slow(last).toContainText("No tab is shared");
});

test("only the side panel's page may be framed, and only by this extension", async ({ baseURL }) => {
  const id = new URL(worker.url()).host;
  const csp = async (path: string) => (await context.request.get(`${baseURL}${path}`)).headers()["content-security-policy"];
  expect(await csp("/panel")).toBe(`frame-ancestors 'self' chrome-extension://${id}`);
  expect(await csp("/app")).toBe("frame-ancestors 'self'");
});

test("while it works: blue edge, a MoonlightC tab group, menus that open, and a tab of its own", async ({ baseURL }) => {
  await context.route("https://tools.example/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: `<!doctype html><title>Tools</title><p id="out">none</p>
<div role="button" tabindex="0" id="menu">Open menu</div>
<select aria-label="Size"><option>Small</option><option>Large</option></select>
<div contenteditable="true" aria-label="Note" style="min-height:20px"></div>
<div style="height:4000px"></div>
<script>menu.addEventListener("pointerdown",()=>out.textContent="menu open")</script>`,
    }),
  );
  type G = {
    chrome: {
      tabs: { query: (q: object) => Promise<{ id: number; groupId: number }[]>; get: (id: number) => Promise<{ groupId: number }> };
      tabGroups: { get: (id: number) => Promise<{ title: string; color: string }> };
      storage: { local: { set: (o: object) => Promise<void> } };
    };
    mooncShare: (id: number) => Promise<void>;
    mooncStop: () => Promise<void>;
    mooncApp: (method: string, params?: object, inPanel?: boolean) => Promise<Record<string, unknown>>;
  };
  const app = (method: string, params?: object, inPanel?: boolean) => worker.evaluate(([m, p, i]) => (globalThis as unknown as G).mooncApp(m as string, p as object, i as boolean), [method, params, inPanel] as const);
  const groupOf = (url: string) =>
    worker.evaluate(async (u) => {
      const g = globalThis as unknown as G;
      const [tab] = await g.chrome.tabs.query({ url: u });
      return tab.groupId === -1 ? null : g.chrome.tabGroups.get(tab.groupId).then((x) => `${x.title} ${x.color}`);
    }, url);

  await worker.evaluate(() => (globalThis as unknown as G).mooncStop());
  const page = await context.newPage();
  await page.goto("https://tools.example/");
  await worker.evaluate(() => (globalThis as unknown as G).chrome.storage.local.set({ follow: true }));
  await page.bringToFront();
  expect(await app("begin", undefined, true)).toMatchObject({ shared: true, follow: true, tab: { title: "Tools" } });
  const host = page.locator("#moonc-shared-banner");
  await expect(host).toHaveAttribute("data-working", "true");
  expect(await groupOf("https://tools.example/")).toBe("MoonlightC blue");

  await app("click", { text: "Open menu" });
  await expect(page.locator("#out")).toHaveText("menu open");
  if (process.env.CALL_SHOT) await page.screenshot({ path: "shots/glow.png" });
  await app("type", { text: "Size", value: "large" });
  await expect(page.getByLabel("Size")).toHaveValue("Large");
  expect(await app("type", { text: "Size", value: "Huge" })).toMatchObject({ error: expect.stringContaining("Small, Large") });
  await app("type", { text: "Note", value: "hello there" });
  await expect(page.getByLabel("Note")).toHaveText("hello there");
  await app("scroll", { direction: "down" });
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(200);

  // A tab of its own joins the group; the page you're on doesn't move.
  expect(await app("navigate", { url: "https://tools.example/two", newTab: true })).toMatchObject({ opened: "https://tools.example/two" });
  expect(page.url()).toBe("https://tools.example/");
  expect(await groupOf("https://tools.example/two")).toBe("MoonlightC blue");

  await app("end");
  await expect(host).toHaveAttribute("data-working", "false");
  await worker.evaluate(() => (globalThis as unknown as G).mooncStop());
  await worker.evaluate(() => (globalThis as unknown as G).chrome.storage.local.set({ follow: false }));
  await expect(host).toHaveCount(0);
  expect(await groupOf("https://tools.example/")).toBeNull();
  // Off means it can't open tabs either.
  await expect(app("navigate", { url: "https://tools.example/three", newTab: true })).rejects.toThrow(/No tab is shared/);
  // Baseline of the server's side: the sign-in is only handed to MoonlightC's own page.
  expect((await context.request.get(`${baseURL}/api/panel-session`)).status()).toBe(403);
});
