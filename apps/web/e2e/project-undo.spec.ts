import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("deleting a chat project can be undone, with no are-you-sure box", async ({ page }) => {
  let asked = false;
  page.on("dialog", (d) => ((asked = true), d.dismiss()));
  await page.goto("/app");
  await nav(page, "Projects");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Garden");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByRole("button", { name: "Delete Garden" })).toBeVisible();

  await page.getByRole("button", { name: "Delete Garden" }).click();
  await expect(page.getByRole("button", { name: "Delete Garden" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Delete Garden" })).toBeVisible();
  expect(asked).toBe(false);
});
