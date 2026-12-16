import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("Copy on a message says so when the browser refuses", async ({ page }) => {
  // Make every copy fail, as a browser without clipboard permission does.
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException("Denied", "NotAllowedError"));
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByLabel("Message", { exact: true }).fill("copy me");
  await page.getByRole("button", { name: "Send message" }).click();
  const answer = page.locator('[data-role="assistant"]').last();
  await expect(answer).toContainText("copy me");
  await answer.hover();
  await answer.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(page.getByText("Couldn't copy. Select the text and copy it instead.")).toBeVisible();
  await expect(answer.getByRole("button", { name: "Copied" })).toHaveCount(0);
});
