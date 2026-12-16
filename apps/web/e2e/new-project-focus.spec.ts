import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("New project puts the cursor in the name box", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Projects");
  await page.getByRole("button", { name: "New project" }).click();
  await expect(page.getByLabel("Project name")).toBeFocused();
  await page.keyboard.type("Bakery website");
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByRole("region", { name: "Projects", exact: true })).toContainText("Bakery website");
});
