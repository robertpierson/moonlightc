import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test("home page: hero, links and footer all work", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page).toHaveTitle("MoonlightC: free AI in your browser");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(/Free AI,\s*in your browser\./);

  // Every internal link on the page resolves.
  const hrefs = await page.locator("a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))]);
  for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);

  await page.getByRole("link", { name: "Start chatting free" }).first().click();
  await expect(page).toHaveURL(/\/app$/);
  expect(errors).toEqual([]);
});

test("download page offers the right next step for this device", async ({ page, isMobile }) => {
  await page.goto("/download");
  await expect(page.getByRole("heading", { name: "Get MoonlightC" })).toBeVisible();
  const primary = page.getByRole("link", { name: /Download for|Open the web app/ }).first();
  await expect(primary).toBeVisible();
  if (isMobile) await expect(primary).toContainText("Android");
  await expect(page.getByText("Safari on iPhone or iPad")).toBeVisible();
});

test("learn: clicking a lesson step jumps the film there; the More menu reaches Learn and Questions", async ({ page, isMobile }) => {
  await page.goto("/learn");
  await expect(page.getByRole("heading", { name: "Learn MoonlightC" })).toBeVisible();
  const lesson = page.locator("#connect");
  await lesson.getByRole("button", { name: /Ask anything/ }).click();
  await expect.poll(() => lesson.locator("video").evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(8);
  await expect(lesson.getByRole("button", { name: /Ask anything/ })).toHaveAttribute("aria-current", "step");
  if (isMobile) await page.getByLabel("Menu").click();
  else await page.getByText("More", { exact: true }).click();
  await page.getByRole("link", { name: "Questions", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Questions" })).toBeVisible();
});

test("PWA: manifest and service worker are served", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.name).toBe("MoonlightC");
  expect(m.icons.length).toBeGreaterThanOrEqual(3);
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  expect((await request.get("/sw.js")).status()).toBe(200);
});

test("privacy and terms pages load", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Privacy", level: 1 })).toBeVisible();
  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: "Terms", level: 1 })).toBeVisible();
});

test("account pages stay hidden until accounts are set up", async ({ page, request }) => {
  test.skip(!!process.env.BASE_URL || !!process.env.NEXT_PUBLIC_SUPABASE_URL, "accounts are configured there");
  for (const path of ["/signin", "/onboarding", "/admin"]) expect((await request.get(path)).status()).toBe(404);
  expect((await request.post("/api/account/delete")).status()).toBe(404);
  await page.goto("/app");
  await nav(page, "Settings");
  await expect(page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: "Account" })).toHaveCount(0);
});

test("the website stays light; the app starts dark and keeps the person's choice", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await page.goto("/app");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  // Someone who picked light in the app still gets light there, and the website is light either way.
  await page.evaluate(() => localStorage.setItem("theme", "light"));
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("/download");
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});

test("every website page loads, links to the others, and the demo video is served", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [path, title] of [
    ["/models", /Every model\.\s*Your keys\./],
    ["/remote", /Your PC, from anywhere\./],
    ["/code", /Build with AI, on any device\./],
    ["/extension", /Let the AI use your browser\./],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(title);
    const hrefs = await page.locator("a[href^='/']").evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))]);
    for (const h of hrefs) expect((await request.get(h)).status(), `${path} -> ${h}`).toBe(200);
  }
  for (const f of ["/demo/moonlightc-demo.mp4", "/demo/poster.jpg"]) expect((await request.get(f)).status(), f).toBe(200);
  expect(errors).toEqual([]);
});

test("Try it now: a question typed on the website waits in the app's message box, unsent", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Ask MoonlightC anything").fill("What's a good name for a cat?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("What's a good name for a cat?");
  // Nothing was sent: there's still no chat, and the address no longer carries the question.
  await page.reload();
  await expect(page.getByLabel("Message", { exact: true })).not.toHaveValue("What's a good name for a cat?");
});

test("the header gets its frosted backdrop once you scroll, and goes dark over night sections", async ({ page }) => {
  await page.goto("/remote");
  const bg = () => page.locator(".site-header").evaluate((h) => getComputedStyle(h).backgroundColor);
  await page.evaluate(() => scrollTo(0, 400));
  await expect.poll(bg).toMatch(/rgba\(226, 231, 238, 0\.82\)/);
  await page.evaluate(() => scrollTo(0, document.querySelector(".night")!.getBoundingClientRect().top + scrollY + innerHeight));
  await expect.poll(bg).toMatch(/rgba\(10, 15, 28/);
});

test("home page tabs switch what the panel shows, by click and by arrow key", async ({ page }) => {
  await page.goto("/");
  const powers = page.getByRole("tablist", { name: "Parts of the app" });
  await expect(powers.getByRole("tab", { name: "Chat" })).toHaveAttribute("aria-selected", "true");
  await powers.getByRole("tab", { name: "Your PC" }).click();
  const panel = page.getByRole("tabpanel", { name: "Your PC" });
  await expect(panel.getByRole("heading", { name: "Your PC, from anywhere" })).toBeVisible();
  await expect(panel.getByRole("link", { name: "Learn more" })).toHaveAttribute("href", "/remote");
  await page.keyboard.press("ArrowRight");
  await expect(powers.getByRole("tab", { name: "Browser" })).toBeFocused();
  await expect(page.getByRole("tabpanel", { name: "Browser" }).getByRole("heading", { name: "AI in your browser" })).toBeVisible();

  const places = page.getByRole("tablist", { name: "Ways to use MoonlightC" });
  await places.getByRole("tab", { name: "Chrome" }).click();
  await expect(page.getByRole("tabpanel", { name: "Chrome" }).getByRole("link", { name: "Get the extension" })).toHaveAttribute("href", "/extension");
});
