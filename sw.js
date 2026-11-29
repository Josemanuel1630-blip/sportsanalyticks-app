/* SportsAnalyticks: service worker for the installable app.
   - Page and data (live-data/): network first, so the latest numbers win; the last copy is kept for offline use.
   - Built files (assets/) and photos (media/): cache first, since their names change when they change. */
const CACHE = "sa-app-v1";
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];
const MAX_ENTRIES = 400;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => undefined)))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

async function networkFirst(req, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      cache.put(req, res.clone()).then(() => trim(cache)).catch(() => undefined);
    }
    return res;
  } catch (err) {
    const hit = (await cache.match(req)) || (fallbackUrl ? await cache.match(fallbackUrl) : undefined);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone()).then(() => trim(cache)).catch(() => undefined);
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, "./index.html"));
  } else if (url.pathname.includes("/live-data/")) {
    event.respondWith(networkFirst(req));
  } else if (url.pathname.includes("/assets/") || url.pathname.includes("/media/") || url.pathname.includes("/icons/")) {
    event.respondWith(cacheFirst(req));
  }
});
