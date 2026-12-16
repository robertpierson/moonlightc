// Offline shell: pages are network-first with a cached fallback; build assets are cache-first. API calls are never cached.
const SHELL = ["/app", "/"];
// v2: drops anything v1 may have saved from an error page.
const CACHE = "moonc-v2";
// Each release adds new build files; keep only the newest ones so the cache doesn't grow forever.
const MAX_ENTRIES = 300;
const ok = (res) => res.ok && res.type === "basic";
const save = (req, res) =>
  caches.open(CACHE).then(async (c) => {
    await c.put(req, res);
    // The app's own pages are the offline fallback, so they're never trimmed.
    const keys = (await c.keys()).filter((k) => !SHELL.includes(new URL(k.url).pathname));
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES)).map((k) => c.delete(k)));
  });

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (ok(res)) save(req, res.clone());
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    const network = fetch(req).then((res) => {
      // Only a good page is worth showing offline later; a 404 or 500 would replace the last good copy.
      if (ok(res)) save(req, res.clone());
      return res;
    });
    const saved = () => caches.match(req).then((hit) => hit || caches.match("/app"));
    // On a connection that's there but barely works (hotel or train wifi), don't leave a blank window: after a few
    // seconds open the saved copy, and the fresh page still gets saved for next time when it arrives.
    const slow = new Promise((resolve) => setTimeout(resolve, 4000)).then(saved);
    e.respondWith(
      Promise.race([network, slow.then((hit) => hit || network)]).catch(() => saved().then((hit) => hit || network)),
    );
    e.waitUntil(network.catch(() => {}));
  }
});
