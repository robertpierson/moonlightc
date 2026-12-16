import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("Code: unsent text in the assistant box is still there after going to Chat and back", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Drafts");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("button", { name: "More project actions" })).toBeVisible();

  await page.getByLabel("Describe a change").fill("make the buttons bigger");
  await nav(page, "Chat");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Code");
  await expect(page.getByLabel("Describe a change")).toHaveValue("make the buttons bigger");
});
