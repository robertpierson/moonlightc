import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// Code mode with no model connected: the way forward is one click away, never a dead-end error.
test("asking the code assistant with no model opens key setup and keeps the request", async ({ page, isMobile }) => {
  await page.goto("/app");
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  const box = page.getByLabel("Describe a change");
  await box.fill("a tip calculator");
  // With a keyboard Enter sends; on a phone the return key adds a line, so the arrow button sends.
  if (isMobile) await page.getByRole("button", { name: "Send to code assistant" }).click();
  else await box.press("Enter");
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Sending must not also leave a stray new line behind.
  await expect(box).toHaveValue("a tip calculator");
});

test("the model list with nothing connected offers to connect a model", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("combobox", { name: "Choose model" }).click();
  await expect(page.getByText("No models connected yet.")).toBeVisible();
  await page.getByRole("button", { name: "Connect a model" }).click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});

// Free (and Auto) in the model menu stand for real models, so the code assistant works with them too.
test("with Free picked, the code assistant answers from the free models", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  test.setTimeout(60_000);
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /^OpenRouter/ }).click();
  await page.getByLabel("API key", { exact: true }).fill("sk-or-free-plan-test");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("3 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");

  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByRole("combobox", { name: "Choose model" }).click();
  await page.getByRole("option", { name: /^Free/ }).click();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/Free/);

  await page.getByLabel("Describe a change").fill("build: a tip calculator");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  // The first free model is at its limit; the next one writes the app. No key setup opens.
  await expect(page.getByText("Made a tip calculator")).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toHaveCount(0);
});
