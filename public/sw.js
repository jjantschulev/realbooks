const SHELL = "shell-v2";
const PAGES = "pages-v2";
const DATA = "data-v1";
const SOUNDS = "sounds-v2";
const PATIENCE = 2000;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => ![SHELL, PAGES, DATA, SOUNDS].includes(key)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.startsWith("/auth/")) return;
  if (url.pathname.startsWith("/pages/")) return event.respondWith(caches.open(PAGES).then((kept) => kept.match(request)).then((page) => page ?? fetch(request)));
  if (url.pathname.startsWith("/sounds/") || url.pathname.startsWith("/band/")) return event.respondWith(cacheFirst(SOUNDS, request));
  if (url.pathname.startsWith("/assets/")) return event.respondWith(cacheFirst(SHELL, request));
  if (url.pathname.startsWith("/api/charts")) return event.respondWith(networkFirst(DATA, request, url.pathname));
  if (request.mode === "navigate") return event.respondWith(networkFirst(SHELL, request, "/"));
});

async function cacheFirst(name, request) {
  const cache = await caches.open(name);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function networkFirst(name, request, key) {
  const cache = await caches.open(name);
  const cached = await cache.match(key);
  try {
    const response = await fetch(request, cached && { signal: AbortSignal.timeout(PATIENCE) });
    if (response.ok) await cache.put(key, response.clone());
    return response;
  } catch {
    return cached ?? Response.error();
  }
}
