// Service worker of the published game (tools/version_web.py fills in the name).
// The page always comes from the network when there is one; the big files have a
// new name in every release, so a saved copy is never out of date.
const NAME = "index-ba940eba75";
const PREFIX = "hide-seek-city-";          // other apps share this origin: touch only our caches
const LEGACY = "Hide & Seek City-sw-cache-"; // Godot's worker, which could mix two releases
const CACHE = PREFIX + NAME;
const OFFLINE = "index.offline.html";
const LOGO = "index.png";                  // on the loading page, also when offline

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, LOGO].map((f) => new Request(f, { cache: "no-cache" })))));
});

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const keys = await caches.keys();
  const legacy = keys.filter((k) => k.startsWith(LEGACY));
  await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).concat(legacy).map((k) => caches.delete(k)));
  await self.clients.claim();
  // Pages the old worker opened may be broken: load them again, this one time.
  if (legacy.length) {
    for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
  }
})()));

async function page(req) {
  const cache = await caches.open(CACHE);
  try {
    const r = await fetch(req.url, { cache: "no-cache" });
    if (r.ok) await cache.put("index.html", r.clone());
    return r;
  } catch (err) {
    return (await cache.match("index.html")) || (await cache.match(OFFLINE)) || Response.error();
  }
}

async function versioned(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) cache.put(req, r.clone()).catch(() => {}); // storage full: play on without saving
  return r;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate") e.respondWith(page(e.request));
  else {
    const file = url.pathname.split("/").pop();
    if (file === LOGO || file.startsWith(NAME + ".")) e.respondWith(versioned(e.request));
  }
});
