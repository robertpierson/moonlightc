import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("closing the project form puts focus back on the button that opened it", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await nav(page, "Projects");
  const newProject = page.getByRole("button", { name: "New project" });
  await newProject.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Save project" })).toHaveCount(0);
  await expect(newProject).toBeFocused();
});
