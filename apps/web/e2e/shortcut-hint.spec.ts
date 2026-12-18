import { expect, test } from "@playwright/test";

test("the New session button shows its keyboard shortcut", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones have no keyboard shortcut to show");
  await page.goto("/app");
  const button = page.getByRole("navigation", { name: "Chats" }).getByRole("button", { name: "New session", exact: true }).first();
  await expect(button).toBeVisible();
  await expect(button.locator("kbd")).toHaveText("Ctrl+Shift+O");
  await expect(button).toHaveAttribute("title", "New session (Ctrl+Shift+O)");
});
