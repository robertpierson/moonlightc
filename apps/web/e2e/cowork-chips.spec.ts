import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("Cowork's 'what it can use' notes show in full, not cut off", async ({ page }, info) => {
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Agent" }).click();
  const region = page.getByRole("region", { name: "What the agent can use" });
  // Phones can't run the extension, so they say where browser tabs work instead.
  await expect(region).toContainText(info.project.name === "mobile" ? "works with Chrome on a computer" : "needs the Chrome extension");
  const clipped = await region
    .locator("span")
    .evaluateAll((spans) => spans.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent));
  expect(clipped).toEqual([]);
});
