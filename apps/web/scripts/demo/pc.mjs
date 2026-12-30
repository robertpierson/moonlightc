/** What the PC app adds to the page, as a stand-in: a sample folder, a sample export and a PC with a 12 GB graphics card. Runs in the page. */
export function pcSide() {
  const quiet = (known = {}) => new Proxy(known, { get: (t, k) => (k in t ? t[k] : String(k).startsWith("on") ? () => () => {} : async () => undefined) });
  const folder = "C:\\Code\\candle-shop";
  const files = [
    { path: "src/checkout.ts", state: "changed", added: 6, removed: 2 },
    { path: "src/checkout.test.ts", state: "new", added: 9, removed: 0 },
    { path: "src/cart.tsx", state: "changed", added: 3, removed: 1 },
  ];
  let hear = () => {};
  const chats = [{ uuid: "55555555-5555-4555-8555-555555555555", name: "Bread for beginners", updated_at: "2026-10-01T10:00:00Z", chat_messages: [{ sender: "human", text: "How long to proof?" }] }];
  window.moonc = {
    platform: "win32",
    version: "0.8.0",
    hardware: async () => ({ ramGB: 32, cores: 8, gpus: [] }),
    // A PC with a 12 GB graphics card and 32 GB of memory. Sizes are the real downloads (Dec 30, 2026).
    engine: quiet({
      status: async () => ({ installed: true, backend: "cuda", running: false, port: 39391 }),
      models: async () => [{ id: "stj/qwen3.5-9b", name: "qwen3.5:9b", size: 6.6e9, source: "moonlightc" }],
      size: async (name) => ({ name, size: { "qwen3.5:9b": 6.6e9, "muse-glimmer-1.5:30b": 17.4e9, "huihui_ai/qwen3.5-abliterated:9b": 6.6e9, "huihui_ai/qwen3-abliterated:14b": 9e9, "huihui_ai/gemma-4-abliterated:12b": 7.6e9, "huihui_ai/Qwen3.6-abliterated:35b": 23.9e9, "huihui_ai/Qwen4-abliterated:35b-a3b-UD-Q3_K_XL": 31.8e9 }[name] ?? 21.9e9 }),
      fit: async (bytes) => ({ where: bytes < 9.6e9 ? "gpu" : "split", fits: true, vramGB: 12, ramGB: 32 }),
    }),
    ...Object.fromEntries(["projects", "mini", "clipboard"].map((k) => [k, quiet()])),
    computer: quiet({ status: async () => ({ active: false }) }),
    remote: quiet({ state: async () => [], grants: async () => [], audit: async () => [] }),
    device: { info: async () => ({ id: "d1", name: "Home PC" }) },
    exports: { find: async () => (location.hash === "#import" ? [{ id: "e1", name: "conversations.json" }] : []), read: async () => new TextEncoder().encode(JSON.stringify(chats)) },
    settings: quiet({ clearWindow: false, get: async () => ({ openAtLogin: false, keepRunning: false }) }),
    secrets: { get: async () => null, set: async () => {} },
    keys: { scan: async () => [] },
    notify: async () => {},
    onDeepLink: () => () => {},
    ollama: { status: async () => ({ installed: false, running: false, models: [] }) },
    terminals: quiet({ tools: async () => [] }),
    files: { grants: async () => [folder], grant: async () => [folder], audit: async () => [] },
    claude: {
      status: async () => ({ installed: true, version: "2.1.0" }),
      onEvent: (cb) => ((hear = cb), () => {}),
      onTool: () => () => {},
      stop: async () => true,
      signIn: async () => true,
      run: async (id) => {
        setTimeout(() => {
          hear(id, JSON.stringify({ type: "assistant", session_id: "s1", message: { content: [{ type: "text", text: "Shipping is free over $50 now, and the cart says how much is left to go. I added a test for both. **18 tests pass.**" }] } }));
          hear(id, JSON.stringify({ type: "result", subtype: "success", session_id: "s1" }));
        }, 600);
        return true;
      },
    },
    repo: {
      trust: async () => true,
      status: async () => ({ root: folder, branch: "free-shipping", files }),
      diff: async (_f, p) => p.includes("test") ? `diff --git a/${p} b/${p}\n--- /dev/null\n+++ b/${p}\n@@ -0,0 +1,9 @@\n+import { expect, test } from "vitest";\n+import { shipping } from "./checkout";\n+\n+test("shipping is free from $50", () => {\n+  expect(shipping(cartOf(50))).toBe(0);\n+});\n+test("shipping costs $4.99 below that", () => {\n+  expect(shipping(cartOf(49.99))).toBe(4.99);\n+});\n` : `diff --git a/${p} b/${p}\n--- a/${p}\n+++ b/${p}\n@@ -8,6 +8,10 @@\n export function shipping(cart: Cart) {\n-  return 4.99;\n+  const total = subtotal(cart);\n+  // Free over $50, after discounts.\n+  if (total >= 50) return 0;\n+  return 4.99;\n }\n`,
      commit: async () => "abc1234",
      putAside: async () => {},
      bringBack: async () => {},
    },
  };
}
