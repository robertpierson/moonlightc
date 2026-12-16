import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("with no subscriptions yet, the form to add one is already open", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Subscriptions");
  await expect(page.getByLabel("Service")).toBeVisible();
  await expect(page.getByText(/server hasn.t set up/)).toHaveCount(0);
});
