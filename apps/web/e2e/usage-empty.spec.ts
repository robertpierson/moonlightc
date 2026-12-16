import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("Usage shows one plain line, not a wall of zeros, before any chat", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Usage");
  await expect(page.getByText(/No messages in the last 30 days/)).toBeVisible();
  await expect(page.getByLabel("Tokens per day")).toHaveCount(0);
  await expect(page.getByText("0 exactly")).toHaveCount(0);
});
