import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("when the code assistant fails, Retry sends the same request again", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Retry");
  await page.getByRole("button", { name: "Create project" }).click();

  const ask = `flaky ${info.project.name} please`;
  await page.getByLabel("Describe a change").fill(ask);
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  const panel = page.locator('section[aria-label="Code assistant"]');
  const alert = panel.getByRole("alert");
  await expect(alert).toBeVisible({ timeout: 20000 });
  await expect(alert).not.toContainText("{");
  await alert.getByRole("button", { name: "Retry" }).click();
  await expect(alert).toHaveCount(0);
  await expect(panel.locator('[data-role="assistant"]').last()).toContainText(ask, { timeout: 20000 });
  await expect(page.getByLabel("Describe a change")).toHaveValue("");
});

test("when the code assistant fails, picking another model tries again", async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Switch");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("combobox", { name: "Choose model" }).click();
  await page.getByRole("option", { name: /mock-fast/ }).click();

  const ask = `flaky ${info.project.name} switch`;
  await page.getByLabel("Describe a change").fill(ask);
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  const panel = page.locator('section[aria-label="Code assistant"]');
  const alert = panel.getByRole("alert");
  await expect(alert).toBeVisible({ timeout: 20000 });
  await test.step("try the other model", async () => {
    await alert.getByRole("button", { name: "Choose another model" }).click({ timeout: 8000 });
    await page.getByRole("option", { name: /mock-other/ }).click();
  });
  await expect(alert).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/mock-other/);
  await expect(panel.locator('[data-role="assistant"]').last()).toContainText("mock-other", { timeout: 20000 });
});
