import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("an empty Projects page offers ideas that fill in a new project", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Projects");
  await page.getByRole("button", { name: "Trip planning" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Trip planning");
  await expect(page.getByLabel("Instructions for every chat in this project")).toHaveValue(/day-by-day plans/);
});
