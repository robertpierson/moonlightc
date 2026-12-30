import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { _electron as electron, expect, test } from "@playwright/test";

let app;
let page;
const grantDir = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-share-"));
fs.writeFileSync(path.join(grantDir, "hello.txt"), "hi");
const userData = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-e2e-"));
const launch = (env = {}) => electron.launch({ args: ["."], env: { ...process.env, MOONC_E2E_AUTO_APPROVE: "1", MOONC_E2E_USER_DATA: userData, MOONC_E2E_GRANT_DIR: grantDir, MISTRAL_API_KEY: "test-mistral-key-0000111122223333", ...env }, cwd: new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
test.beforeAll(async () => {
  app = await launch();
  page = await app.firstWindow();
  await page.waitForURL(/127\.0\.0\.1:\d+\/app/);
});
test.afterAll(async () => {
  await app?.evaluate(({ app }) => app.quit());
});

test("opens the app from its own local server with the desktop bridge", async () => {
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  const info = await page.evaluate(() => ({ platform: window.moonc?.platform, version: window.moonc?.version, node: typeof window.require }));
  expect(info.platform).toBe(process.platform);
  expect(info.version).toMatch(/\d+\.\d+\.\d+/);
  expect(info.node).toBe("undefined"); // no Node.js in pages
});

test("reads hardware", async () => {
  const hw = await page.evaluate(() => window.moonc.hardware());
  expect(hw.ramGB).toBeGreaterThan(0);
  expect(hw.cores).toBeGreaterThan(0);
});

test("runs a real terminal", async () => {
  const cmd = process.platform === "win32" ? 'echo ("moon-ok-" + 6*7)' : "echo moon-ok-$((6*7))";
  const out = await page.evaluate(
    (cmd) =>
      new Promise(async (resolve) => {
        let buf = "";
        const t = await window.moonc.terminals.create({ cols: 80, rows: 24 });
        window.moonc.terminals.onData(t.id, (d) => {
          buf += d;
          if (buf.includes("moon-ok-42")) {
            window.moonc.terminals.kill(t.id);
            resolve(buf);
          }
        });
        window.moonc.terminals.write(t.id, "echo moon-ok-$((6*7))\r");
      }),
  );
  expect(out).toContain("moon-ok-42");
});

test("pages can call the local API", async () => {
  const status = await page.evaluate(() => fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((r) => r.status));
  expect(status).toBe(400); // same-origin call reaches the handler (bad body)
});

// Code opens from the palette or a link (it is not a sidebar section any more).
const openSection = (id) => page.goto(new URL(`/app?open=${id}`, page.url()).href);
const openCode = () => openSection("code");

// Local models lives in Settings.
/** Settings pages that belong together share a tab: press the tab, then the page inside it. */
async function openSettings(tab, name) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("navigation", { name: "Settings" }).getByRole("button", { name: tab, exact: true }).click();
  await page.getByRole("navigation", { name: `${tab} pages` }).getByRole("button", { name, exact: true }).click();
}
const openLocalModels = () => openSettings("Models", "Local models");

test("desktop sections: local models, terminal, projects", async () => {
  await openLocalModels();
  await expect(page.getByRole("heading", { name: "Local models" })).toBeVisible();
  await expect(page.getByText(/This computer: .* GB memory/)).toBeVisible({ timeout: 15000 });
  // Stjarna's own engine is offered first; Ollama is optional.
  await expect(page.getByRole("button", { name: /Get the engine|Update engine/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ollama (optional)" })).toBeVisible();
  expect((await page.evaluate(() => window.moonc.engine.status())).port).toBe(39391);
  // Terminal and local projects live in Code.
  await openSection("terminal");
  await expect(page.getByTestId("terminal").first()).toBeVisible();
  await openSection("projects");
  await expect(page.getByRole("button", { name: "Allow AI tool folders" })).toBeVisible();
  await openSection("chat");
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
});

test("keys are kept in the OS keychain, not in page storage", async () => {
  await page.evaluate(async () => {
    await window.moonc.secrets.set("key:test-conn", "sk-secret-value");
  });
  expect(await page.evaluate(() => window.moonc.secrets.get("key:test-conn"))).toBe("sk-secret-value");
  await page.evaluate(() => window.moonc.secrets.set("key:test-conn", null));
  expect(await page.evaluate(() => window.moonc.secrets.get("key:test-conn"))).toBeNull();
});

test("gate: download a local model with one click and chat with it (no cloud involved)", async () => {
  test.setTimeout(10 * 60_000);
  test.skip(!(await page.evaluate(() => window.moonc.ollama.status())).running, "Ollama isn't running on this machine");
  await openLocalModels();
  // Use the Hugging Face search + one-click download path with a tiny model to keep the test fast.
  await page.getByLabel("Search Hugging Face models").fill("SmolLM2-135M-Instruct-GGUF");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const row = page.getByRole("list", { name: "Hugging Face results" }).getByRole("listitem").filter({ hasText: /SmolLM2-135M-Instruct-GGUF/i }).first();
  const name = (await row.locator("span").first().innerText()).trim();
  if (await row.getByRole("button", { name: "Download" }).isVisible()) await row.getByRole("button", { name: "Download" }).click();
  await expect(row.getByText("Installed")).toBeVisible({ timeout: 9 * 60_000 });

  const installed = page.getByRole("list", { name: "Installed models" }).getByRole("listitem").filter({ hasText: `hf.co/${name}` }).first();
  await installed.getByRole("button", { name: "Chat" }).click();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toContainText(name.split("/")[1].slice(0, 10));
  await page.getByLabel("Message", { exact: true }).fill("Say hello in five words.");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.locator('[data-role="assistant"]').last()).toHaveText(/\w+/, { timeout: 120_000 });
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible({ timeout: 120_000 });
});

test("gate: Claude Code opens in the built-in terminal (if installed)", async () => {
  const tools = await page.evaluate(() => window.moonc.terminals.tools());
  test.skip(!tools.find((t) => t.id === "claude")?.installed, "Claude Code isn't installed on this machine");
  await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Chat" }).click();
  await openCode();
  await page.getByRole("button", { name: "Terminal" }).click();
  await page.getByRole("main").getByRole("button", { name: "Claude Code" }).click();
  await expect(page.getByRole("tab", { name: "Claude Code" })).toBeVisible();
  // Claude Code draws its own UI; seeing any of its output proves it launched inside our terminal.
  await expect(page.getByTestId("terminal").last()).toContainText(/Claude|claude|trust|Welcome/, { timeout: 30000 });
  await page.getByRole("button", { name: "Close Claude Code" }).click();
});

test("detects an LM Studio server on this computer and uses its models", async () => {
  const { spawn } = await import("node:child_process");
  const busy = await fetch("http://127.0.0.1:1234/v1/models").then(() => true, () => false);
  test.skip(busy, "something already uses port 1234");
  const mock = spawn(process.execPath, ["../web/e2e/mock-openai.mjs"], { env: { ...process.env, MOCK_PORT: "1234" }, stdio: "ignore" });
  try {
    await new Promise((r) => setTimeout(r, 800));
    await openLocalModels();
    await page.reload();
    await openLocalModels();
    await page.getByRole("button", { name: "Use its models" }).click();
    await expect(page.getByText("LM Studio connected: 2 models.")).toBeVisible();
  } finally {
    mock.kill();
  }
});

test("automations run on a schedule or on demand and keep a history", async () => {
  const { spawn } = await import("node:child_process");
  const mock = spawn(process.execPath, ["../web/e2e/mock-openai.mjs"], { env: { ...process.env, MOCK_PORT: "4011" }, stdio: "ignore" });
  try {
    await new Promise((r) => setTimeout(r, 800));
    await page.evaluate(async () => {
      const res = await fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4011/v1" }) });
      const { models } = await res.json();
      const s = JSON.parse(localStorage.getItem("moonc:v1") || "{}");
      s.connections = [...(s.connections || []), { id: "mock4011", providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4011/v1", label: "Mock", models, addedAt: 0 }];
      s.lastModel = { connectionId: "mock4011", modelId: "mock-fast" };
      localStorage.setItem("moonc:v1", JSON.stringify(s));
    });
    await openSection("automations");
    await page.getByRole("button", { name: "New automation" }).click();
    await page.getByLabel("Name", { exact: true }).fill("Brief");
    await page.getByLabel("What should the AI do?").fill("summarize my day");
    await page.getByRole("button", { name: "Save automation" }).click();
    await expect(page.getByText("Every day at 08:00")).toBeVisible();
    await page.getByRole("button", { name: "Run now" }).click();
    await page.getByText(/Run history \(1\)/).click();
    await expect(page.getByRole("list", { name: "Brief runs" })).toContainText("Echo from mock-fast: summarize my day");
    await page.getByRole("button", { name: "Continue in chat" }).click();
    await expect(page.locator('[data-role="assistant"]').last()).toContainText("summarize my day");
  } finally {
    mock.kill();
  }
});

test("computer use: approval, overlay, screenshot, real input, audit log, stop and panic hotkey", async () => {
  const robot = (await import("@jitsi/robotjs")).default;
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  expect(await page.evaluate(() => window.moonc.computer.start("e2e check"))).toBe(true);
  await expect(page.getByRole("status").filter({ hasText: "The AI is using this PC: e2e check" })).toBeVisible();
  const overlayOpen = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().startsWith("data:text/html")));
  await expect.poll(overlayOpen).toBe(true); // the on-screen frame

  const shot = await page.evaluate(() => window.moonc.computer.act({ action: "screenshot" }));
  expect(shot.width).toBeLessThanOrEqual(1280);
  expect(shot.image.length).toBeGreaterThan(1000);

  await page.evaluate(() => window.moonc.computer.act({ action: "move", x: 40, y: 40 }));
  const after = robot.getMousePos();
  expect(Math.abs(after.x - 40 * (robot.getScreenSize().width / shot.width))).toBeLessThan(3);

  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "The AI is using this PC" })).toHaveCount(0);
  await expect.poll(overlayOpen).toBe(false);
  await expect(page.evaluate(() => window.moonc.computer.act({ action: "screenshot" }))).rejects.toThrow(/No computer-use session/);

  // The global panic hotkey ends a session from anywhere.
  await page.evaluate(() => window.moonc.computer.start("panic check"));
  robot.keyTap("m", ["control", "alt", "shift"]);
  await expect.poll(() => page.evaluate(() => window.moonc.computer.status().then((s) => s.active))).toBe(false);

  const log = await page.evaluate(() => window.moonc.computer.audit());
  const actions = log.map((e) => e.action);
  for (const a of ["session.start", "step", "session.end"]) expect(actions).toContain(a);
  expect(log.find((e) => e.action === "session.end")?.reason).toBe("panic hotkey");
});

