import { expect, test, type Page } from "@playwright/test";
import { nav, openMenu } from "./helpers";

test.skip(!process.env.LOCAL_FAKES && !!process.env.BASE_URL, "needs the local mock provider");
test.setTimeout(90_000);

const box = (page: Page) => page.getByLabel("Message", { exact: true });
const note = (page: Page) => page.locator("[data-sonner-toast]", { hasText: "is ready" });
const tokens = async (page: Page) => Number((await page.getByTestId("tokens-used").first().textContent())!.replace(/,/g, ""));
const stored = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("moonc:v1") ?? "{}").chats ?? []) as { id: string; messages: unknown[] }[]);

const settings = async (page: Page) => {
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
};

test.beforeEach(async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
});

const ask = async (page: Page, text: string) => {
  await box(page).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("word3 ")).toBeVisible();
};

test("a reply goes on while you're in Settings, and the counter goes up with it", async ({ page, isMobile }) => {
  await ask(page, "please answer slow");
  await settings(page);
  await expect(box(page)).toHaveCount(0);
  if (!isMobile) {
    const first = await tokens(page);
    await expect.poll(() => tokens(page)).toBeGreaterThan(first + 5);
  }
  // Esc belongs to the screen you're on, not to the reply behind it.
  await page.keyboard.press("Escape");
  await expect(note(page)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByText(/word0 .*word99/)).toBeVisible();
  await expect(page.getByText(/word0 .*word99/)).toHaveCount(1);
});

test("coming back halfway shows the reply still being written, at its end", async ({ page }) => {
  await ask(page, "please answer slow");
  await settings(page);
  await page.waitForTimeout(800);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Stop generating" })).toBeVisible();
  await expect(page.getByText(/word0 .*word99/)).toBeVisible({ timeout: 20_000 });
  await expect(note(page)).toHaveCount(0);
});

test("two chats answer at the same time", async ({ page }) => {
  await ask(page, "first slow one");
  await page.keyboard.press("Control+Shift+O");
  await expect(page.getByText("word3 ")).toHaveCount(0);
  await ask(page, "second slow one");
  await expect(page.getByText(/word0 .*word99/)).toBeVisible({ timeout: 20_000 });
  await expect(note(page)).toBeVisible();
  await expect.poll(async () => (await stored(page)).filter((c) => JSON.stringify(c.messages).includes("word99")).length).toBe(2);
});

test("a chat you delete while it writes stays deleted", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the sidebar that phones keep in a menu");
  await ask(page, "please answer slow");
  await settings(page);
  await page.getByRole("button", { name: /^Options for please answer slow/ }).click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect.poll(async () => (await stored(page)).length).toBe(0);
  const at = await tokens(page);
  await page.waitForTimeout(4000);
  expect(await stored(page)).toHaveLength(0);
  // It stopped, so nothing is counted any more either.
  expect((await tokens(page)) - at).toBeLessThan(20);
  await expect(note(page)).toHaveCount(0);
});

test("a private chat is still there after a look at Settings, and gone after New chat", async ({ page }) => {
  await box(page).fill("/private");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Private chat" })).toBeVisible();
  await ask(page, "please answer slow");
  await settings(page);
  await page.waitForTimeout(500);
  await page.goBack();
  await expect(page.getByText(/word0 .*word99/)).toBeVisible({ timeout: 20_000 });
  await settings(page);
  await page.waitForTimeout(2000);
  await page.goBack();
  await expect(page.getByText(/word0 .*word99/)).toBeVisible();
  expect(await stored(page)).toHaveLength(0);
  await page.keyboard.press("Control+Shift+O");
  await expect(page.getByText(/word0/)).toHaveCount(0);
});

test("the code assistant and Orbit finish while you're elsewhere", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the sidebar that phones keep in a menu");
  await nav(page, "Hub");
  await page.getByLabel("Message Stjarna").fill("slow please");
  await page.keyboard.press("Enter");
  await expect(page.getByText("word3 ")).toBeVisible();
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Away");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("Describe a change").fill("slow");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  await expect(page.getByText(/word3\b/)).toBeVisible();
  await settings(page);
  await expect(page.getByText("Orbit's answer is ready")).toBeVisible({ timeout: 20_000 });
  const done = page.locator("[data-sonner-toast]", { hasText: "Away is ready" });
  await expect(done).toBeVisible({ timeout: 20_000 });
  await done.getByRole("button", { name: "Open" }).click();
  await expect(page.locator('section[aria-label="Code assistant"]').getByText(/word0 .*word99/)).toBeVisible();
});

test("the big counter is on the usage page", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the sidebar that phones keep in a menu");
  await ask(page, "please answer slow");
  await page.getByTitle("Every token your AIs used on this device").click();
  const board = page.getByRole("region", { name: "This month" }).getByTestId("tokens-used");
  await expect(board).toBeVisible();
  const at = Number((await board.textContent())!.replace(/,/g, ""));
  await expect.poll(async () => Number((await board.textContent())!.replace(/,/g, ""))).toBeGreaterThan(at + 5);
});

test("a chat you lock while it writes asks for the PIN before it opens again", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the sidebar that phones keep in a menu");
  await ask(page, "please answer slow");
  await page.getByRole("button", { name: /^Options for please answer slow/ }).click();
  await page.getByRole("menuitem", { name: "Lock chat" }).click();
  await page.getByLabel("PIN", { exact: true }).fill("2468");
  await page.getByLabel("PIN again").fill("2468");
  await page.getByRole("button", { name: "Save PIN" }).click();
  await expect(note(page)).toContainText("Your locked chat is ready", { timeout: 20_000 });
  await note(page).getByRole("button", { name: "Open" }).click();
  await expect(page.getByRole("button", { name: "Show locked chats" })).toBeVisible();
  await expect(page.getByText(/word0/)).toHaveCount(0);
});

test("a code chat you delete while it writes stays deleted", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the sidebar that phones keep in a menu");
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Gone");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("Describe a change").fill("hello");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  const options = page.getByRole("button", { name: "Options for chat hello" });
  await expect(options).toBeAttached({ timeout: 20_000 });
  await page.getByLabel("Describe a change").fill("slow");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  await expect(page.getByText(/word3\b/)).toBeVisible();
  await options.click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await page.waitForTimeout(12_000);
  await expect(options).toHaveCount(0);
  await expect(page.locator("[data-sonner-toast]", { hasText: "Gone is ready" })).toHaveCount(0);
});

test("hands-free talking and voice typing let go of the microphone when you leave", async ({ page }) => {
  await page.evaluate(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__open = 0;
    class Mic {
      onstart?: () => void;
      onend?: () => void;
      start() {
        w.__open = (w.__open as number) + 1;
        setTimeout(() => this.onstart?.(), 20);
      }
      stop() {
        w.__open = (w.__open as number) - 1;
        this.onend?.();
      }
      abort() {
        this.stop();
      }
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = Mic;
  });
  const open = () => page.evaluate(() => (window as unknown as { __open: number }).__open);
  await ask(page, "please answer slow");
  await page.getByRole("button", { name: "Voice typing" }).click();
  expect(await open()).toBe(1);
  await settings(page);
  await expect.poll(open).toBe(0);
  await page.goBack();
  await expect(page.getByText(/word0 .*word99/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Talk (hands-free)" }).click();
  await expect.poll(open).toBe(1);
  await settings(page);
  await expect.poll(open).toBe(0);
  await page.waitForTimeout(1000);
  expect(await open()).toBe(0);
});
