import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("settings pages take you to the section they mention", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const nav = page.getByRole("navigation", { name: "Settings", exact: true });

  await nav.getByRole("button", { name: "General", exact: true }).click();
  await page.getByRole("button", { name: "See what it remembers" }).click();
  await expect(nav.getByRole("button", { name: "Memory", exact: true })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("button", { name: /^(Account|Profile)$/ }).click();
  await page.getByRole("button", { name: "Open Appearance" }).click();
  await expect(nav.getByRole("button", { name: "Appearance", exact: true })).toHaveAttribute("aria-current", "page");
});
