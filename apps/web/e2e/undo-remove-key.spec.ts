import { expect, test } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs), so it only runs against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("removing a key can be undone from the toast", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();

  const dialog = page.getByRole("dialog", { name: "Models and keys" });
  const remove = dialog.getByRole("button", { name: /^Remove (?!search key)/ });
  await expect(remove).toHaveCount(1);
  await remove.click();
  await expect(remove).toHaveCount(0);

  // The Undo in the toast works while the dialog is open, and doesn't close it.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(dialog).toBeVisible();
  await expect(remove).toHaveCount(1);
  await expect(dialog.getByRole("button", { name: /^Refresh .* models$/ })).toBeVisible();
});
