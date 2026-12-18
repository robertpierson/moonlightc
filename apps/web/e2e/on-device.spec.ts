import { expect, test } from "@playwright/test";

// "Chat now, free" runs a small model in the browser. CI browsers have no GPU, so a fake engine stands in for WebLLM;
// it speaks the same API (CreateMLCEngine, streaming chat.completions.create, interruptGenerate).
test("a first-time visitor chats right away with no key, and nothing goes to the server", async ({ page }) => {
  await page.addInitScript(() => {
    let release: () => void = () => {};
    const ready = new Promise<void>((r) => (release = r));
    (window as unknown as { __releaseModel: () => void }).__releaseModel = release;
    (window as unknown as { __mooncWebLLM: unknown }).__mooncWebLLM = {
      async CreateMLCEngine(_id: string, cfg: { initProgressCallback?: (p: { progress: number; text: string }) => void }) {
        cfg.initProgressCallback?.({ progress: 0.4, text: "" });
        await ready;
        cfg.initProgressCallback?.({ progress: 1, text: "" });
        return {
          interruptGenerate() {},
          chat: {
            completions: {
              async create(req: { messages: { role: string; content: string }[] }) {
                const last = req.messages.at(-1)?.content ?? "";
                const system = req.messages[0]?.role === "system";
                return (async function* () {
                  for (const w of ["Hello ", "from ", "this ", "device", system ? ": " : "? ", last]) yield { choices: [{ delta: { content: w } }] };
                })();
              },
            },
          },
        };
      },
    };
  });
  const toServer: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/chat")) toServer.push(r.url());
  });

  await page.goto("/app");
  await page.getByRole("button", { name: "Chat now, free" }).click();

  // The download shows its progress, then the chat is ready to use.
  await expect(page.getByRole("status").filter({ hasText: "Getting the on-device AI ready" })).toContainText("40%");
  await page.evaluate(() => (window as unknown as { __releaseModel: () => void }).__releaseModel());
  await expect(page.getByRole("status").filter({ hasText: "Getting the on-device AI ready" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/on this device/);

  await page.getByLabel("Message", { exact: true }).fill("hi there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Hello from this device: hi there")).toBeVisible();
  expect(toServer).toEqual([]);

  // Under the small model's answer, a stronger free model is one tap away.
  await expect(page.getByText("This answer came from a small AI on your device.")).toBeVisible();
  await page.getByRole("button", { name: "Connect a free model" }).click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
  await page.keyboard.press("Escape");

  // It stays set up after a reload.
  await page.reload();
  await expect(page.getByRole("button", { name: "Chat now, free" })).toHaveCount(0);
  await expect(page.getByLabel("Message", { exact: true })).toHaveAttribute("placeholder", "Message MoonlightC…");
});

test("a browser with no usable graphics chip isn't offered it", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "gpu", { configurable: true, get: () => ({ requestAdapter: async () => null }) });
  });
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Connect a model" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Chat now, free" })).toHaveCount(0);
});

// A fake engine that records which model was asked for. The 1B model "runs out of graphics memory".
const fakeEngine = () => {
  const asked: string[] = [];
  (window as unknown as { __asked: string[] }).__asked = asked;
  (window as unknown as { __mooncWebLLM: unknown }).__mooncWebLLM = {
    async CreateMLCEngine(id: string) {
      asked.push(id);
      if (id.startsWith("Llama")) throw new Error("GPUDevice was lost: out of memory");
      return {
        interruptGenerate() {},
        chat: {
          completions: {
            async create() {
              return (async function* () {
                yield { choices: [{ delta: { content: `Answer from ${id}` } }] };
              })();
            },
          },
        },
      };
    },
  };
};

test("a phone starts with the smallest on-device AI", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phones only");
  await page.addInitScript(fakeEngine);
  await page.goto("/app");
  await expect(page.getByText("It downloads once (about 0.4 GB).")).toBeVisible();
  await page.getByRole("button", { name: "Chat now, free" }).click();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/fastest/);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __asked: string[] }).__asked)).toEqual(["SmolLM2-360M-Instruct-q4f16_1-MLC"]);
});

test("when the 1B model runs out of graphics memory, chat switches to the smallest one and still answers", async ({ page, isMobile }) => {
  test.skip(isMobile, "phones already start with the smallest");
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "deviceMemory", { configurable: true, get: () => 8 });
  });
  await page.addInitScript(fakeEngine);
  await page.goto("/app");
  await expect(page.getByText("It downloads once (about 0.9 GB).")).toBeVisible();
  await page.getByRole("button", { name: "Chat now, free" }).click();
  await page.getByLabel("Message", { exact: true }).fill("hello");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Answer from SmolLM2-360M-Instruct-q4f16_1-MLC")).toBeVisible();
  await expect(page.getByText("This device ran low on graphics memory, so I switched to the fastest on-device AI.").first()).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/fastest/);
});

test("a question carried in from a shared answer goes out with the same tap that starts the free AI", async ({ page }) => {
  await page.addInitScript(fakeEngine);
  await page.goto("/app?q=What%20is%20a%20prime%20number%3F");
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("What is a prime number?");
  await page.getByRole("button", { name: "Ask now, free" }).click();
  await expect(page.getByText("Answer from SmolLM2-360M-Instruct-q4f16_1-MLC")).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("");
});

// The agent works through tools, which the small on-device AI can't use, so Agent points at a free cloud model.
test("Agent offers the free key instead of the on-device AI, and says why when the on-device AI is picked", async ({ page }) => {
  await page.addInitScript(fakeEngine);
  await page.goto("/app?open=cowork");
  await expect(page.getByRole("region", { name: "Get a free AI" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chat now, free" })).toHaveCount(0);
  await expect(page.getByLabel("Message", { exact: true })).toHaveAttribute("placeholder", "Type a goal, then connect a free model above");

  // Chat still starts on the device.
  await page.goto("/app");
  await page.getByRole("button", { name: "Chat now, free" }).click();
  await expect(page.getByRole("combobox", { name: "Choose model" })).toHaveText(/device|fastest/);

  await page.goto("/app?open=cowork");
  await expect(page.getByText("can't use the agent's tools")).toBeVisible();
  await page.getByRole("button", { name: "Connect a free model" }).click();
  await expect(page.getByRole("dialog", { name: "Models and keys" })).toBeVisible();
});
