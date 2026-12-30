import { expect, test, type Page } from "@playwright/test";

// A clean first visit should log no errors. Each one is a bug a visitor never sees but pays for.
function collect(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`page: ${e.message}`));
  return errors;
}

for (const path of ["/", "/app", "/app?open=settings", "/features"]) {
  test(`no errors in the console on a first visit to ${path}`, async ({ page }) => {
    const errors = collect(page);
    await page.goto(path);
    // Not "networkidle": the video on the home page keeps loading for as long as it plays.
    await page.waitForLoadState("load");
    await page.waitForTimeout(1500);
    expect(errors).toEqual([]);
  });
}
