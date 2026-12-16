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

test("developer tools: resize panels, full screen, console, files, search and history", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "panels sit side by side on wider screens");
  test.setTimeout(90_000);
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "moonc-dev-")), "devgame");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "index.html"), '<!doctype html><html><head></head><body><header>GAME ON</header><script src="game.js"></script></body></html>');
  fs.writeFileSync(path.join(dir, "game.js"), 'window.score = 41;\nconsole.log("dealt", { cards: 2 });\nwindow.runs = (window.runs || 0) + 1;\n');

  await page.goto("/app");
  await nav(page, "Code");
  await page.getByRole("button", { name: "New code project" }).click();
  await page.getByLabel("Folder to start from").setInputFiles(dir);
  const frame = page.frameLocator('iframe[title="Preview"]');
  await expect(frame.getByText("GAME ON")).toBeVisible({ timeout: 15_000 });

  // Drag the sidebar and the assistant wider; both are remembered.
  const width = (label: string) => page.getByRole("separator", { name: label }).evaluate((el) => Math.round(el.parentElement!.getBoundingClientRect().width));
  const drag = async (label: string, dx: number) => {
    const box = (await page.getByRole("separator", { name: label }).boundingBox())!;
    await page.mouse.move(box.x + 3, box.y + 200);
    await page.mouse.down();
    await page.mouse.move(box.x + 3 + dx, box.y + 200, { steps: 5 });
    await page.mouse.up();
  };
  const sidebar = await width("Resize the sidebar");
  await drag("Resize the sidebar", -60);
  expect(Math.abs((await width("Resize the sidebar")) - (sidebar - 60))).toBeLessThanOrEqual(1);
  // Over the preview's frame, which would swallow the mouse if the handle didn't hold on to it.
  const chat = await width("Resize the assistant");
  await drag("Resize the assistant", 150);
  expect(Math.abs((await width("Resize the assistant")) - (chat + 150))).toBeLessThanOrEqual(1);
  await page.getByRole("separator", { name: "Resize the assistant" }).press("ArrowLeft");
  expect(Math.abs((await width("Resize the assistant")) - (chat + 126))).toBeLessThanOrEqual(1);
  await page.getByRole("separator", { name: "Resize the assistant" }).dblclick();
  expect(await width("Resize the assistant")).toBe(chat);

  // Phone size, then full screen and back, without restarting the app.
  await page.getByRole("radio", { name: "Phone" }).click();
  expect(await page.locator('iframe[title="Preview"]').evaluate((el) => el.clientWidth)).toBe(390);
  await page.getByRole("radio", { name: "Full width" }).click();
  await page.getByRole("button", { name: /^Console/ }).click();
  const log = page.getByRole("log", { name: "Console output" });
  await expect(log).toContainText('dealt {');
  const run = page.getByLabel("Run JavaScript in the app");
  await run.fill("score += 1; score");
  await run.press("Enter");
  await expect(log).toContainText("42");
  await run.fill("nope()");
  await run.press("Enter");
  await expect(log).toContainText("nope is not defined");
  await page.screenshot({ path: test.info().outputPath("code-console.png") });
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect.poll(() => page.locator('iframe[title="Preview"]').evaluate((el) => el.clientWidth)).toBeGreaterThan(1200);
  await page.getByRole("button", { name: "Exit full screen" }).click();
  await expect(page.getByRole("button", { name: "Exit full screen" })).toHaveCount(0);
  // (A command sent in the instant the browser is leaving full screen can get lost, so try again.)
  await expect(async () => {
    await run.fill("[score, runs].join()");
    await run.press("Enter");
    await expect(log).toContainText("42,1", { timeout: 1500 });
  }).toPass();
  await page.getByRole("button", { name: /^Console/ }).click();

  // Search opens the file; new, rename and delete are in the history and can be looked back at.
  await page.keyboard.press("Control+p");
  const search = page.getByLabel("Search files");
  await expect(search).toBeFocused();
  await search.fill("cards");
  await page.getByRole("list", { name: "Search results" }).getByRole("button", { name: /game\.js:2/ }).click();
  await expect(page.locator(".monaco-editor").first()).toContainText("dealt", { timeout: 20_000 });
  await page.getByRole("button", { name: "Split with preview" }).click();
  await expect(page.getByRole("region", { name: "Code assistant" })).toBeHidden(); // makes room for it
  await expect(frame.getByText("GAME ON")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("code-split.png") });
  await search.fill("");
  await page.getByRole("button", { name: "New file" }).click();
  await page.getByLabel("New file name").fill("src/[id].js");
  await page.getByLabel("New file name").press("Enter");
  await page.getByRole("button", { name: "Rename this file" }).click();
  await page.getByLabel("New name").fill("src/deck.js");
  await page.getByLabel("New name").press("Enter");
  const files = page.getByRole("list", { name: "Files" });
  await expect(files.getByRole("button", { name: "src/deck.js" })).toBeVisible();
  await expect(files.getByRole("button", { name: "src/[id].js" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete this file" }).click();
  await expect(files.getByRole("button", { name: "src/deck.js" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Changes (3)" }).click();
  await page.getByRole("combobox", { name: "Which change" }).click();
  await page.getByRole("option", { name: "Added src/[id].js" }).click();
  await expect(files.getByRole("button", { name: "src/[id].js" })).toBeVisible();

  // More room: the sidebar and the chat can go away and come back.
  await page.keyboard.press("Control+b");
  await expect(page.getByRole("navigation", { name: "Code projects" })).toHaveCount(0);
  await page.getByRole("button", { name: "Split with preview" }).click();
  await page.getByRole("button", { name: "Hide chat" }).click();
  await expect(page.getByRole("region", { name: "Code assistant" })).toBeHidden();
  await page.getByRole("button", { name: "Show sidebar" }).click();
  await page.getByRole("button", { name: "Show chat" }).click();
  await expect(page.getByRole("region", { name: "Code assistant" })).toBeVisible();
  // Nothing scrolls sideways.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect.poll(() => page.locator(".monaco-diff-editor").evaluate((e) => e.querySelector(".editor.modified")!.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: test.info().outputPath("code-changes.png") });
  await page.reload();
  await nav(page, "Code");
  expect(Math.abs((await width("Resize the sidebar")) - (sidebar - 60))).toBeLessThanOrEqual(1);
});
