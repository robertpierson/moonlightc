import { beforeEach, describe, expect, it } from "vitest";

// localStorage for the person's choice (the test environment has none).
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, String(v)), removeItem: (k: string) => store.delete(k) },
  addEventListener: () => {},
  removeEventListener: () => {},
});
const lv = await import("./agent-level");

// The seven steps every level is judged on, as each surface describes them.
const steps = {
  click: { changes: true, risk: lv.screenRisk({ action: "click" }) },
  type: { changes: true, risk: lv.screenRisk({ action: "type", text: "hello" }) },
  openApp: { changes: true, risk: lv.screenRisk({ action: "key", keys: "win" }) },
  delete: { changes: true, risk: lv.screenRisk({ action: "key", keys: "Delete" }) },
  send: { changes: true, risk: lv.tabRisk("browser_click", { text: "Send message" }) },
  buy: { changes: true, risk: lv.tabRisk("browser_click", { text: "Buy now" }) },
  install: { changes: true, risk: lv.commandRisk("winget install Spotify.Spotify") },
};
const table = (level: Parameters<typeof lv.decide>[0]) => Object.fromEntries(Object.entries(steps).map(([k, s]) => [k, lv.decide(level, s.changes, s.risk)]));

describe("permission levels", () => {
  beforeEach(() => {
    store.clear();
    lv.autoCount.reset();
  });

  it("each level, step by step", () => {
    expect(table("ask")).toEqual({ click: "ask", type: "ask", openApp: "ask", delete: "ask", send: "ask", buy: "ask", install: "ask" });
    expect(table("risky")).toEqual({ click: "run", type: "run", openApp: "ask", delete: "ask", send: "ask", buy: "ask", install: "ask" });
    expect(table("plan")).toEqual({ click: "deny", type: "deny", openApp: "deny", delete: "deny", send: "deny", buy: "deny", install: "deny" });
    expect(table("auto")).toEqual({ click: "run", type: "run", openApp: "run", delete: "block", send: "run", buy: "block", install: "block" });
    expect(table("safe")).toEqual({ click: "run", type: "run", openApp: "deny", delete: "deny", send: "deny", buy: "deny", install: "deny" });
    expect(table("bypass")).toEqual({ click: "run", type: "run", openApp: "run", delete: "run", send: "run", buy: "run", install: "run" });
  });

  it("looking never asks", () => {
    for (const level of lv.LEVELS) expect(lv.decide(level.id, lv.screenChanges("screenshot"), undefined)).toBe("run");
    expect(lv.screenChanges("scroll")).toBe(false);
    expect(lv.tabChanges("browser_read")).toBe(false);
    expect(lv.tabChanges("browser_open")).toBe(true);
  });

  it("starts at Ask before risky steps, and Bypass can't be picked until it's turned on", () => {
    expect(lv.agentLevel()).toBe("risky");
    lv.setAgentLevel("bypass");
    expect(lv.agentLevel()).toBe("risky");
    // Even written straight into storage (by anything but the person), Bypass doesn't count until it's allowed.
    store.set("moonc:agent-level", "bypass");
    expect(lv.agentLevel()).toBe("risky");
    lv.setBypassAllowed(true);
    lv.setAgentLevel("bypass");
    expect(lv.agentLevel()).toBe("bypass");
    lv.setBypassAllowed(false);
    expect(lv.agentLevel()).toBe("risky");
    lv.setAgentLevel("nonsense" as never);
    expect(lv.agentLevel()).toBe("risky");
  });

  it("Auto pauses and asks after 3 blocks in a row, or 20 in all", () => {
    lv.setAgentLevel("auto");
    for (let i = 0; i < 2; i++) lv.autoCount.note(true);
    expect(lv.effectiveLevel()).toBe("auto");
    lv.autoCount.note(false);
    lv.autoCount.note(true);
    lv.autoCount.note(true);
    expect(lv.effectiveLevel()).toBe("auto");
    lv.autoCount.note(true);
    expect(lv.effectiveLevel()).toBe("risky");
    lv.setAgentLevel("auto");
    expect(lv.effectiveLevel()).toBe("auto");
    for (let i = 0; i < 19; i++) (lv.autoCount.note(true), lv.autoCount.note(false));
    expect(lv.effectiveLevel()).toBe("auto");
    lv.autoCount.note(true);
    expect(lv.effectiveLevel()).toBe("risky");
  });

  it("tells the model why a step didn't run", () => {
    expect(lv.refusal("deny", "plan").message).toMatch(/Plan first/);
    expect(lv.refusal("block", "auto", "money").message).toMatch(/Auto blocked this step because it would buy or pay/);
    expect(lv.refusal("deny", "safe", "send").message).toMatch(/Safe steps only/);
    expect(lv.levelNote("plan")).toMatch(/numbered plan/);
  });

  it("reads risky commands", () => {
    expect(lv.commandRisk("rm -rf build")).toBe("delete");
    expect(lv.commandRisk("pip install requests")).toBe("install");
    expect(lv.commandRisk("git push")).toBe("send");
    expect(lv.commandRisk("npm test")).toBe("app");
  });

  it("the model's label can raise a step's risk, never lower it", () => {
    expect(lv.screenRisk({ action: "key", keys: "Delete", risk: "send" })).toBe("delete");
    expect(lv.screenRisk({ action: "click", destructive: true, risk: "app" })).toBe("delete");
    expect(lv.screenRisk({ action: "key", keys: "win", risk: "money" })).toBe("money");
    expect(lv.screenRisk({ action: "click", risk: "money" })).toBe("money");
    expect(lv.screenRisk({ action: "click", risk: "constructor" })).toBeUndefined();
  });
});
