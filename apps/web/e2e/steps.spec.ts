import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

// When the AI takes several steps in a row, they show as one numbered list you can follow.
test("several steps in a row show as one list of steps", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await nav(page, "Memory");
  await page.getByRole("switch", { name: "Let the AI remember things" }).click();
  await nav(page, "Chat");
  await page.getByLabel("Message", { exact: true }).fill("remember both my cat is Miso and my dog is Rex");
  await page.getByRole("button", { name: "Send message" }).click();

  const steps = page.getByRole("group", { name: "Steps" });
  await expect(steps).toContainText("2 steps", { timeout: 20000 });
  await expect(steps.getByRole("listitem")).toHaveCount(2);
  await expect(steps).toContainText("Remembered: my cat is Miso");
  await expect(steps).toContainText("Remembered: my dog is Rex");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Tool says:");
  expect(errors).toEqual([]);
});