test("computer use through chat: the model takes a screenshot after the PC approves", async () => {
  const { spawn } = await import("node:child_process");
  const mock = spawn(process.execPath, ["../web/e2e/mock-openai.mjs"], { env: { ...process.env, MOCK_PORT: "4012" }, stdio: "ignore" });
  try {
    await new Promise((r) => setTimeout(r, 800));
    await page.evaluate(async () => {
      const res = await fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4012/v1" }) });
      const { models } = await res.json();
      const s = JSON.parse(localStorage.getItem("moonc:v1") || "{}");
      s.connections = [...(s.connections || []).filter((c) => c.id !== "mock4012"), { id: "mock4012", providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4012/v1", label: "Mock PC", models, addedAt: 0 }];
      s.lastModel = { connectionId: "mock4012", modelId: "mock-fast" };
      localStorage.setItem("moonc:v1", JSON.stringify(s));
    });
    await page.reload();
    // Screen control lives in Agent.
    await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Cloud" }).click();
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByRole("button", { name: "Use this PC" }).click();
    await page.getByLabel("Message", { exact: true }).fill("please use the computer");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText("Looked at the screen")).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-role="assistant"]').last()).toContainText("Tool says", { timeout: 20000 });
  } finally {
    mock.kill();
    await page.evaluate(() => window.moonc.computer.stop());
  }
});

