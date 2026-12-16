import { expect, test } from "@playwright/test";

test("the app manifest has wide screenshots for the computer install window, and they load", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = (await res.json()) as { screenshots?: { src: string; sizes: string; form_factor?: string }[] };
  expect(m.screenshots?.length).toBeGreaterThan(0);
  for (const s of m.screenshots!) {
    expect(s.form_factor).toBe("wide");
    expect(s.sizes).toBe("1280x800");
    const img = await request.get(s.src);
    expect(img.ok(), s.src).toBe(true);
    expect(img.headers()["content-type"]).toContain("image/webp");
  }
});
