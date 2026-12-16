import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("adding the same key twice keeps one copy", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  for (let i = 0; i < 2; i++) {
    await page.getByLabel("Provider", { exact: true }).click();
    await page.getByRole("option", { name: /Custom/ }).click();
    await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
    await page.getByRole("button", { name: "Check key and connect" }).click();
    await expect(page.getByText("2 models unlocked").first()).toBeVisible();
  }
  await expect(page.getByRole("list", { name: "Connected providers" }).getByRole("listitem")).toHaveCount(1);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("moonc:v1") ?? "{}").connections.length);
  expect(stored).toBe(1);
});
