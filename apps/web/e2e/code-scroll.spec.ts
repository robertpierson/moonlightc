import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL && !process.env.LOCAL_FAKES, "needs the local mock provider");

test("Code: scrolling up while the assistant writes stays put", async ({ page, isMobile }) => {
  test.skip(isMobile, "the side-by-side Code layout is for computers");
  await page.setViewportSize({ width: 1280, height: 560 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Scroll");
  await page.getByRole("button", { name: "Create project" }).click();

  // Enough text that the assistant panel scrolls.
  const box = page.getByLabel("Describe a change");
  await box.fill(Array.from({ length: 30 }, (_, i) => `line ${i}`).join("\n\n"));
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  await expect(page.getByText(/Echo from/)).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: "Send to code assistant" })).toBeVisible();

  // A slow reply keeps streaming for several seconds.
  await box.fill("slow");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  await expect(page.getByText(/word5\b/)).toBeVisible();

  const scroller = page.locator('section[aria-label="Code assistant"] div.overflow-y-auto').first();
  await scroller.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(page.getByText(/word20\b/)).toBeAttached();
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeLessThan(50);
});
