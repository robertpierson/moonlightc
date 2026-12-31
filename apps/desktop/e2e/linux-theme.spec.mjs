import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect, test } from "@playwright/test";

test.skip(process.platform !== "linux", "reads the Linux desktop's setting");

let portal;
const set = (scheme) => execFileSync("gdbus", ["call", "--session", "--dest", "org.freedesktop.portal.Desktop", "--object-path", "/org/freedesktop/portal/desktop", "--method", "test.Portal.Set", String(scheme)]);

test.beforeAll(async () => {
  portal = spawn("/usr/bin/python3", [path.join(import.meta.dirname, "portal.py")], { stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r) => portal.stdout.once("data", r));
});
test.afterAll(() => portal?.kill());

// Closing the window only hides it in the tray, so quit it for real.
const quit = async (app) => {
  const gone = new Promise((r) => app.process().once("exit", r));
  await app.evaluate(({ app }) => app.quit()).catch(() => {});
  await gone;
};

test("follows the desktop's dark and light setting while it runs, until you pick one yourself", async () => {
  test.setTimeout(120_000); // two full app starts
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "stjarna-theme-"));
  // colorScheme null: Playwright would otherwise pretend the desktop is light.
  const launch = () => electron.launch({ args: ["--no-sandbox", "."], colorScheme: null, env: { ...process.env, MOONC_E2E_USER_DATA: userData } });
  let app = await launch();
  let page = await app.firstWindow();
  await page.waitForURL(/127\.0\.0\.1:\d+\/app/);
  const html = () => page.locator("html");
  await expect(html()).toHaveClass(/\bdark\b/);
  set(2);
  await expect(html()).not.toHaveClass(/\bdark\b/);
  set(1);
  await expect(html()).toHaveClass(/\bdark\b/);

  // Your own choice wins, also after a restart.
  await page.evaluate(() => dispatchEvent(new StorageEvent("storage", { key: "theme", newValue: "light" })));
  await expect(html()).not.toHaveClass(/\bdark\b/);
  await page.evaluate(() => localStorage.setItem("theme", "light"));
  await quit(app);
  app = await launch();
  page = await app.firstWindow();
  await page.waitForURL(/127\.0\.0\.1:\d+\/app/);
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  await expect(html()).not.toHaveClass(/\bdark\b/);
  await quit(app);
});