test("files: the AI reads shared folders and asks before writing", async () => {
  test.setTimeout(120_000);
  // Folders are shared from Cloud's "Can use" strip.
  await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Cloud" }).click();
  await page.getByRole("button", { name: "Share a folder" }).click();
  await expect(page.getByRole("button", { name: "1 folder" })).toBeVisible();
  const { spawn } = await import("node:child_process");
  const mock = spawn(process.execPath, ["../web/e2e/mock-openai.mjs"], { env: { ...process.env, MOCK_PORT: "4013" }, stdio: "ignore" });
  try {
    await new Promise((r) => setTimeout(r, 800));
    await page.evaluate(async () => {
      const res = await fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4013/v1" }) });
      const { models } = await res.json();
      const s = JSON.parse(localStorage.getItem("moonc:v1") || "{}");
      s.connections = [...(s.connections || []).filter((c) => c.id !== "mock4013"), { id: "mock4013", providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4013/v1", label: "Mock files", models, addedAt: 0 }];
      s.lastModel = { connectionId: "mock4013", modelId: "mock-fast" };
      localStorage.setItem("moonc:v1", JSON.stringify(s));
    });
    await page.reload();
    await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Cloud" }).click();
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByLabel("Message", { exact: true }).fill("list my files");
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator('[data-role="assistant"]').last()).toContainText("moonc-share-", { timeout: 20000 });

    await page.getByLabel("Message", { exact: true }).fill("save a note");
    await page.getByRole("button", { name: "Send message" }).click();
    await page.getByRole("group", { name: /Approve write/ }).getByRole("button", { name: "Allow once" }).click();
    await expect.poll(() => fs.existsSync(path.join(grantDir, "note.txt")), { timeout: 20000 }).toBe(true);
    expect(fs.readFileSync(path.join(grantDir, "note.txt"), "utf8")).toBe("hello from the moon");
  } finally {
    mock.kill();
  }
});

test("chats and settings survive a restart (same local address every launch)", async () => {
  test.setTimeout(120_000); // two full app starts; slow on CI runners
  const before = new URL(page.url()).port;
  await openSettings("Account", "Profile");
  await page.getByLabel("Your name").fill("Restart check");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Restart check").first()).toBeVisible();
  const gone = new Promise((r) => app.process().once("exit", r));
  await app.evaluate(({ app }) => app.quit());
  await gone;
  await app.close().catch(() => {});
  app = await launch();
  // Playwright sometimes misses the first window of a quick relaunch; a real startup failure fails both tries.
  page = await app.firstWindow({ timeout: 20_000 }).catch(async () => {
    await app.close().catch(() => {});
    app = await launch();
    return app.firstWindow();
  });
  await page.waitForURL(/127\.0\.0\.1:\d+\/app/);
  expect(new URL(page.url()).port).toBe(before);
  await openSettings("Account", "Profile");
  await expect(page.getByLabel("Your name")).toHaveValue("Restart check");
});

test("remote control: allowed device sees the screen; only what it was allowed; home folder only; panic disconnects", async () => {
  const robot = (await import("@jitsi/robotjs")).default;
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    const c = await b.connect({ id: "phone-test", name: "Test phone" }, ["view", "files"]);
    const f = await b.frame("phone-test");
    const fail = async (fn) => {
      try {
        await fn();
        return "";
      } catch (e) {
        return String(e.message);
      }
    };
    const home = await b.list("phone-test");
    return {
      c,
      jpeg: f.image.startsWith("/9j/"),
      input: await fail(() => b.input("phone-test", { action: "click", x: 1, y: 1 })),
      noTerminal: await fail(() => b.exec("phone-test", "echo hi")),
      stranger: await fail(() => b.frame("someone-else")),
      outside: await fail(() => b.list("phone-test", home.path + "/../..")),
      homeOk: Array.isArray(home.entries),
      sessions: (await b.state()).length,
    };
  });
  expect(r.c).toEqual({ allowed: true, tiers: ["view", "files"] });
  expect(r.jpeg).toBe(true);
  expect(r.input).toContain("mouse and keyboard");
  expect(r.noTerminal).not.toBe("");
  expect(r.stranger).toContain("Not connected");
  expect(r.outside).toContain("home folder");
  expect(r.homeOk).toBe(true);
  expect(r.sessions).toBe(1);

  robot.keyTap("m", ["control", "alt", "shift"]);
  await expect.poll(() => page.evaluate(() => window.moonc.remote.state().then((s) => s.length)), { timeout: 5000 }).toBe(0);
  const log = await page.evaluate(() => window.moonc.remote.audit());
  expect(log.find((e) => e.action === "end")?.reason).toBe("panic hotkey");
});

test("home PC: a device allowed the terminal runs commands in the home folder only", async () => {
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    await b.connect({ id: "laptop-test", name: "Test laptop" }, ["files", "terminal"]);
    const out = await b.exec("laptop-test", "echo moon-home");
    let outside = "";
    await b.exec("laptop-test", "echo x", "../..").catch((e) => (outside = String(e.message)));
    await b.end("laptop-test", "test done");
    return { out, outside };
  });
  expect(r.out.exitCode).toBe(0);
  expect(r.out.stdout).toContain("moon-home");
  expect(r.outside).toContain("home folder");
  const log = await page.evaluate(() => window.moonc.remote.audit());
  expect(log.some((e) => e.action === "exec")).toBe(true);
});

