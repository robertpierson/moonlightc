import { expect, test, type Page } from "@playwright/test";
import { nav, openMenu, saveSettings } from "./helpers";

// Subscriptions opens from the command palette (it left the side list); Appearance decides whether the palette offers it.
async function paletteFor(page: Page, text: string) {
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    await openMenu(page);
    await page.getByRole("button", { name: "Search everything" }).click();
  } else await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command, chat or model…").fill(text);
}

// New installs start with a calmer app; Subscriptions is one switch away in Appearance.
test("the sidebar starts focused and Appearance brings a section back", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  await expect(page.getByRole("button", { name: "Studio", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscriptions", exact: true })).toHaveCount(0);
  if ((page.viewportSize()?.width ?? 1280) < 768) await page.keyboard.press("Escape");
  await paletteFor(page, "Subscriptions");
  await expect(page.getByRole("option", { name: "Subscriptions", exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  // On phones the palette opened over the menu: a second Escape closes the menu too.
  if ((page.viewportSize()?.width ?? 1280) < 768) {
    await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
    await page.keyboard.press("Escape");
  }

  await nav(page, "Customize");
  await page.getByRole("radio", { name: /^More/ }).click();
  await page.getByRole("switch", { name: "Show Subscriptions" }).click();
  await saveSettings(page);
  await paletteFor(page, "Subscriptions");
  await expect(page.getByRole("option", { name: "Subscriptions", exact: true })).toBeVisible();
});
