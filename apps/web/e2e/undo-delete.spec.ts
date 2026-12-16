import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("deleting your own command can be undone", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Commands", exact: true }).click();
  await page.getByLabel("Name").fill("shout");
  await page.getByLabel("What it sends").fill("Say this loudly: {input}");
  await page.getByRole("button", { name: "Add command" }).click();
  await expect(page.getByText("/shout", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Delete /shout" }).click();
  await expect(page.getByText("/shout", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("/shout", { exact: true })).toBeVisible();
});
