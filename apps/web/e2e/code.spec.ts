import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.skip(!!process.env.BASE_URL, "needs the local mock provider");

test("describe an app: the AI writes files, it runs live, changes can be seen and undone, and it downloads", async ({ page }) => {
  test.setTimeout(90_000);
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
  await page.getByLabel("Name").fill("Tips");
  await page.getByRole("button", { name: "Create project" }).click();

  await page.getByLabel("Describe a change").fill("build: a tip calculator");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  await expect(page.getByText("Made a tip calculator")).toBeVisible({ timeout: 20000 });

  // Live preview, built in the app (no outside service), in a sandboxed iframe.
  await page.getByRole("tab", { name: "Preview" }).click();
  const preview = page.getByTestId("code-preview").frameLocator("iframe").first();
  await expect(preview.getByRole("heading", { name: "Tip calculator" })).toBeVisible({ timeout: 45000 });

  await page.getByRole("tab", { name: /Changes/ }).click();
  await page.getByRole("list", { name: "Files" }).getByRole("button", { name: "App.js" }).click();
  await expect(page.getByText("Made a tip calculator").last()).toBeVisible();
  await page.getByRole("button", { name: "Undo this change" }).click();
  await expect(page.getByText("Undo: Made a tip calculator")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "More project actions" }).click();
  await page.getByRole("menuitem", { name: "Download .zip" }).click();
  expect((await download).suggestedFilename()).toBe("Tips.zip");
});

test("the preview's errors show a Fix it button that hands the error to the assistant", async ({ page }) => {
  test.setTimeout(90_000);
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
  await page.getByLabel("Name").fill("Broken");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("Describe a change").fill("break: a tip calculator");
  await page.getByRole("button", { name: "Send to code assistant" }).click();
  await expect(page.getByText("Made a tip calculator")).toBeVisible({ timeout: 20000 });

  await page.getByRole("tab", { name: "Preview" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "The app hit an error" });
  await expect(alert).toContainText("tipTotal is not defined", { timeout: 45000 });
  await alert.getByRole("button", { name: "Fix it" }).click();
  await expect(page.getByText(/Echo from mock-fast: The preview shows this error:/).first()).toBeVisible({ timeout: 20000 });
});

test("start a project from a folder on this computer: a plain page previews as it is", async ({ page }) => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "moonc-folder-")), "blackjack");
  fs.mkdirSync(path.join(dir, "node_modules", "x"), { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), '<!doctype html><html><body><h1 id="t">BLACKJACK ROULETTE</h1><script src="game.js"></script></body></html>');
  fs.writeFileSync(path.join(dir, "game.js"), 'document.getElementById("t").textContent += " READY";');
  fs.writeFileSync(path.join(dir, "node_modules", "x", "index.js"), "skip me");

  await page.goto("/app");
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Folder to start from").setInputFiles(dir);
  await expect(page.getByText(/blackjack is ready/)).toBeVisible();
  // Phones open on the assistant; the preview is one tap away.
  if (test.info().project.name === "mobile") await page.getByRole("tab", { name: "Preview", exact: true }).click();
  await expect(page.frameLocator('iframe[title="Preview"]').getByText("BLACKJACK ROULETTE READY")).toBeVisible({ timeout: 15_000 });
  await page.screenshot({ path: test.info().outputPath("code-from-folder.png") });
});
