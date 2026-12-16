import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("after Regenerate, the old answer can be kept", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");

  // "slow" streams a hundred words over about ten seconds, so the new answer is still being written when we undo.
  await page.getByLabel("Message", { exact: true }).fill("please answer slow");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText(/word99/)).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByRole("button", { name: "Stop generating" })).toBeVisible();
  await expect(page.getByText(/word99/)).toHaveCount(0);
  await page.getByRole("button", { name: "Keep the old one" }).click();

  await expect(page.getByRole("button", { name: "Stop generating" })).toHaveCount(0);
  await expect(page.getByText(/word99/)).toBeVisible();
});
