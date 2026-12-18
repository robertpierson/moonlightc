import { expect, test } from "@playwright/test";

test("the command palette jumps to any section", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command, chat or model…").fill("studio");
  await expect(page.getByRole("option", { name: "Studio" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle(/Studio|MoonlightC/);
  await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Studio" })).toHaveAttribute("aria-current", "page");

  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command, chat or model…").fill("code");
  await page.getByRole("option", { name: "Code" }).click();
  await expect(page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Code" })).toHaveAttribute("aria-current", "page");
});
