import { expect, test } from "@playwright/test";

// On an iPhone home-screen app the page runs under the clock and over the home bar, so the app pads itself by the phone's safe area.
test("the app keeps clear of a phone's notch and home bar", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  const frame = page.locator(".h-dvh:has(> main)").first();
  await expect(frame).toBeVisible();
  // No notch here, so nothing moves.
  expect(await frame.evaluate((el) => getComputedStyle(el).paddingTop)).toBe("0px");
});
