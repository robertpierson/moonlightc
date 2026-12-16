import { expect, test } from "@playwright/test";

// Installed on Android, MoonlightC is in other apps' Share menu. What's shared lands in the message box, unsent.
test("sharing from another app fills the message box", async ({ page }) => {
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.share_target).toMatchObject({ action: "/app", method: "GET" });

  await page.goto("/app?title=Cheap%20flights&text=Look%20at%20this&url=https%3A%2F%2Fexample.com%2Fdeal");
  const box = page.getByRole("combobox", { name: "Message" });
  await expect(box).toHaveValue("Cheap flights\nLook at this\nhttps://example.com/deal");
  // Nothing was sent, and a reload won't put it back.
  await expect(page).toHaveURL(/\/app$/);
});
