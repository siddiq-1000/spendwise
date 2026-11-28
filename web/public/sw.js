const CACHE_VERSION = "__SPENDWISE_BUILD_ID__";
const PRECACHE_ASSETS = ["__SPENDWISE_PRECACHE_ASSETS__"];
const SHELL_CACHE = `spendwise-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `spendwise-assets-${CACHE_VERSION}`;
const ASSET_PATTERN = /\/assets\/.+-[A-Za-z0-9_-]{6,}\.(?:js|css|woff2?|ttf|otf)$/;
const API_PREFIXES = ["/api/", "/manus-oauth/", "/__manus/", "/__system__/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(SHELL_CACHE).then((cache) => cache.add("/")),
      caches.open(ASSET_CACHE).then((cache) => cache.addAll(PRECACHE_ASSETS)),
    ]),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("spendwise-") && ![SHELL_CACHE, ASSET_CACHE].includes(key))
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => {
      const shell = await caches.open(SHELL_CACHE).then((cache) => cache.match("/"));
      return shell || new Response("Spendwise is unavailable offline until its app shell has been opened once.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }));
    return;
  }

  if (!ASSET_PATTERN.test(url.pathname)) return;
  event.respondWith(caches.open(ASSET_CACHE).then(async (cache) => {
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.type === "basic") await cache.put(request, response.clone());
    return response;
  }));
});