test("trusted mode: your own devices connect without the Allow prompt (logged)", async () => {
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    await b.setTrusted(true);
    const c = await b.connect({ id: "tablet-test", name: "Test tablet" }, ["view"]);
    await b.end("tablet-test", "test done");
    const off = await b.setTrusted(false);
    return { c, off, log: (await b.audit()).map((e) => e.action) };
  });
  expect(r.c.allowed).toBe(true);
  expect(r.off).toBe(false);
  expect(r.log).toContain("approve.trusted");
  expect(r.log).toContain("trust.on");
});

test("quick connect reads the clipboard only when it holds a key", async () => {
  await app.evaluate(({ clipboard }) => clipboard.writeText("sk-ant-test-0000111122223333"));
  expect(await page.evaluate(() => window.moonc.clipboard.readKey())).toBe("sk-ant-test-0000111122223333");
  await app.evaluate(({ clipboard }) => clipboard.writeText("my private note with spaces"));
  expect(await page.evaluate(() => window.moonc.clipboard.readKey())).toBeNull();
});

test("the model library is in the sidebar again", async () => {
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Model library" }).click();
  await expect(page.getByRole("heading", { name: "Local models" })).toBeVisible();
});

test("screen video: only right after an allowed device asks, and it streams live frames", async () => {
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    const tryStream = () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then((s) => s, (e) => String(e));
    const before = await tryStream();
    await b.connect({ id: "viewer-test", name: "Test viewer" }, ["view"]);
    await b.allowStream("viewer-test");
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }).then((s) => s, (e) => String(e));
    if (typeof stream === "string") return { before: typeof before, stream };
    const audio = stream.getAudioTracks().length;
    // Loop the stream through a real peer connection and check frames arrive on the other end.
    const a = new RTCPeerConnection();
    const z = new RTCPeerConnection();
    a.onicecandidate = (e) => e.candidate && z.addIceCandidate(e.candidate);
    z.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate);
    stream.getTracks().forEach((t) => a.addTrack(t, stream));
    const got = new Promise((res) => (z.ontrack = (e) => res(e.streams[0])));
    await a.setLocalDescription(await a.createOffer());
    await z.setRemoteDescription(a.localDescription);
    await z.setLocalDescription(await z.createAnswer());
    await a.setRemoteDescription(z.localDescription);
    const v = document.createElement("video");
    v.muted = true;
    v.srcObject = await got;
    await v.play();
    await new Promise((res) => setTimeout(res, 1500));
    const size = v.videoWidth;
    stream.getTracks().forEach((t) => t.stop());
    a.close();
    z.close();
    const again = await tryStream();
    await b.end("viewer-test", "test done");
    return { before: typeof before, size, again: typeof again, audio };
  });
  console.log("screen sound tracks:", r.audio);
  expect(r.before).toBe("string"); // refused before any device asked
  expect(r.size).toBeGreaterThan(0); // live frames arrived
  expect(r.again).toBe("string"); // a permission is used once
});

test("your Claude Code is a model in Chat (if installed)", async () => {
  test.setTimeout(120_000);
  const status = await page.evaluate(() => window.moonc.claude.status());
  test.skip(!status.installed, "Claude Code isn't installed on this machine");
  await page.reload();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await page.getByRole("button", { name: "New chat" }).first().click();
  await page.getByRole("combobox", { name: "Choose model" }).click();
  // With several companies connected, pick Claude Code first; with one, its models show straight away.
  const company = page.getByRole("option", { name: /Claude Code \(your plan\)/ });
  if (await company.isVisible().catch(() => false)) await company.click();
  await page.getByRole("option", { name: /Sonnet \d/ }).click();
  await page.getByLabel("Message", { exact: true }).fill("What is 4242 plus 1? Reply with the number only.");
  await page.getByRole("button", { name: "Send message" }).click();
  // Either Claude Code answers, or (signed out / no credits) it says what to do.
  await expect(page.getByText(/4243|sign in again|usage credits/i).first()).toBeVisible({ timeout: 90_000 });
});

test("terminal: Ctrl+V pastes (e.g. a sign-in code)", async () => {
  await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Chat" }).click();
  await openCode();
  await page.getByRole("navigation", { name: "Sections" }).getByRole("button", { name: "Terminal" }).click();
  const term = page.getByTestId("terminal").last();
  await expect(term).toBeVisible();
  await app.evaluate(({ clipboard }) => clipboard.writeText("echo pasted-ok-123"));
  await term.click();
  await page.keyboard.press("Control+V");
  await page.keyboard.press("Enter");
  await expect(term).toContainText("pasted-ok-123", { timeout: 15_000 });
});

test("game mode input: held keys, mouse buttons and relative mouse moves (CI only: moves the real mouse)", async () => {
  test.skip(!process.env.CI, "moves the real mouse and keyboard");
  const robot = (await import("@jitsi/robotjs")).default;
  robot.moveMouse(300, 300);
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    await b.connect({ id: "game-test", name: "Game test" }, ["view", "control"]);
    await b.input("game-test", { action: "move_by", dx: 40, dy: -20 });
    await b.input("game-test", { action: "key_down", key: "shift" });
    await b.input("game-test", { action: "key_up", key: "shift" });
    await b.input("game-test", { action: "wheel", amount: 1 });
    const bad = await b.input("game-test", { action: "key_down", key: "rm -rf" }).then(() => "ignored", (e) => String(e));
    await b.end("game-test", "test done");
    return { bad };
  });
  const p = robot.getMousePos();
  // Raw mouse movement (what games read) goes through Windows' pointer speed, so only the direction is exact.
  expect(p.x).toBeGreaterThan(300);
  expect(p.y).toBeLessThan(300);
  expect(r.bad).toBe("ignored");
});

