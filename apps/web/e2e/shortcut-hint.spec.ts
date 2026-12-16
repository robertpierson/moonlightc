import { expect, test } from "@playwright/test";

test("the New chat button shows its keyboard shortcut", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have no keyboard shortcut to show");
  await page.goto("/app");
  const button = page.getByRole("button", { name: "New chat", exact: true });
  await expect(button).toBeVisible();
  await expect(button.locator("kbd")).toHaveText("Ctrl+Shift+O");
  await expect(button).toHaveAttribute("title", "New chat (Ctrl+Shift+O)");
});
