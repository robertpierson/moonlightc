import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("the browser tab names the open section", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveTitle("Chat · MoonlightC");
  await nav(page, "Settings");
  await expect(page).toHaveTitle("Settings · MoonlightC");
});