test("hover and drag: moves follow the pointer, a press with a position goes there first; hovering isn't logged (CI only)", async () => {
  test.skip(!process.env.CI, "moves the real mouse");
  const robot = (await import("@jitsi/robotjs")).default;
  robot.moveMouse(10, 10);
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    await b.connect({ id: "drag-test", name: "Drag test" }, ["view", "control"]);
    await b.input("drag-test", { action: "move", nx: 0.5, ny: 0.5 });
    const afterMove = (await b.audit()).filter((e) => e.clientId === "drag-test" && e.action === "input").length;
    await b.input("drag-test", { action: "mouse_down", nx: 0.25, ny: 0.25 });
    await b.input("drag-test", { action: "mouse_up", nx: 0.3, ny: 0.3 });
    const presses = (await b.audit()).filter((e) => e.clientId === "drag-test" && e.action === "press").length;
    await b.end("drag-test", "test done");
    return { afterMove, presses };
  });
  const s = robot.getScreenSize();
  const p = robot.getMousePos();
  // Released at 30% across, 30% down.
  expect(Math.abs(p.x - Math.round(0.3 * (s.width - 1)))).toBeLessThan(3);
  expect(Math.abs(p.y - Math.round(0.3 * (s.height - 1)))).toBeLessThan(3);
  expect(r.afterMove).toBe(0);
  expect(r.presses).toBe(1);
});

