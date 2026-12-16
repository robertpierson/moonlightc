import { expect, test } from "@playwright/test";

// Uses the local mock provider (e2e/mock-openai.mjs), so it only runs against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("the model menu jumps into its search box with a mouse, not on a phone", async ({ page, isMobile }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.locator("#composer-model").click();
  const search = page.getByPlaceholder("Search models…");
  await expect(search).toBeVisible();
  if (isMobile) await expect(search).not.toBeFocused();
  else await expect(search).toBeFocused();
});
