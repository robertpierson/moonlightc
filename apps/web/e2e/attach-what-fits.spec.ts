import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("over the 3 MB limit, the files that fit are attached and the rest are named", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const big = Buffer.alloc(2 * 1024 * 1024, "a");
  await page.locator('input[type="file"]').setInputFiles([
    { name: "first.txt", mimeType: "text/plain", buffer: big },
    { name: "second.txt", mimeType: "text/plain", buffer: big },
  ]);
  const list = page.getByRole("list", { name: "Attachments" });
  await expect(list.getByText("first.txt")).toBeVisible();
  await expect(list.getByText("second.txt")).toHaveCount(0);
  await expect(page.getByText(/second\.txt didn't fit/)).toBeVisible();
});
