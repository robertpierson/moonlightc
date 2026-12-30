import { expect, test } from "@playwright/test";
import { openMenu } from "./helpers";

// Things the owner ran into, each with the steps that showed it.

test("Trash in Cloud stays in Cloud", async ({ page }) => {
  await page.addInitScript(() => {
    const old = { id: "c1", title: "Old goal", titled: true, workspace: "cowork", updatedAt: Date.now(), trashedAt: Date.now(), messages: [{ id: "m", role: "user", parts: [{ type: "text", text: "Old goal" }] }] };
    localStorage.setItem("moonc:v1", JSON.stringify({ chats: [], trash: [old], connections: [], favorites: [], modes: [] }));
  });
  await page.goto("/app?open=cowork");
  await openMenu(page);
  await page.getByRole("button", { name: /^Trash/ }).locator("visible=true").first().click();
  await expect(page.getByText("Old goal").locator("visible=true").first()).toBeVisible();
  await openMenu(page);
  await expect(page.getByRole("group", { name: "Mode" }).locator("visible=true").getByRole("button", { name: "Cloud" })).toHaveAttribute("aria-current", "page");
});

test("Private starts a chat that isn't saved, and turns off again", async ({ page }) => {
  await page.goto("/app");
  await openMenu(page);
  await page.getByRole("button", { name: "More ways to start" }).click();
  await page.getByRole("menuitem", { name: "New private chat" }).click();
  await expect(page.getByRole("heading", { name: "Private chat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Private", exact: true })).toHaveCount(0);
  await openMenu(page);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByRole("heading", { name: /What can I help with/ })).toBeVisible();
});

test("Settings from Orbit keeps Orbit's sidebar, and has 8 tabs at most", async ({ page }, info) => {
  test.skip(info.project.name === "mobile", "the sidebar is a menu on phones");
  await page.goto("/app?open=hub");
  await page.getByRole("complementary", { name: "Tasks" }).getByRole("button", { name: "Memory" }).click();
  const tabs = page.getByRole("navigation", { name: "Settings", exact: true });
  await expect(tabs.getByRole("button", { name: "Memory" })).toHaveAttribute("aria-current", "page");
  expect(await tabs.getByRole("button").count()).toBeLessThanOrEqual(8);
  await expect(page.getByRole("navigation", { name: "Orbit chats" })).toBeVisible();
});

test("the star turns, and Appearance can stop it", async ({ page }) => {
  await page.goto("/app");
  const star = page.locator(".star-turn");
  await expect(star).toHaveCSS("animation-name", "star-turn");
  await page.evaluate(() => document.documentElement.setAttribute("data-star-still", ""));
  await expect(star).toHaveCSS("animation-name", "none");
});
