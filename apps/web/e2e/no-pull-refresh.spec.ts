import { expect, test } from "@playwright/test";

test("lists in the app don't pass a pull-down on to the page (no pull to refresh mid-chat)", async ({ page }) => {
  await page.goto("/app");
  await expect(page.locator("main")).toBeVisible();
  const scrollers = page.locator("main .overflow-y-auto");
  await expect(scrollers.first()).toBeAttached();
  const values = await scrollers.evaluateAll((els) => els.map((e) => getComputedStyle(e).overscrollBehaviorY));
  expect(values.length).toBeGreaterThan(0);
  expect(new Set(values)).toEqual(new Set(["contain"]));
});
