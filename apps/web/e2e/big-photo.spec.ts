import { expect, test } from "@playwright/test";

test("a big phone photo is shrunk to fit instead of being refused", async ({ page }) => {
  await page.goto("/app");
  const box = page.getByRole("combobox", { name: "Message" });
  await expect(box).toBeVisible();

  // Drop a 3000 x 2000 picture that is well over the 3 MB limit as a PNG.
  const size = await box.evaluate(async (el) => {
    const c = document.createElement("canvas");
    c.width = 3000;
    c.height = 2000;
    const ctx = c.getContext("2d")!;
    const img = ctx.createImageData(c.width, c.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const p = i / 4;
      const x = p % c.width;
      const y = Math.floor(p / c.width);
      img.data[i] = (x / 12 + Math.random() * 24) & 255;
      img.data[i + 1] = (y / 8 + Math.random() * 24) & 255;
      img.data[i + 2] = ((x + y) / 20 + Math.random() * 24) & 255;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/png"));
    const file = new File([blob], "photo.png", { type: "image/png" });
    const dt = new DataTransfer();
    dt.items.add(file);
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
    return blob.size;
  });
  expect(size).toBeGreaterThan(3 * 1024 * 1024);

  await expect(page.getByRole("button", { name: "Remove photo.jpg" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/limited to 3 MB/)).toHaveCount(0);
});
