import { expect, test } from "@playwright/test";

test("with no subscriptions yet, the form to add one is already open", async ({ page }) => {
  await page.goto("/app?open=subscriptions");
  await expect(page.getByLabel("Service")).toBeVisible();
  await expect(page.getByText(/server hasn.t set up/)).toHaveCount(0);
});
