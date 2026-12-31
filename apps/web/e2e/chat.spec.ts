import { expect, test, type Page } from "@playwright/test";
import { settingsPage, nav, openMenu } from "./helpers";

// These use the local mock provider (e2e/mock-openai.mjs), so they only run against a local server.
test.skip(!!process.env.BASE_URL, "needs the local mock provider");

// Any uncaught error in the page fails the test, even if the UI happens to look fine.
let pageErrors: string[] = [];
test.beforeEach(({ page }) => {
  pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));
});
test.afterEach(() => expect(pageErrors).toEqual([]));

async function connectMock(page: Page) {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: /Custom/ }).click();
  await page.getByLabel("Base URL").fill("http://127.0.0.1:4010/v1");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByText("2 models unlocked")).toBeVisible();
  await page.keyboard.press("Escape");
}

async function send(page: Page, text: string) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send message" }).click();
}

test("connect a provider, chat, persist, edit, regenerate, branch", async ({ page }) => {
  await connectMock(page);
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/mock-fast/);

  await send(page, "hello there");
  await expect(page.getByText("Echo from mock-fast: hello there")).toBeVisible();
  await expect(page.locator('[data-role="assistant"]').getByText(/tokens/)).toBeVisible();

  // Switch model mid-chat.
  await page.getByRole("combobox", { name: "Choose model" }).click();
  await page.getByRole("option", { name: /mock-other/ }).click();
  await send(page, "second");
  await expect(page.getByText("Echo from mock-other: second")).toBeVisible();

  // Survives a reload.
  await page.reload();
  await openMenu(page);
  await page.getByRole("button", { name: "hello there", exact: true }).click();
  await expect(page.getByText("Echo from mock-other: second")).toBeVisible();
  await page.keyboard.press("Escape");

  // Edit and resend the last user message.
  const lastUser = page.locator('[data-role="user"]').last();
  await lastUser.hover();
  await lastUser.getByRole("button", { name: "Edit and resend" }).click();
  await page.getByLabel("Edit message").fill("edited");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Echo from mock-other: edited")).toBeVisible();
  await expect(page.getByText("Echo from mock-other: second")).toHaveCount(0);

  // Regenerate.
  const lastAi = page.locator('[data-role="assistant"]').last();
  await lastAi.hover();
  await lastAi.getByRole("button", { name: "Regenerate" }).click();
  await expect(page.getByText("Echo from mock-other: edited")).toBeVisible();

  // Branch from the first answer.
  const firstAi = page.locator('[data-role="assistant"]').first();
  await firstAi.hover();
  await firstAi.getByRole("button", { name: "Branch into a new chat from here" }).click();
  await expect(page.getByText("Echo from mock-fast: hello there")).toBeVisible();
  await expect(page.getByText("edited")).toHaveCount(0);
});

test("stop keeps the partial answer", async ({ page }) => {
  await connectMock(page);
  await send(page, "be slow");
  await expect(page.getByText(/word3/)).toBeVisible();
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  const text = await page.locator('[data-role="assistant"]').last().innerText();
  expect(text).toContain("word3");
  expect(text).not.toContain("word99");
});

