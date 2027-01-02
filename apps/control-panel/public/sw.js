const CACHE_NAME = "cgnforce-command-deck-v0.6.3";
const APP_SHELL = ["./","./index.html","./control-panel.css","./cgn-neon.css","./control-panel.js","./cgnforce-mark.svg","./cgnforce-wordmark.svg","./cgnforce-icon-256.png","./manifest.webmanifest"].map((asset) => new URL(asset, self.registration.scope).href);
const INDEX_URL = new URL("./index.html", self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("cgnforce-command-deck-") && key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) { const copy = response.clone(); void caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, copy)); }
      return response;
    }).catch(async () => (await caches.match(INDEX_URL)) || Response.error()));
    return;
  }
  const allowed = APP_SHELL.some((asset) => new URL(asset, self.registration.scope).pathname === url.pathname);
  if (!allowed) return;
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok) { const copy = response.clone(); void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)); }
    return response;
  })));
});
