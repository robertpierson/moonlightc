import { expect, test } from "@playwright/test";

test("with nothing connected, key setup leads with one free recommendation", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  const rec = page.getByRole("region", { name: "Recommended" });
  await expect(rec).toBeVisible();
  const link = rec.getByRole("link", { name: "Get a free Gemini key" });
  await expect(link).toHaveAttribute("href", /aistudio\.google\.com/);
});