test("allowed places: with the setting on, remote control from elsewhere is refused and listed", async () => {
  const r = await page.evaluate(async () => {
    const b = window.moonc.remote;
    await b.setPlaces({ on: true, list: [], blocked: [] });
    const c = await b.connect({ id: "far-away", name: "Far away" }, ["view"], { ip: "198.51.100.9", country: "FR", city: "Paris", exp: Date.now() + 60000, sig: "forged" });
    const p = await b.places();
    await b.setPlaces({ on: false, list: [], blocked: [] });
    return { c, blocked: p.blocked[0] };
  });
  expect(r.c.allowed).toBe(false);
  expect(r.c.reason).toMatch(/isn't allowed from this place/);
  expect(r.blocked).toMatchObject({ ip: "198.51.100.9", verified: false });
});

test("finds API keys already set up on this PC (shown masked, added only when picked)", async () => {
  const found = await page.evaluate(() => window.moonc.keys.scan());
  const k = found.find((x) => x.source === "MISTRAL_API_KEY");
  expect(k).toMatchObject({ provider: "mistral", masked: "test…3333" });
  await openSettings("Models", "Models & usage");
  await page.getByRole("button", { name: "Scan this PC for API keys" }).click();
  await expect(page.getByRole("list", { name: "Keys found on this PC" })).toContainText("MISTRAL_API_KEY");
  await expect(page.getByRole("list", { name: "Keys found on this PC" })).not.toContainText("0000111122223333");
});

test("Claude Code in a Code project works in the project's own folder, and its changes come back", async () => {
  // A stand-in for the claude CLI: writes a page into its working folder and reports success, like stream-json does.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-fake-claude-"));
  const js = path.join(bin, "fake.js");
  fs.writeFileSync(js, `const fs=require("fs");process.stdin.resume();process.stdin.on("end",()=>{fs.writeFileSync("index.html","<h1>Blackjack</h1>");fs.rmSync("old.js",{force:true});console.log(JSON.stringify({type:"assistant",message:{content:[{type:"text",text:"cwd="+process.cwd()}]}}));console.log(JSON.stringify({type:"result",subtype:"success"}));});`);
  if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@node "${js}" %*\r\n`);
  else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\nexec node "${js}" "$@"\n`, { mode: 0o755 });
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-e2e-cc-"));
  const sep = process.platform === "win32" ? ";" : ":";
  const a2 = await electron.launch({ args: ["."], env: { ...process.env, PATH: `${bin}${sep}${process.env.PATH}`, Path: `${bin}${sep}${process.env.PATH}`, MOONC_E2E_USER_DATA: ud }, cwd: new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
  try {
    const p2 = await a2.firstWindow();
    await p2.waitForURL(/127\.0\.0\.1:\d+\/app/);
    const id = "ccda67c9-bdc0-4844-a1b5-361373005667";
    const out = await p2.evaluate(async (id) => {
      const m = window.moonc;
      const dir = await m.code.prepare(id, "BlackJack", { "/index.html": "<h1>Hello</h1>", "/old.js": "x" });
      const lines = [];
      const done = new Promise((resolve) => {
        const off = m.claude.onEvent((rid, l) => {
          if (rid !== "r1") return;
          lines.push(l);
          if (l.includes('"exit"')) (off(), resolve());
        });
      });
      await m.claude.run("r1", "make blackjack", undefined, "sonnet", undefined, "auto", { id, name: "BlackJack", template: "static" });
      await done;
      return { dir, lines, back: await m.code.collect(id, "BlackJack") };
    }, id);
    expect(out.dir).toContain(path.join("MoonlightC Projects", "BlackJack-ccda67c9"));
    expect(out.lines.join("\n")).toContain("BlackJack-ccda67c9");
    expect(out.back.files).toEqual({ "/index.html": "<h1>Blackjack</h1>" });
    // Nothing outside the folder.
    const refused = await p2.evaluate((id) => window.moonc.code.prepare(id, "x", { "/../escape.txt": "x" }).then(() => "written", (e) => String(e)), id);
    expect(refused).toMatch(/Refused/);
  } finally {
    await a2.evaluate(({ app }) => app.quit());
  }
});

test("signed out of Claude Code: Sign in in the chat fixes it and sends the message again", async () => {
  test.setTimeout(90_000);
  // A stand-in for the claude CLI that is signed out until `claude auth login` runs. It opens no browser.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-fake-claude-"));
  const js = path.join(bin, "fake.js");
  fs.writeFileSync(js, `const fs=require("fs"),a=process.argv.slice(2).join(" "),f=__dirname+"/in";if(a==="--version")console.log("9.9.9 (Claude Code)");else if(a==="auth login --claudeai")fs.writeFileSync(f,"1");else{process.stdin.resume();process.stdin.on("end",()=>{const ok=fs.existsSync(f);if(ok)console.log(JSON.stringify({type:"assistant",message:{content:[{type:"text",text:"Hello from Claude"}]}}));console.log(JSON.stringify(ok?{type:"result",subtype:"success"}:{type:"result",subtype:"success",is_error:true,result:"Failed to authenticate: OAuth session expired and could not be refreshed"}));});}`);
  if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@node "${js}" %*\r\n`);
  else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\nexec node "${js}" "$@"\n`, { mode: 0o755 });
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-e2e-si-"));
  const sep = process.platform === "win32" ? ";" : ":";
  const a2 = await electron.launch({ args: ["."], env: { ...process.env, PATH: `${bin}${sep}${process.env.PATH}`, Path: `${bin}${sep}${process.env.PATH}`, MOONC_E2E_USER_DATA: ud, MOONC_E2E_CLAUDE: "1" }, cwd: new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
  try {
    const p2 = await a2.firstWindow();
    await p2.waitForURL(/127\.0\.0\.1:\d+\/app/);
    await p2.getByRole("combobox", { name: "Choose model" }).click();
    const company = p2.getByRole("option", { name: /Claude Code \(your plan\)/ });
    const sonnet = p2.getByRole("option", { name: /Sonnet \d/ });
    await expect(company.or(sonnet).first()).toBeVisible({ timeout: 20_000 });
    if (!(await sonnet.isVisible())) await company.click();
    await sonnet.click();
    await p2.getByLabel("Message", { exact: true }).fill("hi");
    await p2.getByRole("button", { name: "Send message" }).click();
    await expect(p2.getByText("Claude Code needs you to sign in again.")).toBeVisible({ timeout: 20_000 });
    await p2.getByRole("alert").getByRole("button", { name: "Sign in" }).click();
    await expect(p2.getByText("Hello from Claude")).toBeVisible({ timeout: 20_000 });
    await expect(p2.getByText("Claude Code needs you to sign in again.")).toHaveCount(0);
  } finally {
    await a2.evaluate(({ app }) => app.quit());
  }
});

test("Claude Code gets the shared browser tab's tools for one reply, and never with Bypass", async () => {
  test.setTimeout(90_000);
  // A stand-in for the claude CLI that uses the MCP server it was given, the way the real one does.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-fake-claude-"));
  const js = path.join(bin, "fake.js");
  fs.writeFileSync(
    js,
    `const fs=require("fs"),a=process.argv.slice(2);
if(a[0]==="--version")console.log("9.9.9 (Claude Code)");
else{process.stdin.resume();process.stdin.on("end",async()=>{
  const at=a.indexOf("--mcp-config");
  const mode=a[a.indexOf("--permission-mode")+1];
  if(at<0)return console.log(JSON.stringify({type:"result",subtype:"success",result:"no tools "+mode}));
  const {url,headers}=JSON.parse(fs.readFileSync(a[at+1],"utf8")).mcpServers.moonlightc;
  const r=await fetch(url,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"browser_read",arguments:{}}})}).then(r=>r.json());
  console.log(JSON.stringify({type:"result",subtype:"success",result:mode+" "+a[at+1]+" "+r.result.content[0].text}));
})}`,
  );
  if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@node "${js}" %*\r\n`);
  else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\nexec node "${js}" "$@"\n`, { mode: 0o755 });
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), "moonc e2e mcp ")); // a space, like many Windows user names
  const sep = process.platform === "win32" ? ";" : ":";
  const a2 = await electron.launch({ args: ["."], env: { ...process.env, PATH: `${bin}${sep}${process.env.PATH}`, Path: `${bin}${sep}${process.env.PATH}`, MOONC_E2E_USER_DATA: ud, MOONC_E2E_CLAUDE: "1" }, cwd: new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
  try {
    const p2 = await a2.firstWindow();
    await p2.waitForURL(/127\.0\.0\.1:\d+\/app/);
    const run = (id, browser) =>
      p2.evaluate(
        ([id, browser]) =>
          new Promise((done) => {
            const m = window.moonc;
            const offTool = m.claude.onTool((run, call, name) => run === id && m.claude.toolResult(call, { title: `Moon Shop via ${name}` }));
            const off = m.claude.onEvent((run, line) => {
              const e = JSON.parse(line);
              if (run !== id || e.type !== "result") return;
              off();
              offTool();
              done(e.result);
            });
            void m.claude.run(id, "read it", undefined, "sonnet", undefined, "bypass", undefined, browser);
          }),
        [id, browser],
      );
    expect(await run("b1", true)).toMatch(/^auto .*Moon Shop via browser_read/);
    expect(await run("b2", false)).toBe("no tools bypassPermissions");
    // The file with the secret goes when the reply ends.
    await expect.poll(() => fs.readdirSync(ud).filter((n) => n.startsWith("browser-"))).toEqual([]);
  } finally {
    await a2.evaluate(({ app }) => app.quit());
  }
});

test("moonlightc in a terminal answers with the app's own models", async () => {
  test.setTimeout(90_000);
  // A stand-in for the claude CLI that is signed in and repeats what it was asked.
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-fake-claude-"));
  const js = path.join(bin, "fake.js");
  fs.writeFileSync(js, `const a=process.argv.slice(2).join(" ");if(a==="--version")console.log("9.9.9 (Claude Code)");else{let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{console.log(JSON.stringify({type:"assistant",message:{content:[{type:"text",text:"You said: "+s.trim().split("\\n").pop()}]}}));console.log(JSON.stringify({type:"result",subtype:"success"}));});}`);
  if (process.platform === "win32") fs.writeFileSync(path.join(bin, "claude.cmd"), `@node "${js}" %*\r\n`);
  else fs.writeFileSync(path.join(bin, "claude"), `#!/bin/sh\nexec node "${js}" "$@"\n`, { mode: 0o755 });
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-e2e-cli-"));
  const sep = process.platform === "win32" ? ";" : ":";
  const a2 = await electron.launch({ args: ["."], env: { ...process.env, PATH: `${bin}${sep}${process.env.PATH}`, Path: `${bin}${sep}${process.env.PATH}`, MOONC_E2E_USER_DATA: ud, MOONC_E2E_CLAUDE: "1" }, cwd: new URL("..", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1") });
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [new URL("../src/cli.mjs", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"), ...args], { env: { ...process.env, MOONC_CLI_FILE: path.join(ud, "cli.json") }, encoding: "utf8", timeout: 60_000, input: "" });
    return { out: r.stdout + r.stderr, code: r.status };
  };
  try {
    const p2 = await a2.firstWindow();
    await p2.waitForURL(/127\.0\.0\.1:\d+\/app/);
    await expect.poll(() => cli("--models").out, { timeout: 30_000 }).toMatch(/Sonnet \d/);
    const r = cli("-m", "sonnet", "hello from the terminal");
    expect(r.out).toContain("You said: hello from the terminal");
    expect(r.code).toBe(0);
    expect(cli("-m", "nosuchmodel", "hi").out).toMatch(/No model matching "nosuchmodel"/);
    // Without the secret, nothing answers.
    const { port } = JSON.parse(fs.readFileSync(path.join(ud, "cli.json"), "utf8"));
    expect((await fetch(`http://127.0.0.1:${port}/models`, { method: "POST" })).status).toBe(403);
  } finally {
    await a2.evaluate(({ app }) => app.quit());
  }
});

test("a Code project's terminal runs in its own folder, and files changed there show up in the project", async () => {
  test.setTimeout(90_000);
  await page.reload();
  await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Chat" }).click();
  await openCode();
  await page.getByRole("button", { name: "New code project" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill("Term Test");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("tab", { name: "Terminal", exact: true }).click();
  await expect(page.getByTitle(/Term Test-/)).toBeVisible({ timeout: 15_000 });
  const term = page.getByTestId("terminal").last();
  await expect(term).toContainText(/Term Test-/, { timeout: 30_000 });
  await term.click();
  await page.keyboard.type("echo made-here > made.txt");
  await page.keyboard.press("Enter");
  await page.getByRole("tab", { name: "Code", exact: true }).click();
  const files = page.getByRole("list", { name: "Files" });
  await expect(files.getByRole("button", { name: "made.txt" })).toBeVisible({ timeout: 20_000 });
  // And the other way: a file added in Stjarna lands in the folder; nothing that was there goes missing.
  await page.getByRole("button", { name: "New file" }).click();
  await page.getByLabel("New file name").fill("from-app.txt");
  await page.getByLabel("New file name").press("Enter");
  const root = path.join(userData, "MoonlightC Projects");
  const dir = path.join(root, fs.readdirSync(root).find((d) => d.startsWith("Term Test-")));
  await expect.poll(() => fs.existsSync(path.join(dir, "from-app.txt")), { timeout: 15_000 }).toBe(true);
  expect(fs.existsSync(path.join(dir, "made.txt")) && fs.existsSync(path.join(dir, "App.js"))).toBe(true);
});

test("the preview can go full screen in the app (CI only: shows a window)", async () => {
  test.skip(!process.env.CI, "puts a window on the screen");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].show());
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement), { timeout: 10_000 }).toBe(true);
  await page.getByRole("button", { name: "Exit full screen" }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement), { timeout: 10_000 }).toBe(false);
});

test("New window: a second Stjarna beside the first, sharing chats, and closing it leaves the first", async () => {
  await openSection("chat");
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
  const open = async (go) => {
    const opened = app.waitForEvent("window");
    await go();
    const w = await opened;
    await expect(w.getByLabel("Message", { exact: true })).toBeVisible({ timeout: 30_000 });
    return w;
  };
  const second = await open(async () => {
    await page.getByRole("button", { name: "More ways to start" }).click();
    await page.getByRole("menuitem", { name: /New window/ }).click();
  });
  // Only the main window does the background work, so reminders and automations happen once.
  expect(await page.evaluate(() => window.moonc.extra)).toBe(false);
  expect(await second.evaluate(() => window.moonc.extra)).toBe(true);
  // A folder made in one shows up in the other.
  await second.keyboard.press("Control+Shift+N");
  await second.getByLabel("Folder name").fill("From window two");
  await second.keyboard.press("Enter");
  await expect(page.getByText("From window two").first()).toBeVisible();
  // A chat opens in its own window, on that chat.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("moonc:v1") ?? "{}");
    s.chats = [{ id: "two-windows", title: "Two windows", updatedAt: Date.now(), messages: [{ id: "m1", role: "user", parts: [{ type: "text", text: "hello from the first window" }] }] }, ...(s.chats ?? [])];
    localStorage.setItem("moonc:v1", JSON.stringify(s));
  });
  await page.reload();
  const third = await open(async () => {
    await page.getByRole("button", { name: "Options for Two windows" }).click();
    await page.getByRole("menuitem", { name: "Open in new window" }).click();
  });
  await expect(third.getByText("hello from the first window")).toBeVisible();
  // Ctrl+N works too.
  const fourth = await open(() => page.keyboard.press("Control+n"));
  for (const w of [second, third, fourth]) {
    expect(w.url()).toContain("/app");
    await w.evaluate(() => window.close());
    await expect.poll(() => w.isClosed()).toBe(true);
  }
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
});

