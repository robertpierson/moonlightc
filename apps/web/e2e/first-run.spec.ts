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
  await page.goto("/app");
  const box = page.getByLabel("Message", { exact: true });
  await box.fill("hello");
  await page.keyboard.press("Enter");
  if (info.project.name === "mobile") {
    // On a phone Enter makes a new line; Send (covered above) opens key setup.
    await expect(box).toHaveValue("hello\n");
    await expect(page.getByRole("dialog", { name: "Models and keys" })).toHaveCount(0);
    return;
  }
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});
