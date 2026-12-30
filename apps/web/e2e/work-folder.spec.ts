import { expect, test } from "@playwright/test";

// Working in your own folder with Claude Code. The PC app is a stand-in here: the real git part is tested in
// apps/desktop/src/repo.test.mjs.
const app = () => {
  const calls: unknown[][] = [];
  const rec = (name: string, result?: unknown) => async (...a: unknown[]) => (calls.push([name, ...a]), result);
  const folder = "C:\\Code\\candle-shop";
  let files = [
    { path: "src/login.ts", state: "changed", added: 2, removed: 1 },
    { path: "src/login.test.ts", state: "new", added: 0, removed: 0 },
  ];
  let hear: (id: string, line: string) => void = () => {};
  // Parts of the PC app this test doesn't look at: listeners never fire and questions get no answer.
  const quiet = (known: object = {}) =>
    new Proxy(known, { get: (t, k) => (k in t ? t[k as keyof typeof t] : String(k).startsWith("on") ? () => () => {} : async () => undefined) });
  Object.assign(window, {
    __calls: calls,
    moonc: {
      platform: "win32",
      version: "9.9.9",
      hardware: async () => ({ ramGB: 16, cores: 8, gpus: [] }),
      ...Object.fromEntries(["engine", "projects", "mini", "clipboard"].map((k) => [k, quiet()])),
      computer: quiet({ status: async () => ({ active: false }) }),
      remote: quiet({ state: async () => [], grants: async () => [], audit: async () => [] }),
      device: { info: async () => ({ id: "d1", name: "testpc" }) },
      secrets: { get: async () => null, set: async () => {} },
      settings: quiet({ get: async () => ({ openAtLogin: false, keepRunning: false }) }),
      keys: { scan: async () => [] },
      notify: async () => {},
      onDeepLink: () => () => {},
      ollama: { status: async () => ({ installed: false, running: false, models: [] }) },
      terminals: quiet({ tools: async () => [] }),
      files: { grants: async () => (calls.some((c) => c[0] === "grant") ? [folder] : []), grant: rec("grant", [folder]), audit: async () => [] },
      claude: quiet({
        status: async () => ({ installed: true, version: "2.1.0" }),
        onEvent: (cb: typeof hear) => ((hear = cb), () => {}),
        run: async (id: string, ...a: unknown[]) => {
          calls.push(["run", ...a]);
          const text = String(a[0]).startsWith("Write a git commit message") ? "Keep spaces in passwords" : "Fixed.";
          setTimeout(() => {
            hear(id, JSON.stringify({ type: "assistant", session_id: "s1", message: { content: [{ type: "text", text }] } }));
            hear(id, JSON.stringify({ type: "result", subtype: "success", session_id: "s1" }));
          }, 50);
          return true;
        },
        stop: async () => true,
      }),
      repo: {
        trust: async () => (calls.push(["trust"]), calls.filter((c) => c[0] === "trust").length > 1),
        status: async () => ({ root: folder, branch: "main", files }),
        diff: async (_f: string, p: string) => `diff --git a/${p} b/${p}\n--- a/${p}\n+++ b/${p}\n@@ -1,2 +1,3 @@\n const form = read();\n-login(form.password.trim());\n+login(form.password);\n+// changed ${p}`,
        commit: async (_f: string, paths: string[], message: string) => {
          calls.push(["commit", paths, message]);
          files = files.filter((f) => !paths.includes(f.path));
          return "abc1234";
        },
        putAside: async (_f: string, paths: string[]) => {
          calls.push(["putAside", paths]);
          files = [];
        },
        bringBack: rec("bringBack"),
      },
    },
  });
};

test("Claude Code works in a folder you pick, and you commit what it changed", async ({ page }) => {
  await page.addInitScript(app);
  page.setDefaultTimeout(8000);
  await page.goto("/app");
  const calls = () => page.evaluate(() => (window as unknown as { __calls: unknown[][] }).__calls);
  const main = page.getByRole("main");
  await page.getByRole("combobox", { name: "Choose model" }).click();
  await page.getByRole("option", { name: /Claude|Sonnet|Opus/ }).first().click();

  await main.getByRole("button", { name: "Pick a folder to work in" }).click();
  await page.getByRole("menuitem", { name: "Open a folder" }).click();
  // The first time they say no to trusting it, so the chat stays without a folder.
  await expect.poll(async () => (await calls()).filter((c) => c[0] === "trust").length).toBe(1);
  await expect(main.getByRole("button", { name: "Pick a folder to work in" })).toBeVisible();
  await main.getByRole("button", { name: "Pick a folder to work in" }).click();
  await page.getByRole("menuitem", { name: /candle-shop/ }).click();
  await expect(main.getByRole("button", { name: "Folder: candle-shop" })).toBeVisible();

  await page.getByLabel("Message", { exact: true }).fill("fix the login");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Fixed.");
  expect((await calls()).find((c) => c[0] === "run")?.at(-1)).toBe("C:\\Code\\candle-shop");

  await main.getByRole("button", { name: /main\s*2 changed/ }).click();
  const box = page.getByRole("dialog", { name: "Changes in candle-shop" });
  await expect(box.getByLabel("Changes in src/login.ts")).toContainText("+login(form.password);");
  await box.getByRole("button", { name: "src/login.test.ts" }).click();
  await expect(box.getByLabel("Changes in src/login.test.ts")).toContainText("changed src/login.test.ts");
  if (process.env.MOONC_SHOT) await page.screenshot({ path: process.env.MOONC_SHOT });

  await expect(box.getByRole("button", { name: "Commit 2 files" })).toBeDisabled();
  await box.getByRole("button", { name: "Write it for me" }).click();
  await expect(box.getByLabel("What changed", { exact: true })).toHaveValue("Keep spaces in passwords");
  await box.getByRole("checkbox", { name: "Include src/login.test.ts" }).uncheck();
  await box.getByRole("button", { name: "Commit 1 file" }).click();
  await expect(page.getByText("Committed 1 file (abc1234).")).toBeVisible();
  expect((await calls()).find((c) => c[0] === "commit")).toEqual(["commit", ["src/login.ts"], "Keep spaces in passwords"]);
  // Writing the message only looks, and never joins the chat's own Claude Code session.
  const asked = (await calls()).filter((c) => c[0] === "run").at(-1)!;
  expect(asked[2]).toBeUndefined();
  expect(asked[5]).toBe("plan");
});