test("Opening Stjarna again while a window is up opens another one", async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("/app"))?.show());
  const opened = app.waitForEvent("window");
  await app.evaluate(({ app }) => app.emit("second-instance", {}, ["MoonlightC.exe"]));
  const w = await opened;
  await expect(w.getByLabel("Message", { exact: true })).toBeVisible({ timeout: 30_000 });
  await w.evaluate(() => window.close());
  await expect.poll(() => w.isClosed()).toBe(true);
});

test("a project folder: git only runs in a folder you picked and trust", async () => {
  const status = (folder) => page.evaluate((f) => window.moonc.repo.status(f).catch((e) => e.message), folder);
  expect(await status(os.homedir())).toContain("Pick this folder again first.");
  const folder = (await page.evaluate(() => window.moonc.files.grant())).at(-1);
  expect(await status(folder)).toContain("Pick this folder again first."); // shared with the AI, but not trusted yet
  expect(await page.evaluate((f) => window.moonc.repo.trust(f), folder)).toBe(true);
  expect(await status(folder)).toBeNull(); // a plain folder, not a git project
  expect(spawnSync("git", ["init", "-b", "main", folder]).status).toBe(0);
  const s = await status(folder);
  expect(s.branch).toBe("main");
  expect(s.files).toContainEqual({ path: "hello.txt", state: "new", added: 0, removed: 0 });
  await page.evaluate((f) => window.moonc.files.revoke(f), folder);
  expect(await status(folder)).toContain("Pick this folder again first.");
});

