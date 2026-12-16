import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

// Runs public/sw.js with stand-ins for the browser's service worker pieces, and checks how it answers page loads.
function load(network: () => Promise<Response>, saved: Response | undefined) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const cache = { put: vi.fn(async () => {}), keys: vi.fn(async () => []), delete: vi.fn(), addAll: vi.fn() };
  const env = {
    self: { addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn) },
    location: { origin: "https://moonlightc.test" },
    caches: { match: vi.fn(async () => saved?.clone()), open: vi.fn(async () => cache) },
    fetch: vi.fn(network),
  };
  const src = readFileSync(join(__dirname, "../../public/sw.js"), "utf8");
  new Function(...Object.keys(env), src)(...Object.values(env));
  return (url: string) => {
    let answer: Promise<Response> | undefined;
    handlers.fetch({
      request: { url, method: "GET", mode: "navigate" },
      respondWith: (p: Promise<Response>) => (answer = p),
      waitUntil: () => {},
    });
    return answer!;
  };
}

describe("service worker page loads", () => {
  afterEach(() => vi.useRealTimers());

  it("uses the fresh page when the network answers", async () => {
    const open = load(async () => new Response("fresh"), new Response("saved"));
    expect(await (await open("https://moonlightc.test/app")).text()).toBe("fresh");
  });

  it("opens the saved copy when the network is there but barely works", async () => {
    vi.useFakeTimers();
    const open = load(() => new Promise(() => {}), new Response("saved"));
    const answer = open("https://moonlightc.test/app");
    await vi.advanceTimersByTimeAsync(4000);
    expect(await (await answer).text()).toBe("saved");
  });

  it("opens the saved copy at once when offline", async () => {
    const open = load(async () => Promise.reject(new TypeError("Failed to fetch")), new Response("saved"));
    expect(await (await open("https://moonlightc.test/app")).text()).toBe("saved");
  });

  it("keeps waiting for a slow network when nothing is saved yet", async () => {
    vi.useFakeTimers();
    let arrive: (r: Response) => void = () => {};
    const open = load(() => new Promise((r) => (arrive = r)), undefined);
    const answer = open("https://moonlightc.test/app");
    await vi.advanceTimersByTimeAsync(5000);
    arrive(new Response("late"));
    expect(await (await answer).text()).toBe("late");
  });
});
