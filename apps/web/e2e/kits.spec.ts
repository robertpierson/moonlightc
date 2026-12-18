import { expect, test } from "@playwright/test";

test.skip(!!process.env.BASE_URL, "needs the local test server");

const ID = "KitKitKitKitKitKit01";

// Ten ready-made study kits. Using one opens the app with it turned on as the chat's mode.
test("use a ready-made study kit from the gallery", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/kits");
  await expect(page.getByRole("heading", { name: "Study kits", level: 1 })).toBeVisible();
  // The kits are framed as learning the material, not doing the work for you.
  await expect(page.getByText(/helps you understand the material, not skip it/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Use / })).toHaveCount(10);

  await page.getByRole("link", { name: "About Quiz me" }).click();
  await expect(page.getByRole("heading", { name: "Quiz me", level: 1 })).toBeVisible();
  await page.getByText("What it tells the AI").click();
  await expect(page.getByText("Ask me 5 questions about the notes I paste")).toBeVisible();

  await page.getByRole("link", { name: "Use this kit" }).click();
  await page.waitForURL(/\/app/);
  await expect(page.getByText("Quiz me is on")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mode", exact: true }).first()).toHaveText(/Quiz me/);
  // The link isn't kept in the address, so a reload doesn't add it again.
  expect(new URL(page.url()).searchParams.get("kit")).toBeNull();
  expect(errors).toEqual([]);
});

// A kit link that no longer works says so instead of failing quietly.
test("a broken kit link says it doesn't work", async ({ page }) => {
  await page.goto("/app?kit=no-such-kit");
  await expect(page.getByText("That kit link doesn't work anymore")).toBeVisible();
});

// Anyone can make a kit and share it as a link, no account needed. The link opens the app with the kit on.
test("make your own kit, share it, use it and stop sharing", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => {
    (window as unknown as { shared: unknown[] }).shared = [];
    Object.defineProperty(navigator, "share", { configurable: true, value: async (d: unknown) => void (window as unknown as { shared: unknown[] }).shared.push(d) });
  });
  const phone = info.project.name === "mobile";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let sent: Record<string, string> | undefined;
  let deleted: { token?: string } | undefined;
  // This test server has no database, so the sharing API is stood in for here.
  await page.route("**/api/share", (route) => route.fulfill({ json: { on: true } }));
  await page.route("**/api/kit", async (route) => {
    sent = route.request().postDataJSON() as Record<string, string>;
    return route.fulfill({ json: { id: ID } });
  });
  await page.route(`**/api/kit/${ID}`, async (route) => {
    if (route.request().method() === "DELETE") {
      deleted = route.request().postDataJSON() as { token?: string };
      return route.fulfill({ json: { ok: true } });
    }
    if (deleted) return route.fulfill({ status: 404, json: null });
    return route.fulfill({ json: { name: sent?.name, about: sent?.about, instructions: sent?.instructions, created_at: new Date().toISOString() } });
  });

  await page.goto("/kits");
  await page.getByLabel("Name").fill("Bio 101 quiz");
  await page.getByLabel("One line about it (optional)").fill("Cells and genetics");
  await page.getByLabel("What the AI should do").fill("Ask me about cells and genetics, one question at a time.");
  await page.getByRole("button", { name: "Make a link" }).click();
  await expect(page.getByRole("link", { name: new RegExp(`/kits/${ID}$`) })).toBeVisible();
  if (phone) await expect.poll(() => page.evaluate(() => JSON.stringify((window as unknown as { shared: unknown[] }).shared))).toContain(`/kits/${ID}`);
  else expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`/kits/${ID}`);
  expect(sent?.name).toBe("Bio 101 quiz");
  expect(sent?.about).toBe("Cells and genetics");
  expect(sent?.token?.length).toBeGreaterThanOrEqual(16);

  await page.goto(`/kits/${ID}`);
  await expect(page.getByRole("heading", { name: "Bio 101 quiz", level: 1 })).toBeVisible();
  await expect(page.getByText("Cells and genetics", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Use this kit" }).click();
  await page.waitForURL(/\/app/);
  await expect(page.getByText("Bio 101 quiz is on")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mode", exact: true }).first()).toHaveText(/Bio 101 quiz/);

  // The browser that made the link can take it down.
  await page.goto(`/kits/${ID}`);
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText("This kit link doesn't work anymore")).toBeVisible();
  expect(deleted?.token).toBe(sent?.token);
  expect(errors).toEqual([]);
});

// A server that can't make links still shows the ready-made kits, and no form to share your own.
test("no kit sharing when this server can't share", async ({ page }) => {
  await page.route("**/api/share", (route) => route.fulfill({ json: { on: false } }));
  await page.goto("/kits");
  await expect(page.getByRole("link", { name: /^Use / })).toHaveCount(10);
  await expect(page.getByText("You can make your own in MoonlightC under Modes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Make a link" })).toHaveCount(0);
});
