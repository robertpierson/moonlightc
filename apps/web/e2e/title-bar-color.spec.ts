import { expect, test } from "@playwright/test";

const themeColor = (page: import("@playwright/test").Page) => page.locator('meta[name="theme-color"]').getAttribute("content");
const bodyColor = (page: import("@playwright/test").Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("the installed app's title bar color follows light and dark mode", async ({ page }) => {
  await page.goto("/app");
  // The page color fades, so compare both as they settle.
  await expect.poll(async () => (await themeColor(page)) === (await bodyColor(page))).toBe(true);
  const dark = await themeColor(page);
  await page.getByRole("button", { name: "Switch light or dark mode" }).first().click();
  await expect.poll(() => themeColor(page)).not.toBe(dark);
  // The page color fades, so compare both as they settle.
  await expect.poll(async () => (await themeColor(page)) === (await bodyColor(page))).toBe(true);
});
