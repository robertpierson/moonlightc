import { expect, test } from "@playwright/test";
import { nav } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("moonc:v1")) return;
    localStorage.setItem(
      "moonc:v1",
      JSON.stringify({
        connections: [],
        chats: [],
        favorites: [],
        modes: [],
        mcpServers: [{ id: "n1", name: "Notes server", kind: "http", url: "https://example.com/mcp", enabled: true, tools: [], policy: {} }],
        subscriptions: { items: [{ service: "Gym", amount: 30, currency: "USD", period: "monthly" }], remindDays: 3 },
      }),
    );
  });
});

test("removing a connector can be undone", async ({ page }) => {
  test.skip(test.info().project.name === "mobile", "settings side menu is the desktop layout");
  await page.goto("/app");
  await nav(page, "Connections");
  const remove = page.getByRole("button", { name: "Remove Notes server" });
  await remove.click();
  await expect(remove).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(remove).toHaveCount(1);
});

test("removing a subscription can be undone", async ({ page }) => {
  // Subscriptions starts hidden from the sidebar; a link still opens it.
  await page.goto("/app?open=subscriptions");
  const list = page.getByRole("list", { name: "Your subscriptions" });
  await list.getByRole("button", { name: "Remove Gym" }).click();
  await expect(page.getByText("Removed Gym.")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("list", { name: "Your subscriptions" }).getByText("Gym")).toBeVisible();
});
