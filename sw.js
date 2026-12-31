// Kharcha offline cache. Bump VERSION when files are renamed or removed.
const VERSION = 'kharcha-v14';
const ASSETS = [
  './',
  './css/styles.css',
  './js/app.js',
  './js/core.js',
  './js/heatmap.js',
  './js/insights.js',
  './js/gestures.js',
  './js/recap.js',
  './js/voice.js',
  './js/review.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const fromNet = (req, key, cache) => fetch(req).then((res) => {
  if (res && res.ok && !res.redirected) cache.put(key, res.clone());
  return res;
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// App files: network first (3s cap) so a new deploy shows at once, cache when offline.
// Icons: cache first, refreshed in the background.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const nav = req.mode === 'navigate';
  const isShell = nav || /\.(js|css|webmanifest)$/.test(url.pathname);
  const key = nav ? './' : req;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const cached = await cache.match(key, { ignoreSearch: true });
    const net = fromNet(req, key, cache).catch(() => null);
    e.waitUntil(net);
    if (isShell) {
      const res = await Promise.race([net, wait(3000).then(() => null)]);
      if (res && (res.ok || !cached)) return res;
      if (cached) return cached;
      return (await net) || Response.error();
    }
    return cached || (await net) || Response.error();
  }));
});
