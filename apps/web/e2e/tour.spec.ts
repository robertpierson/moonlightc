import { expect, test, type Page } from "@playwright/test";
import { nav, openMenu } from "./helpers";

/** Connects a made-up AI (or none), then loads the app again. */
async function withAi(page: Page, on: boolean) {
  await page.evaluate((on) => {
    const s = JSON.parse(localStorage.getItem("moonc:v1")!);
    s.connections = on ? [{ id: "c1", providerId: "openai", apiKey: "sk-test", label: "OpenAI", models: [{ id: "m", name: "M" }], addedAt: 0 }] : [];
    localStorage.setItem("moonc:v1", JSON.stringify(s));
  }, on);
  await page.reload();
}

// The tour is an offer: a new person can turn it down for good, or do each step in the real app.
test("the tour can be turned down, and stays away", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "No thanks" }).click();
  await expect(page.getByText("New here?")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: /What can I help with/ })).toBeVisible();
  await expect(page.getByText("New here?")).toHaveCount(0);
});

test("the tour notices each thing the person does, remembers its place, and can be taken again", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Take the two minute tour" }).click();
  const tour = page.getByRole("region", { name: "Tour" });
  await expect(tour.getByText("Step 1 of 5")).toBeVisible();
  await tour.getByRole("button", { name: "Add a key" }).click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
  await page.keyboard.press("Escape");
  await tour.getByRole("button", { name: "Skip" }).click();

  // The question is written for them, but never sent by itself.
  await tour.getByRole("button", { name: "Write one for me" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/free Saturday/);
  await expect(page.getByLabel("Message", { exact: true })).toHaveAttribute("data-tour-ring", "");
  await expect(tour.getByRole("status")).toHaveCount(0);
  await tour.getByRole("button", { name: "Skip" }).click();
  // Nothing is connected, so there's no model menu to point at yet: it says so and offers the key form.
  await expect(tour.getByRole("button", { name: "Add a key" })).toBeVisible();
  await tour.getByRole("button", { name: "Skip" }).click();

  await withAi(page, true);
  await expect(tour.getByRole("heading", { name: "Set the effort" })).toBeVisible();
  await tour.getByRole("button", { name: "Show me" }).click();
  await expect(page.locator("[data-tour-ring]")).toHaveAccessibleName(/^Effort/);
  await page.locator("[data-tour-ring]").click();
  await page.getByRole("slider", { name: "Effort" }).press("ArrowRight");
  await expect(tour.getByRole("status")).toHaveText("Done");
  await page.keyboard.press("Escape");
  await tour.getByRole("button", { name: "Next" }).click();

  // Without an AI, Orbit still takes the job itself.
  await withAi(page, false);
  await tour.getByRole("button", { name: "Open Orbit" }).click();
  await page.getByLabel("Message Stjarna").fill("remind me to call the dentist tomorrow at 10");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(tour.getByRole("status")).toHaveText("Done");
  await tour.getByRole("button", { name: "Finish" }).click();
  await expect(tour).toHaveCount(0);

  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "Settings", exact: true }).getByRole("button", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Take the tour" }).click();
  await expect(tour.getByText("Step 1 of 5")).toBeVisible();
  await tour.getByRole("button", { name: "Close the tour" }).click();
  await openMenu(page);
  await expect(tour).toHaveCount(0);
});
