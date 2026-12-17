import { expect, test } from "@playwright/test";
import { nav, openMenu, saveSettings } from "./helpers";

// New installs start with a calmer sidebar; Subscriptions and Community are one switch away in Appearance.
test("the sidebar starts focused and Appearance brings a section back", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  await expect(page.getByRole("button", { name: "Studio", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Subscriptions", exact: true })).toHaveCount(0);
  if ((page.viewportSize()?.width ?? 1280) < 768) await page.keyboard.press("Escape");

  await nav(page, "Customize");
  await page.getByRole("radio", { name: /^More/ }).click();
  await page.getByRole("switch", { name: "Show Subscriptions" }).click();
  await saveSettings(page);
  await openMenu(page);
  await expect(page.getByRole("button", { name: "Subscriptions", exact: true })).toBeVisible();
});
