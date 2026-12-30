import { expect, test, type Locator } from "@playwright/test";

const drop = (el: Locator) => el.evaluate((e) => {
  const s = getComputedStyle(e, "::before");
  return { top: parseFloat(s.top), opacity: s.opacity };
});

test("the highlight flows to the row under the mouse and leaves with it", async ({ page, isMobile }) => {
  test.skip(!!isMobile || page.viewportSize()!.width < 768, "needs a mouse");
  await page.goto("/app");
  await page.getByRole("button", { name: "More ways to start" }).click();
  const menu = page.getByRole("menu");
  await menu.getByRole("menuitem").first().hover();
  await expect.poll(() => drop(menu)).toEqual({ top: 6, opacity: "1" });
  const next = menu.getByRole("menuitem").nth(1);
  await next.hover();
  const at = await next.evaluate((e) => (e as HTMLElement).offsetTop);
  await expect.poll(async () => Math.round((await drop(menu)).top)).toBe(at);
  await page.keyboard.press("ArrowUp"); // the keyboard moves it too
  await expect.poll(async () => Math.round((await drop(menu)).top)).toBe(6);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  const row = page.locator("[data-glass]").filter({ has: page.getByRole("button", { name: "More ways to start" }) });
  await page.getByRole("button", { name: "More ways to start" }).hover();
  await expect.poll(async () => (await drop(row)).opacity).toBe("1");
  await page.mouse.move(640, 5);
  await expect.poll(async () => (await drop(row)).opacity).toBe("0");
});
  await ideas.getByRole("button", { name: "Compare two AIs" }).hover();
  await expect.poll(async () => (await drop(ideas)).opacity).toBe("1");
  await page.mouse.move(640, 5);
  await expect.poll(async () => (await drop(ideas)).opacity).toBe("0");
});

test("reduced motion: nothing grows, slides or springs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/app");
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  const moving = await page.evaluate(() => [...document.querySelectorAll(".glass-settle, .glass-drop, [data-glass]")].filter((e) => getComputedStyle(e).animationName !== "none" || (e.matches(".glass-drop") && getComputedStyle(e).transitionDuration !== "0s")).length);
  expect(moving).toBe(0);
});

test("a side menu opens beside its frosted parent and can be used", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Add files and more" }).click();
  await page.getByRole("menuitem", { name: "Your modes" }).click();
  const pick = page.locator('[data-slot="dropdown-menu-sub-content"]').getByRole("menuitem").first();
  await pick.click({ timeout: 5000 });
  await expect(page.getByRole("menu")).toHaveCount(0);
});
