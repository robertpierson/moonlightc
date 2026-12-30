import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("starter ideas fill the message box (nothing is sent)", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Plan my week" })).toHaveCount(0); // no model yet
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  // The message box sits at the bottom from the start, with the ideas right above it.
  await expect(page.getByText("Turn a busy week into a plan")).toBeVisible();
  const box = await page.locator(".composer").boundingBox();
  const height = page.viewportSize()!.height;
  expect(box!.y + box!.height).toBeGreaterThan(height * 0.85);
  expect((await page.getByText("Turn a busy week into a plan").boundingBox())!.y).toBeLessThan(box!.y);
  await page.getByRole("button", { name: "Plan my week" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/^Help me plan my week/);
  await expect(page.locator('[data-role="user"]')).toHaveCount(0);

  // The first screen also points to the app's other parts.
  await test.step("more to try opens Compare", async () => {
    await page.getByRole("navigation", { name: "More to try" }).getByRole("button", { name: "Compare two AIs" }).click({ timeout: 8000 });
    await expect(page.getByRole("heading", { name: "Ask several models" })).toBeVisible();
  });
});

// A first visit, before any model is connected, still shows what else the app does.
test("with no model yet, the first screen links to Code, Compare and study kits", async ({ page }) => {
  await page.goto("/app");
  const more = page.getByRole("navigation", { name: "More to try" });
  await expect(more.getByRole("link", { name: "Study kits" })).toBeVisible();
  await expect(more.getByRole("button", { name: "Compare two AIs" })).toBeVisible();
  await more.getByRole("button", { name: "Build an app" }).click({ timeout: 8000 });
  await expect(page).toHaveTitle(/^Code/);
});

// Before any model is connected, the Agent still shows what it can do; an idea only fills the box.
test("with no model yet, the Agent tab shows its ideas", async ({ page }) => {
  await page.goto("/app?open=cowork");
  await expect(page.getByRole("heading", { name: "What should I work on?" })).toBeVisible();
  await page.getByRole("button", { name: "Pick the best option" }).click({ timeout: 8000 });
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/^Compare these and recommend one/);
  await expect(page.locator('[data-role="user"]')).toHaveCount(0);
});

// In a browser the Agent offers jobs it can really do here (web and attached files), not ones that need your computer.
test("the Agent tab has its own heading and browser-ready ideas", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await openMenu(page);
  await page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Cloud" }).click();
  if ((page.viewportSize()?.width ?? 1280) < 768) await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What should I work on?" })).toBeVisible();
  await expect(page.getByText("shows each step as it works")).toBeVisible();
  await expect(page.getByRole("button", { name: "Tidy my Downloads" })).toHaveCount(0);
  await page.getByRole("button", { name: "Research with sources" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/^Research this/);
  await expect(page.locator('[data-role="user"]')).toHaveCount(0);
});
