import { expect, test } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs), so it only runs against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("offline: a banner says so and a failed send explains itself in plain words", async ({ page, context }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");

  await context.setOffline(true);
  await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toBeVisible();

  await page.getByLabel("Message", { exact: true }).fill("hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Retry" });
  await expect(alert).toContainText("You're offline");
  await expect(alert).not.toContainText("Failed to fetch");

  await context.setOffline(false);
  await expect(page.getByRole("status").filter({ hasText: "You're offline" })).toHaveCount(0);
});
