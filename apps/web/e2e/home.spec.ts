import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

const PAGES = [
  ["/", /Every AI,\s*in one app\./],
  ["/features", "What Stjarna does"],
  ["/download", "Get Stjarna"],
  ["/blog", "Blog"],
  ["/blog/abliterated-qwen4", "How to run abliterated Qwen4 35B on your own PC"],
  ["/contact", "Contact"],
  ["/privacy", "Privacy"],
  ["/terms", "Terms"],
] as const;

test("every website page loads, names itself for search engines, fits the screen, and its links work", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const links = new Set<string>();
  const titles = new Set<string>();
  for (const [path, title] of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(title);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", `https://robertpierson.github.io/stjarna${path === "/" ? "/" : `${path}/`}`);
    await expect(page.locator("meta[name=description]")).toHaveAttribute("content", /.{40,}/);
    titles.add(await page.title());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} is too wide`).toBeLessThanOrEqual(0);
    expect(await page.locator("body").innerText(), path).not.toMatch(/moonlightc/i);
    for (const h of await page.locator("a[href^='/'], img[src^='/']").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? a.getAttribute("src")!))) links.add(h);
    for (const id of await page.locator("a[href^='#']").evaluateAll((as) => as.map((a) => a.getAttribute("href")!.slice(1)))) await expect(page.locator(`[id="${id}"]`), `${path}#${id}`).toHaveCount(1);
  }
  expect(titles.size).toBe(PAGES.length);
  for (const f of [...links, "/share.png", "/demo/stjarna-demo.mp4", "/demo/poster.jpg"]) expect((await request.get(f)).status(), f).toBe(200);
  expect(errors).toEqual([]);
});

test("the menu reaches every page, and old addresses lead to the new ones", async ({ page, isMobile }) => {
  await page.goto("/");
  for (const [name, path] of [["Features", "/features"], ["Blog", "/blog"], ["Contact", "/contact"], ["Download", "/download"]]) {
    if (isMobile) await page.getByLabel("Menu", { exact: true }).filter({ visible: true }).click();
    await page.getByRole("navigation", { name: isMobile ? "Pages" : "Main" }).getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  for (const [old, now] of [["/learn", "/blog"], ["/extension", "/download"], ["/models", "/features"]]) {
    await page.goto(old);
    await expect(page).toHaveURL(new RegExp(`${now}$`));
  }
});

test("a film button jumps to its part and plays it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Plan the week" }).click();
  await expect.poll(() => page.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(16);
  await expect(page.getByRole("button", { name: "Plan the week" })).toHaveAttribute("aria-pressed", "true");
});

test("download page offers the right next step for this device", async ({ page, isMobile }) => {
  await page.goto("/download");
  if (isMobile) return expect(page.getByRole("button", { name: "Send the link to my computer" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Download for|Pick your download/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Download the extension" })).toHaveAttribute("href", "/downloads/stjarna-chrome-extension.zip");
});

test("PWA: manifest and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toBe("Stjarna");
  expect(m.icons.length).toBeGreaterThanOrEqual(3);
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  expect((await request.get("/sw.js")).status()).toBe(200);
});

test("account pages stay hidden until accounts are set up", async ({ page, request }) => {
  test.skip(!!process.env.BASE_URL || !!process.env.NEXT_PUBLIC_SUPABASE_URL, "accounts are configured there");
  for (const path of ["/signin", "/onboarding", "/admin"]) expect((await request.get(path)).status()).toBe(404);
  expect((await request.post("/api/account/delete")).status()).toBe(404);
  await page.goto("/app");
  await nav(page, "Settings");
  await expect(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Account" })).toHaveCount(0);
});

test("the website stays light; the app starts light and keeps the person's choice", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await page.goto("/app");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  // Someone who then picks dark in the app keeps dark there, and the website is light either way.
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("/download");
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});
