import { expect, test, type Page } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

async function connectMock(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
}

test("Enter sends on a computer, and makes a new line on a phone", async ({ page, isMobile }) => {
  await connectMock(page);
  const box = page.getByLabel("Message", { exact: true });
  await box.fill("first line");
  await box.press("Enter");
  if (isMobile) {
    // The phone keyboard's return key adds a line, and the Send button sends.
    await expect(box).toHaveValue("first line\n");
    await box.pressSequentially("second line");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(/Echo from mock-fast: first line\s+second line/)).toBeVisible();
  } else {
    await expect(page.getByText("Echo from mock-fast: first line")).toBeVisible();
    await expect(box).toHaveValue("");
  }
});

test("app commands can be sent with the Send button before a model is connected", async ({ page }) => {
  await page.goto("/app");
  const box = page.getByLabel("Message", { exact: true });
  await box.fill("/preview example.com");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText(/Only sites on this computer/)).toBeVisible();
});
