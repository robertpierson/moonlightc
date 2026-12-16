import { expect, test } from "@playwright/test";

// The app asks Android to shrink the page for the on-screen keyboard (so the message box stays right above it);
// the public website keeps the browser's default.
test("the app shrinks for the phone keyboard, the website doesn't", async ({ page }) => {
  await page.goto("/app");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /interactive-widget=resizes-content/);
  await page.goto("/");
  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute("content", /interactive-widget/);
});
