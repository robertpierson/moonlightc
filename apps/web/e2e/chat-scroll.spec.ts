import { expect, test, type Page } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs), so it only runs against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

async function connectMock(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
}

async function send(page: Page, text: string) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("scrolling up while a reply streams stays put, and Jump to latest brings you back", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 640 });
  await connectMock(page);

  // Enough text that the chat scrolls.
  const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n\n");
  await send(page, long);
  await expect(page.getByText("Echo from mock-fast:")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();

  // A slow reply keeps streaming for several seconds.
  await send(page, "slow");
  await expect(page.getByText(/word5\b/)).toBeVisible();

  const scroller = page.locator('div[data-slot="chat-scroll"]').first();
  const jump = page.getByRole("button", { name: "Jump to latest" });
  // A new word can land in the same instant as the scroll and pull the view back down;
  // a person would just scroll up again, so the test does too.
  await expect(async () => {
    await scroller.evaluate((el) => {
      el.scrollTop = 0;
    });
    await expect(jump).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10000 });

  // More words arrive, but the reader stays where they scrolled to.
  await expect(page.getByText(/word20\b/)).toBeAttached();
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeLessThan(50);

  await jump.click();
  await expect(jump).toBeHidden();
  await expect
    .poll(() => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight))
    .toBeLessThan(80);
});

test("a screen reader hears the finished reply once, not every word as it streams", async ({ page }) => {
  await connectMock(page);
  await send(page, "read me out");
  await expect(page.getByText("Echo from mock-fast: read me out")).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "The reply is ready." })).toHaveCount(1);
});
