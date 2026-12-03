/* Shape Walk service worker: keeps the app and its fonts on the phone so a planned walk opens without signal.
   App files come from the network whenever there's signal, so updates show at once. Bump VERSION when you change a file. */
const VERSION = 'shapewalk-v7';
const FONTS = 'shapewalk-libs';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './core.js',
  './app.js',
  './worker.js',
  './api.js',
  './manifest.webmanifest',
  './map-style.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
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

  // Your account (server.py) always goes to the network, never the cache.
  if (url.origin === self.location.origin && url.pathname.includes('/api/')) return;

  // App files: always try the network first, so a new version shows up straight away.
  // The cache is only the fallback for when there's no signal.
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const key = req.mode === 'navigate' ? './index.html' : req;
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res && res.ok && res.type === 'basic') cache.put(key, res.clone());
        return res;
      } catch {
        const hit = await cache.match(key, { ignoreSearch: true });
        return hit || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }

  // Google Fonts and the map library (MapLibre): same idea, kept in their own cache.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'unpkg.com') {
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

// Tapping a "you're near a treasure route" notification opens the app on that treasure.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) { await c.focus(); c.postMessage({ open: target.split('#')[1] || 'home' }); return; }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
