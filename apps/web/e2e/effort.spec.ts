import { expect, test } from "@playwright/test";
import { fakePc, nav } from "./helpers";

test("effort: one bar for every model, slid or by keyboard, sent with the message", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "needs the local mock provider");
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "Effort: Auto" }).click();
  const bar = page.getByRole("slider", { name: "Effort" });
  await expect(bar).toHaveAttribute("aria-valuetext", "Auto");
  await bar.focus();
  await page.keyboard.press("End");
  await expect(bar).toHaveAttribute("aria-valuetext", "Ultra");
  await page.keyboard.press("ArrowLeft");
  await expect(bar).toHaveAttribute("aria-valuetext", "Max");
  // Dragged to just past the second stop: it settles on that stop.
  const box = (await bar.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.26, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(bar).toHaveAttribute("aria-valuetext", "Low");
  await expect(bar).toHaveValue("1");
  await page.getByRole("button", { name: "Back to auto" }).click();
  await expect(bar).toHaveAttribute("aria-valuetext", "Auto");
  // Pressing where the bar already rests still picks that level.
  await bar.click();
  await expect(bar).not.toHaveAttribute("aria-valuetext", "Auto");
  await bar.focus();
  await page.keyboard.press("End");
  await page.screenshot({ path: "test-results/effort.png" });
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(page.getByRole("button", { name: "Effort: Ultra" })).toBeVisible();
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/chat") && r.method() === "POST");
  await page.getByPlaceholder("Message Stjarna…").fill("hello");
  await page.getByRole("button", { name: "Send message" }).click();
  expect((await sent).postDataJSON().thinking).toBe("max");
});

test("blur is a bar you slide, and Windows gets the strength", async ({ page }) => {
  await fakePc(page);
  await page.addInitScript(() => {
    const w = window as unknown as { moonc: Record<string, unknown>; blurs: string[] };
    w.blurs = [];
    w.moonc.settings = { clearWindow: true, get: async () => ({ openAtLogin: false, keepRunning: true, clearBlur: "off" }), setClearWindow: async () => true, setClearBlur: async (b: string) => (w.blurs.push(b), true) };
  });
  await page.goto("/app");
  await nav(page, "Customize");
  await page.getByRole("radio", { name: /^More/ }).click();
  const blur = page.getByRole("slider", { name: "Blur" });
  await blur.scrollIntoViewIfNeeded();
  await blur.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(blur).toHaveAttribute("aria-valuetext", "Strong");
  expect(await page.evaluate(() => (window as unknown as { blurs: string[] }).blurs)).toEqual(["light", "strong"]);
  await page.screenshot({ path: "test-results/blur.png" });
});
