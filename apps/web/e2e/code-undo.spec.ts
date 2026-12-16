import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("deleting a code project can be undone", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("button", { name: "More project actions" })).toBeVisible();

  await page.getByRole("button", { name: "More project actions" }).click();
  await page.getByRole("menuitem", { name: "Delete Tips" }).click();
  await expect(page.getByText("Deleted Tips.")).toBeVisible();
  await expect(page.getByRole("button", { name: "More project actions" })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "More project actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Delete Tips" })).toBeVisible();
});
