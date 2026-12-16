import { expect, test } from "@playwright/test";

// A first-time visitor with no model connected must never hit a silent dead end.
test("sending with no model opens key setup and keeps the message", async ({ page }) => {
  await page.goto("/app");
  const box = page.getByLabel("Message", { exact: true });
  await box.fill("What is the capital of France?");
  const send = page.getByRole("button", { name: "Send message" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
  // The free, no-card company is the starting choice, not a paid-only one.
  await expect(page.getByLabel("Provider", { exact: true })).toContainText("Google Gemini");
  await page.keyboard.press("Escape");
  await expect(box).toHaveValue("What is the capital of France?");
});

test("pressing Enter with no model also opens key setup", async ({ page }, info) => {
  // On a phone Enter makes a new line and Send sends, which the test above covers.
  test.skip(info.project.name === "mobile", "Enter makes a new line on phones");
  await page.goto("/app");
  await page.getByLabel("Message", { exact: true }).fill("hello");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});
