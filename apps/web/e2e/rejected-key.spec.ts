import { expect, test } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs), so it only runs against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("a rejected key comes with a button that opens Models and keys", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByLabel("Message", { exact: true }).fill("badkey");
  await page.getByRole("button", { name: "Send message" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "rejected your key" });
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Update your key" }).click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});
