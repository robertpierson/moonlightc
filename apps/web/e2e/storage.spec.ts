import { expect, test, type Page, type Route } from "@playwright/test";
import { nav, openMenu } from "./helpers";

// Cowork > Storage against the deployed site, with its Supabase answered here (a pretend signed-in person).
// The encrypted transfer itself is covered by src/lib/pc-storage.test.ts and a real-browser WebRTC run.
test.skip(!process.env.BASE_URL, "accounts are only switched on for the deployed site");

const ME = "11111111-1111-4111-8111-111111111111";
const b64url = (s: string) => Buffer.from(s).toString("base64url");
const jwt = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" })) + "." + b64url(JSON.stringify({ sub: ME, role: "authenticated", aal: "aal1", exp: 4102444800 })) + ".x";
const user = { id: ME, aud: "authenticated", role: "authenticated", email: "test@example.com", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" };

async function fake(page: Page, devices: Record<string, unknown>[]) {
  const json = (r: Route, body: unknown) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  await page.route(/supabase\.co\/(auth|rest|realtime|storage|functions)\//, async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const one = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    if (path.endsWith("/auth/v1/user")) return json(route, user);
    if (path.includes("/auth/v1/factors") || path.includes("/auth/v1/")) return json(route, {});
    if (path.endsWith("/rpc/security_level")) return json(route, 1);
    if (path.includes("/rpc/")) return json(route, null);
    if (path.endsWith("/profiles")) {
      const p = { id: ME, username: "shawn", display_name: "Shawn", age_confirmed: true, onboarded_at: "2026-01-01T00:00:00Z", is_admin: false };
      return json(route, one ? p : [p]);
    }
    if (path.endsWith("/devices")) return json(route, devices);
    return json(route, one ? null : []);
  });
  const ref = "znkusjdspjssmwohrbzl";
  const session = { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: 4102444800, user };
  await page.context().addCookies([{ name: `sb-${ref}-auth-token`, value: `base64-${b64url(JSON.stringify(session))}`, url: process.env.BASE_URL! }]);
}

async function openStorage(page: Page) {
  await page.goto("/app");
  await nav(page, "Cowork");
  await openMenu(page);
  await page.getByRole("button", { name: "Storage", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Storage" })).toBeVisible();
}

test("Cowork > Storage: with no PC sharing yet, it says how to start", async ({ page }) => {
  await fake(page, []);
  await openStorage(page);
  await expect(page.getByText(/encrypted end to end with post-quantum keys/)).toBeVisible();
  await expect(page.getByText("No PC is sharing storage yet")).toBeVisible();
  await expect(page.getByRole("link", { name: "Get MoonlightC for your PC" })).toHaveAttribute("href", "/download");
  await page.screenshot({ path: test.info().outputPath("storage-empty.png") });
});

test("Cowork > Storage: a PC sharing storage shows up (two-step sign-in comes first)", async ({ page }) => {
  await fake(page, [{ id: "pc1", name: "Gaming PC", os: "win32", remote_enabled: false, storage_on: true, local_models: [], app_version: "0.6.74", last_seen: new Date().toISOString() }]);
  await openStorage(page);
  await expect(page.getByText("No PC is sharing storage yet")).toHaveCount(0);
  await expect(page.getByText(/two-step/i).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("storage-pc.png") });
});
