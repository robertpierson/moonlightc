import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

test("Cowork's 'what it can use' notes show in full, not cut off", async ({ page }, info) => {
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Agent" }).click();
  const region = page.getByRole("region", { name: "What the agent can use" });
  // Phones can't run the extension, so they don't offer browser tabs at all.
  await expect(region).toContainText("Can use");
  if (info.project.name === "mobile") await expect(region).not.toContainText("Browser");
  else await expect(region).toContainText("Browser: add extension");
  const clipped = await region
    .locator("span")
    .evaluateAll((spans) => spans.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent));
  expect(clipped).toEqual([]);
});
