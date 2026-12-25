import { expect, test } from "@playwright/test";

// When this site's small storage is full, pictures in chats are kept in the bigger browser storage, not dropped.
const BIG = 300_000;

test("a picture survives a reload when storage is full", async ({ page, isMobile }) => {
  test.skip(isMobile, "uses the desktop sidebar");
  await page.addInitScript((big) => {
    const real = Storage.prototype.setItem;
    if (!localStorage.getItem("moonc:v1")) {
      const pic = `data:image/png;base64,${"A".repeat(big)}`;
      const chat = (id: string, title: string, withPic: boolean) => ({
        id,
        title,
        titled: true,
        updatedAt: Date.now() - (withPic ? 0 : 1000),
        messages: [{ id: `m-${id}`, role: "user", parts: [{ type: "text", text: `About ${title}` }, ...(withPic ? [{ type: "file", mediaType: "image/png", filename: "beach.png", url: pic }] : [])] }],
      });
      real.call(localStorage, "moonc:v1", JSON.stringify({ chats: [chat("c1", "Beach trip", true), chat("c2", "Old notes", false)], connections: [], favorites: [], modes: [] }));
    }
    // Pretend the site's storage holds only about 100 KB.
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === "moonc:v1" && v.length > 100_000) throw new DOMException("full", "QuotaExceededError");
      return real.call(this, k, v);
    };
  }, BIG);
  await page.goto("/app");

  // Any change saves the state: it no longer fits, so the small copy goes here and the whole one to IndexedDB.
  await page.getByRole("button", { name: "Options for Old notes" }).locator("visible=true").click();
  await page.getByRole("menuitem", { name: "Move to Trash" }).click();
  await expect(page.getByRole("button", { name: "Options for Old notes" }).locator("visible=true")).toHaveCount(0);
  await expect(page.getByText(/aren't kept after you close MoonlightC/)).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("moonc:v1") ?? "{}")._full ?? 0)).toBeGreaterThan(0);

  await page.reload();
  await page.getByText("Beach trip").first().click();
  const img = page.getByRole("img", { name: "beach.png" });
  await expect(img).toBeVisible();
  expect(((await img.getAttribute("src")) ?? "").length).toBeGreaterThan(BIG);
  await expect(page.getByText(/wasn't kept/)).toHaveCount(0);
});
