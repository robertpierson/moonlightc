import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

// A new person sees what each tab is for once, closes it, and can bring it back from Settings.
test("each tab says what it's for the first time, once", async ({ page }) => {
  await page.goto("/app");
  const chat = page.getByRole("region", { name: "About Chat" });
  await expect(chat).toContainText("Talk with any AI you connect");
  await chat.getByRole("button", { name: "Got it" }).click();
  await expect(chat).toHaveCount(0);

  // The tabs: beside the chats on wider screens, along the bottom on phones.
  const tabs = () => page.getByRole("group", { name: "Mode" }).or(page.getByRole("navigation", { name: "Tabs" })).locator("visible=true");
  const modes = tabs();
  await expect(modes.getByRole("button", { name: "Cloud" })).toHaveAttribute("title", /Hand off a whole job/);
  await modes.getByRole("button", { name: "Cloud" }).click();
  const cloud = page.getByRole("region", { name: "About Cloud" });
  await expect(cloud).toContainText("Chat to talk it through, Cloud to hand off a job, Orbit to keep track of it all.");
  await cloud.getByRole("button", { name: "Close the note about Cloud" }).click();

  await modes.getByRole("button", { name: "Orbit" }).click();
  await expect(page.getByRole("region", { name: "About Orbit" })).toContainText("Your assistant that remembers");

  // Closed stays closed.
  await page.reload();
  await tabs().getByRole("button", { name: "Chat" }).click();
  await expect(page.getByRole("region", { name: "About Chat" })).toHaveCount(0);
});

test("Settings has an About page with the version, links and license", async ({ page }) => {
  await page.goto("/app");
  await nav(page, "Settings");
  await page.getByRole("navigation", { name: "General pages" }).getByRole("button", { name: "About" }).click();
  const about = page.getByRole("region", { name: "Stjarna", exact: true });
  await expect(about.getByTestId("about-version")).toContainText("web app");
  await expect(about.getByRole("link", { name: /Source code on GitHub/ })).toHaveAttribute("href", "https://github.com/robertpierson/stjarna");
  await expect(about.getByRole("link", { name: "MIT License" })).toBeVisible();
  await about.getByRole("button", { name: "See what's new" }).click();
  await expect(page.getByRole("heading", { name: "What's new" })).toBeVisible();
});
