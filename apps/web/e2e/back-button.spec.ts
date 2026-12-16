import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// The app lives at one address, so Back (or the phone's back gesture) used to leave it altogether.
test("Back returns to the section you came from", async ({ page }) => {
  await page.goto("/app");
  const box = page.getByRole("combobox", { name: "Message" });
  await expect(box).toBeVisible();

  await nav(page, "Settings");
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("navigation", { name: "Settings" })).toHaveCount(0);
  await expect(box).toBeVisible();

  // Forward goes back to Settings too.
  await page.goForward();
  await expect(page.getByRole("navigation", { name: "Settings" })).toBeVisible();
});
