import { expect, test } from "@playwright/test";

// The installed app's icon offers shortcuts. Each one has to land somewhere, never on a silent blank chat.
test("the Remote control shortcut always says what happened", async ({ page }) => {
  test.skip(!!process.env.BASE_URL, "accounts are off only on the local server");
  await page.goto("/app?open=remote");
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await expect(page.getByText("Remote control isn't available in this version of MoonlightC.")).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
});

test("New session is the first shortcut", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.shortcuts[0]).toMatchObject({ name: "New session", url: "/app" });
});
