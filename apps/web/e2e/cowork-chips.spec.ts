import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("Cowork's 'what it can use' notes show in full, not cut off", async ({ page }, info) => {
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Agent" }).click();
  if ((page.viewportSize()?.width ?? 1280) < 768) await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const region = page.getByRole("region", { name: "What the agent can use" });
  await region.getByRole("button", { name: "More tools" }).click();
  // Phones can't run the extension, so they say where browser tabs work instead.
  await expect(region).toContainText(info.project.name === "mobile" ? "works with Chrome on a computer" : "needs the Chrome extension");
  const clipped = await region
    .locator("span")
    .evaluateAll((spans) => spans.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent));
  expect(clipped).toEqual([]);
});

// In a browser with nothing set up, the setup items fold away so the agent's start screen gets the room.
test("the agent's setup items fold away until asked for, and remember it", async ({ page }) => {
  await page.goto("/app?open=cowork");
  const region = page.getByRole("region", { name: "What the agent can use" });
  await expect(region).toContainText("Works in this browser now");
  const more = region.getByRole("button", { name: "More tools" });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(region.getByText(/^Browser tabs:/)).toBeHidden();
  await more.click();
  await expect(region.getByText(/^Browser tabs:/)).toBeVisible();
  await expect(region.getByRole("button", { name: "Hide setup" })).toHaveAttribute("aria-expanded", "true");
  // The app tidies ?open= out of the address, so open the Agent tab again rather than reloading.
  await page.goto("/app?open=cowork");
  await expect(page.getByRole("region", { name: "What the agent can use" }).getByText(/^Browser tabs:/)).toBeVisible();
});