test("reloading in the middle of an answer keeps the question and the answer so far", async ({ page }) => {
  await connectMock(page);
  await send(page, "be slow please");
  await expect(page.getByText(/word3/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Message" })).toBeVisible();
  await openMenu(page);
  await page.getByRole("button", { name: "be slow please", exact: true }).click();
  await expect(page.locator('[data-role="user"]').last()).toContainText("be slow please");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("word3");
});

test("a rejected key shows a clear fix", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("button", { name: "Connect a model" }).click();
  await page.getByLabel("Provider", { exact: true }).click();
  await page.getByRole("option", { name: "OpenAI", exact: true }).click();
  await page.getByLabel("API key", { exact: true }).fill("sk-not-a-real-key");
  await page.getByRole("button", { name: "Check key and connect" }).click();
  await expect(page.getByRole("alert")).toContainText("OpenAI rejected this key");
});

test("private URLs are refused when not testing", async ({ request }) => {
  // The allow flag is set for this local server, so assert the public-https rule via plain http to a public host instead.
  const res = await request.post("/api/models", { data: { providerId: "custom", apiKey: "", baseURL: "http://example.com/v1" } });
  expect(res.status()).toBe(400);
  expect((await res.json()).error).toContain("public https://");
});

test("private mode never saves, custom modes send their instructions", async ({ page }) => {
  await connectMock(page);
  await openMenu(page);
  await page.getByRole("button", { name: "More ways to start" }).locator("visible=true").click();
  await page.getByRole("menuitem", { name: "New private chat" }).click();
  await expect(page.getByRole("heading", { name: "Private chat" })).toBeVisible();
  await send(page, "secret thing");
  await expect(page.getByText("Echo from mock-fast: secret thing")).toBeVisible();
  // Once it has messages, nothing takes "private" off (the chat would start being saved).
  await expect(page.getByRole("button", { name: /^Mode: Private/ })).toHaveCount(0);
  await expect(page.getByRole("note", { name: "Mode: Private" })).toBeVisible();
  await page.getByRole("button", { name: "Add files and more" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Deep Research" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.reload();
  await openMenu(page);
  await expect(page.getByText("Your sessions will appear here.").locator("visible=true")).toBeVisible();
  await page.keyboard.press("Escape");

  // Custom mode: the instructions reach the provider (the mock echoes "[sys]" when it sees a system message).
  await page.getByRole("button", { name: "Add files and more" }).click();
  await page.getByRole("menuitem", { name: "Your modes" }).click();
  await page.getByRole("menuitem", { name: "Make a mode…" }).click();
  await page.getByRole("button", { name: "New mode" }).click();
  await page.getByLabel("Name").fill("Pirate");
  await page.getByLabel("Instructions (system prompt)").fill("Talk like a pirate.");
  await page.getByRole("button", { name: "Save mode" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add files and more" }).click();
  await page.getByRole("menuitem", { name: "Your modes" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Pirate" }).click();
  await send(page, "ahoy");
  await expect(page.getByText("[sys: Talk like a pirate.] Echo from mock-fast: ahoy")).toBeVisible();
});

test("attach a text file and an image", async ({ page }) => {
  await connectMock(page);
  await page.locator('input[type="file"]').setInputFiles([
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("the secret word is mango") },
    {
      name: "dot.png",
      mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"),
    },
  ]);
  await expect(page.getByRole("list", { name: "Attachments" }).getByText("notes.txt")).toBeVisible();
  await send(page, "what is the word?");
  const user = page.locator('[data-role="user"]').last();
  await expect(user.getByText("notes.txt")).toBeVisible();
  await expect(user.getByRole("img", { name: "dot.png" })).toBeVisible();
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("mango");
});

test("artifacts open in a sandbox that can't read the app's keys", async ({ page }) => {
  await connectMock(page);
  const html = "<title>Probe</title><p id=out>…</p><script>let r;try{r=localStorage.getItem('moonc:v1')?'LEAK':'none'}catch(e){r='blocked'}document.getElementById('out').textContent=r</script>";
  await send(page, "```html\n" + html + "\n```");
  await page.getByRole("button", { name: "Open Probe" }).click();
  const frame = page.frameLocator('iframe[title="Probe"]');
  await expect(frame.locator("#out")).toHaveText("blocked");
  await page.getByRole("tab", { name: "Code" }).click();
  await expect(page.getByLabel("Artifact code")).toHaveValue(/<title>Probe<\/title>/);
  await page.getByRole("button", { name: "Close artifact" }).click();
  await expect(page.getByRole("region", { name: "Artifact" })).toHaveCount(0);
});

test("react artifacts render and are interactive", async ({ page }) => {
  await connectMock(page);
  await send(page, "```jsx\nimport { useState } from 'react';\nexport default function App() {\n  const [n, setN] = useState(0);\n  return <button onClick={() => setN(n + 1)}>count {n}</button>;\n}\n```");
  await page.getByRole("button", { name: "Open React artifact 1" }).click();
  const frame = page.frameLocator('iframe[title="React artifact 1"]');
  await frame.getByRole("button", { name: "count 0" }).click({ timeout: 20000 });
  await expect(frame.getByRole("button", { name: "count 1" })).toBeVisible();
});

test("auto model sends each message to the model set for that kind of task", async ({ page }) => {
  await connectMock(page);
  await nav(page, "Settings");
  await settingsPage(page, "Models", "Auto model");
  await page.getByRole("combobox", { name: "Model for Everyday" }).click();
  await page.getByRole("option", { name: /mock-fast/ }).click();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Model for Coding" }).click();
  await page.getByRole("option", { name: /mock-other/ }).click();
  await expect(page.getByText("Auto is ready")).toBeVisible();
  await nav(page, "Chat");
  await page.getByRole("combobox", { name: "Choose model" }).click();
  await page.getByRole("option", { name: /^Auto/ }).click();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/Auto/);
  await send(page, "why does my python script crash");
  await expect(page.getByText("Echo from mock-other: why does my python script crash")).toBeVisible();
  await expect(page.getByText("Auto: Coding, mock-other")).toBeVisible();
  await send(page, "write a short poem about the sea and the moon for my grandmother please");
  await expect(page.getByText("Echo from mock-fast: write a short poem")).toBeVisible();
  await expect(page.getByText("Auto: Everyday, mock-fast")).toBeVisible();
});

test("command palette switches model and opens dialogs", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut");
  await connectMock(page);
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command, chat or model…").fill("mock-other");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/mock-other/);
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Type a command, chat or model…").fill("models and keys");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});

test("web tools: the model reads a link", async ({ page }) => {
  await connectMock(page);
  await send(page, "read https://example.com");
  await expect(page.getByText("Read Example Domain")).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Tool says:");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Example Domain");
});

test.describe("voice typing", () => {
  test.use({ permissions: ["microphone"] });

  test("records, uploads to Whisper and fills the message box", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "moonc:v1",
        JSON.stringify({ connections: [{ id: "c1", providerId: "openai", apiKey: "sk-test", label: "OpenAI", models: [{ id: "m", name: "M" }], addedAt: 0 }], chats: [], favorites: [], modes: [] }),
      );
    });
    let uploaded = 0;
    await page.route("**/api/transcribe", async (route) => {
      uploaded = route.request().postDataBuffer()?.length ?? 0;
      await route.fulfill({ json: { text: "hello from my voice" } });
    });
    await page.goto("/app");
    await page.getByRole("button", { name: "Voice typing" }).click();
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Stop recording" }).click();
    await expect(page.getByLabel("Message", { exact: true })).toHaveValue("hello from my voice");
    expect(uploaded).toBeGreaterThan(1000);
  });

  test("a bad Whisper key gets a clear error", async ({ request }) => {
    const res = await request.post("/api/transcribe", { multipart: { audio: { name: "a.webm", mimeType: "audio/webm", buffer: Buffer.alloc(2000) }, connection: JSON.stringify({ providerId: "openai", apiKey: "sk-bad" }) } });
    expect(res.status()).toBe(400);
    expect((await res.json()).error).toMatch(/key/);
  });
});

test("code interpreter runs Python in the browser and the model sees the output", async ({ page }) => {
  await connectMock(page);
  await send(page, "python: print(6*7)");
  await expect(page.getByText("Ran Python", { exact: true })).toBeVisible({ timeout: 60000 });
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("Tool says:", { timeout: 20000 });
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("42");
});

test("deep research asks for a search key first", async ({ page }) => {
  await connectMock(page);
  await page.getByRole("button", { name: "Add files and more" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Deep Research" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveAttribute("placeholder", "Add a web search key to use Deep Research");
  await page.getByRole("button", { name: "Add a web search key" }).click();
  await expect(page.getByRole("region", { name: "Web search" })).toBeVisible();
});

test("other websites can't call the API from a visitor's browser", async ({ request }) => {
  const res = await request.post("/api/models", { headers: { origin: "https://evil.example" }, data: { providerId: "openrouter", apiKey: "" } });
  expect(res.status()).toBe(403);
});

test("unattended runs (automations) return the model's answer", async ({ request }) => {
  const res = await request.post("/api/run", {
    data: { connection: { providerId: "custom", apiKey: "", baseURL: "http://127.0.0.1:4010/v1" }, modelId: "mock-fast", prompt: "daily brief" },
  });
  expect(res.status()).toBe(200);
  expect((await res.json()).text).toBe("Echo from mock-fast: daily brief");
});

test("sign in with OpenRouter instead of pasting a key", async ({ page }) => {
  // Stand in for OpenRouter's sign-in page: it sends the person back with a one-time code.
  await page.route("https://openrouter.ai/auth?**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    expect(q.get("code_challenge_method")).toBe("S256");
    return r.fulfill({ status: 302, headers: { location: `${q.get("callback_url")}?code=good-code&state=${q.get("state")}` } });
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Sign in with OpenRouter" }).click();
  await expect(page.getByText("Signed in to OpenRouter: 2 models unlocked.")).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/mock-fast/);
});

test("every model is told it's in Stjarna", async ({ page }) => {
  await connectMock(page);
  await send(page, "which app is this");
  await expect(page.locator('[data-role="assistant"]').last()).toContainText("You are answering inside Stjarna");
});

test("select text in an answer to quote it into the message box", async ({ page }) => {
  await connectMock(page);
  await send(page, "hello there friend");
  const answer = page.getByText("Echo from mock-fast: hello there friend");
  await expect(answer).toBeVisible();
  await answer.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
  });
  await page.getByRole("button", { name: "Ask about this" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/^> Echo from mock-fast: hello there friend\n\n$/);
});
