import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("a new chat is ready for typing without a click", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones keep the keyboard down until the box is tapped");
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  const box = page.getByLabel("Message", { exact: true });
  await box.fill("hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("hello there");
  await page.getByRole("navigation", { name: "Chats" }).getByRole("button", { name: "New session", exact: true }).first().click();
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("");
  await page.keyboard.type("typed straight away");
  await expect(box).toHaveValue("typed straight away");
});
