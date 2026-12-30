import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("a project with no plugins can jump straight to Plugins & mods", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Projects");
  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.getByText("No plugins installed.")).toBeVisible();
  await page.getByRole("button", { name: "Find plugins" }).click();
  await expect(page.getByRole("navigation", { name: "Add-ons pages" }).getByRole("button", { name: "Plugins & mods", exact: true })).toHaveAttribute("aria-current", "page");
});
