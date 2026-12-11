// Wayward Path service worker: the app (and SOS) opens with no internet.
// Pages: network-first, fall back to cache. Static assets, map tiles, SOS helpers: cache-first.
const VERSION = "v2";
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const TILES = `tiles-${VERSION}`;
const API = `api-${VERSION}`;
const PRECACHE = ["/", "/map", "/check", "/about", "/essentials.json", "/ggwave.js", "/manifest.webmanifest", "/icons/192", "/icons/512"];
const MAX_TILES = 600;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(req, cacheName) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") {
    const cache = await caches.open(cacheName);
    cache.put(req, res.clone());
    if (cacheName === TILES) trim(TILES, MAX_TILES);
  }
  return res;
}

async function networkFirst(req, cacheName, fallbackUrl) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(cacheName)).put(req, res.clone());
    return res;
  } catch {
    return (await caches.match(req)) || (fallbackUrl && (await caches.match(fallbackUrl))) || new Response("Offline", { status: 503 });
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // SOS POSTs are queued by the page itself while offline
  const url = new URL(req.url);

  if (url.hostname === "tile.openstreetmap.org") return event.respondWith(cacheFirst(req, TILES));
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") return event.respondWith(networkFirst(req, SHELL, "/"));
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || ["/ggwave.js", "/essentials.json"].includes(url.pathname))
    return event.respondWith(cacheFirst(req, ASSETS));
  if (url.pathname === "/api/incidents" || url.pathname === "/api/feed") return event.respondWith(networkFirst(req, API));
});
