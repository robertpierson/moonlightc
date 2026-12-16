import { expect, test } from "@playwright/test";

test("Settings is in the command palette before any model is connected", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.goto("/app");
  // The shortcut works once the app has loaded (the message box appears).
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command, chat or model…").fill("settings");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
});

test("the phone menu button says what it opens", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone layout");
  await page.goto("/app");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
