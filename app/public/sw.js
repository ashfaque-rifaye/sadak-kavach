// Sadak Kavach service worker (hand-written, no build step).
// Cache-first: the app shell (index.html, hashed JS/CSS in assets/, icons, manifest) and data/*.json, data/*.csv.
// Network-first (falling back to cache): every other same-origin GET. Cross-origin requests (fonts, map tiles,
// the on-device AI model) and the /relay WebSocket are not touched.
const VERSION = 'sk-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const isShell = (url, req) => req.mode === 'navigate' || /\/assets\//.test(url.pathname) || /\/icons\//.test(url.pathname)
  || /\/(index\.html|manifest\.webmanifest|favicon\.svg)$/.test(url.pathname);
const isData = (url) => /\/data\/[^/]+\.(json|csv)$/.test(url.pathname);

async function cacheFirst(req, key = req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(key, res.clone());
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req);
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/relay')) return;
  if (req.mode === 'navigate') {
    // One cached page for every hash route; refresh it in the background so a new build shows on the next visit.
    e.respondWith(cacheFirst(req, './index.html').then((res) => {
      e.waitUntil(fetch(req).then((r) => r.ok && caches.open(VERSION).then((c) => c.put('./index.html', r))).catch(() => {}));
      return res;
    }));
    return;
  }
  if (isShell(url, req) || isData(url)) { e.respondWith(cacheFirst(req)); return; }
  e.respondWith(networkFirst(req));
});
