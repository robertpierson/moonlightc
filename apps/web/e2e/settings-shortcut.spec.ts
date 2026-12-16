import { expect, test } from "@playwright/test";

test("Ctrl+, opens Settings", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcuts are for computers");
  await page.goto("/app");
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+Comma");
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
});
