import { expect, test, type Page } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs).
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

/** How see-through an element really is: its own opacity times every parent's. */
const shownOpacity = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).last().evaluate((el) => {
    let o = 1;
    for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    return o;
  });

// A tablet or a phone turned sideways is wider than a phone but has no mouse to hover with.
// Copy, Edit and the other message buttons used to stay invisible there, so you couldn't find them.
test("message buttons show on a wide touch screen", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch screens only");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByLabel("Message", { exact: true }).fill("hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Echo from mock-fast: hello there")).toBeVisible();

  await expect.poll(() => shownOpacity(page, "Copy")).toBe(1);
  await expect.poll(() => shownOpacity(page, "Edit and resend")).toBe(1);
});
