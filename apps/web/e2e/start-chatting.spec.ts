import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("after connecting a model, Start chatting goes straight to the message box", async ({ page, isMobile }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Start chatting" })).toHaveCount(0);
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await dialog.getByRole("button", { name: "Start chatting" }).click();
  await expect(dialog).toHaveCount(0);
  const box = page.getByLabel("Message", { exact: true });
  if (!isMobile) await expect(box).toBeFocused();
  await box.fill("hi");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("hi");
});
