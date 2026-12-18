import { expect, test } from "@playwright/test";

const ID = "ClassClassClassClass01";

// A teacher names a class, picks kits and gets one link. Students open it with no account; only the teacher sees a count.
test("make a class link, see the count as the teacher, open a kit, and stop sharing", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    (window as unknown as { shared: unknown[] }).shared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async (d: unknown) => void (window as unknown as { shared: unknown[] }).shared.push(d) });
  });
  const phone = info.project.name === "mobile";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let sent: { name?: string; kits?: string[]; token?: string } | undefined;
  let deleted: { token?: string } | undefined;
  let countAsked: { kind?: string; id?: string; token?: string } | undefined;
  // This test server has no database, so the sharing API is stood in for here.
  await page.route("**/api/share", (route) => route.fulfill({ json: { on: true } }));
  await page.route("**/api/class", (route) => {
    sent = route.request().postDataJSON() as typeof sent;
    return route.fulfill({ json: { id: ID } });
  });
  await page.route(`**/api/class/${ID}`, (route) => {
    if (route.request().method() === "DELETE") {
      deleted = route.request().postDataJSON() as { token?: string };
      return route.fulfill({ json: { ok: true } });
    }
    if (deleted) return route.fulfill({ status: 404, json: null });
    return route.fulfill({ json: { name: sent?.name, kits: sent?.kits, created_at: new Date().toISOString() } });
  });
  await page.route("**/api/opens", (route) => {
    countAsked = route.request().postDataJSON() as typeof countAsked;
    return route.fulfill({ json: { opens: 4 } });
  });

  await page.goto("/kits");
  await page.getByRole("link", { name: "Make a class link" }).click();
  await expect(page).toHaveURL(/\/class$/);
  await expect(page.getByRole("heading", { name: "Make a class link" })).toBeVisible();
  await page.getByLabel("Class name").fill("Biology, period 3");
  await page.getByRole("checkbox", { name: /Explain it simply/ }).uncheck();
  await page.getByRole("checkbox", { name: /Vocab drill/ }).check();
  await page.getByRole("button", { name: "Make class link" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`/class/${ID}$`) })).toBeVisible();
  if (phone) await expect.poll(() => page.evaluate(() => JSON.stringify((window as unknown as { shared: unknown[] }).shared))).toContain(`/class/${ID}`);
  else expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/class/${ID}`);
  expect(sent?.name).toBe("Biology, period 3");
  expect(sent?.kits).toEqual(["quiz-me", "flashcards", "vocab-drill"]);
  expect(sent?.token?.length).toBeGreaterThanOrEqual(16);
  // The link is listed for this device, so the teacher can find it again.
  await expect(page.getByRole("link", { name: "Biology, period 3" })).toBeVisible();

  await page.goto(`/class/${ID}`);
  await expect(page.getByRole("heading", { name: "Biology, period 3", level: 1 })).toBeVisible();
  await expect(page.getByText("Opened 4 times.")).toBeVisible();
  expect(countAsked).toEqual({ kind: "class", id: ID, token: sent?.token });
  await expect(page.getByRole("link", { name: /^Open / })).toHaveCount(3);

  await page.getByRole("link", { name: "Open Quiz me" }).click();
  await page.waitForURL(/\/app/);
  await expect(page.getByText("Quiz me is on")).toBeVisible();

  await page.goto(`/class/${ID}`);
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText("This class link doesn't work anymore.")).toBeVisible();
  expect(deleted?.token).toBe(sent?.token);
  expect(errors).toEqual([]);
});

test("a student sees the kits but no count, and opening is noted once", async ({ page }) => {
  let looked = false;
  await page.route(`**/api/class/${ID}`, (route) => route.fulfill({ json: { name: "Biology, period 3", kits: ["quiz-me", "not-a-kit"], created_at: new Date().toISOString() } }));
  await page.route("**/api/opens", (route) => {
    looked = true;
    return route.fulfill({ json: { opens: 4 } });
  });
  await page.goto(`/class/${ID}`);
  await expect(page.getByRole("link", { name: "Open Quiz me" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Open / })).toHaveCount(1);
  await expect(page.getByText(/Opened \d+ time/)).toHaveCount(0);
  expect(looked).toBe(false);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("moonc:opened"))).toContain(ID);
});

test("a server that can't make links says where to make one", async ({ page }) => {
  await page.route("**/api/share", (route) => route.fulfill({ json: { on: false } }));
  await page.goto("/class");
  await expect(page.getByText("Class links are made on the MoonlightC website.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make class link" })).toHaveCount(0);
});