test("Cloud notices the Chrome extension by itself, and its answers reach the page", async () => {
  await openSection("chat");
  await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Cloud" }).click();
  const chips = page.getByRole("region", { name: "What the agent can use" });
  const tell = (v) => app.evaluate(({ BrowserWindow }, x) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send("extension:version", x)), v);
  await expect(chips).toContainText("Browser: add extension");
  await tell("9.9");
  await expect(chips).toContainText("Browser tabs");
  // Nothing is really connected in this test, and the page hears that in plain words.
  const answer = await page.evaluate(
    () =>
      new Promise((done) => {
        addEventListener("message", (e) => e.data?.source === "moonc-ext" && done(e.data));
        postMessage({ source: "moonc-app", id: "t1", method: "tabs" }, location.origin);
      }),
  );
  expect(answer).toMatchObject({ id: "t1", error: "The Chrome extension isn't connected." });
  await tell("");
  await expect(chips).toContainText("Browser: add extension");
});

// Clear window: what's behind Stjarna really shows through it. Pictures of the real screen, so CI only.
test("Clear window lets the desktop show through", async () => {
  test.skip(process.platform !== "win32" || !process.env.CI, "needs a Windows screen nobody is using");
  const own = fs.mkdtempSync(path.join(os.tmpdir(), "moonc-clear-"));
  const clear = await launch({ MOONC_E2E_USER_DATA: own });
  // Pressing the switch swaps the window on the spot, no restart, and lands back on the same page.
  const flip = async (from) => {
    const opened = clear.waitForEvent("window");
    await from.getByRole("switch", { name: /Let your desktop show through/ }).click();
    const next = await opened;
    await expect(next.getByRole("heading", { name: "Clear window" })).toBeVisible();
    await expect.poll(() => from.isClosed()).toBe(true);
    return next;
  };
  try {
    const first = await clear.firstWindow();
    await first.waitForURL(/127\.0\.0\.1:\d+\/app/);
    await expect(first.getByLabel("Message", { exact: true })).toBeVisible();
    await first.goto(new URL("/app?open=settings&section=appearance", first.url()).href);
    await expect(first.locator("html[data-clear]")).toHaveCount(0);
    await clear.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("/app")).show());
    const p = await flip(first);
    await expect(p.locator("html[data-clear]")).toHaveCount(1);
    expect(await clear.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes("/app") && w.isVisible()))).toBe(true);
    // Silver paints its own backdrop, which once covered the desktop completely.
    await p.evaluate(() => document.documentElement.setAttribute("data-theme", "silver"));
    // One bright color behind the window, then another: the same spot on the screen has to change with it.
    const at = async (color, name) => {
      const spot = await clear.evaluate(
        async ({ BrowserWindow }, color) => {
          const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes("/app"));
          const back = (globalThis.__back ??= new BrowserWindow({ frame: false, focusable: false }));
          back.setBounds({ x: 0, y: 0, width: 1024, height: 740 });
          await back.loadURL(`data:text/html,<body style="margin:0;height:100vh;background:${encodeURIComponent(color)}">`);
          back.show();
          main.setBounds({ x: 40, y: 30, width: 940, height: 660 });
          main.show();
          main.setAlwaysOnTop(true);
          await new Promise((r) => setTimeout(r, 1500));
          return { x: 90, y: 600 };
        },
        color,
      );
      const file = path.join("test-results", `clear-${name}.png`);
      fs.mkdirSync("test-results", { recursive: true });
      const out = spawnSync("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; [Drawing.Graphics]::FromImage($i).CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${file}'); $c=$i.GetPixel(${spot.x},${spot.y}); "$($c.R),$($c.G),$($c.B)"`], { encoding: "utf8" });
      return out.stdout.trim().split(",").map(Number);
    };
    const red = await at("#ff0000", "red");
    const blue = await at("#0000ff", "blue");
    expect(red[0] - blue[0]).toBeGreaterThan(40);
    expect(blue[2] - red[2]).toBeGreaterThan(40);
    // GitHub's machines can't blur, so picking one says so and stays Off. Off itself always works.
    const blur = p.getByRole("slider", { name: "Blur" });
    await blur.fill("1"); // a Clear window starts on Strong, so Light is a real change
    await expect(p.getByText("This PC can't blur behind windows.")).toBeVisible();
    await expect(blur).toHaveValue("0");
    expect((await p.evaluate(() => window.moonc.settings.get())).clearBlur).toBe("off");
    const last = await flip(p);
    await expect(last.locator("html[data-clear]")).toHaveCount(0);
  } finally {
    await clear.evaluate(({ app }) => app.exit(0)).catch(() => {});
  }
});
