/* Shape Walk service worker: keeps the app and its fonts on the phone so a planned walk opens without signal.
   Street data and place search always go to the network. Bump VERSION whenever you change a file. */
const VERSION = 'shapewalk-v5';
const FONTS = 'shapewalk-libs';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './core.js',
  './app.js',
  './worker.js',
  './cloud.js',
  './firebase-config.js',
  './manifest.webmanifest',
  './map-style.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // App files: answer from the cache at once, refresh it in the background.
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const key = req.mode === 'navigate' ? './index.html' : req;
      const hit = await cache.match(key, { ignoreSearch: true });
      const net = fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') cache.put(key, res.clone());
        return res;
      }).catch(() => null);
      e.waitUntil(net);
      return hit || (await net) || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    })());
    return;
  }

  // Google Fonts and the map library (MapLibre): same idea, kept in their own cache.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'unpkg.com' || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'))) {
    e.respondWith((async () => {
      const cache = await caches.open(FONTS);
      const hit = await cache.match(req);
      const net = fetch(req).then((res) => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res; }).catch(() => null);
      e.waitUntil(net);
      return hit || (await net) || Response.error();
    })());
  }
  // Everything else (OpenFreeMap tiles, OpenStreetMap streets, place names) goes straight to the network.
});
