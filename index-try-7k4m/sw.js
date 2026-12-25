/* JEAME Index — service worker (dev team addition).
   Network first: when online the phone always gets the newest files, exactly as without this worker.
   Offline, it answers from the last copy it kept, so the app still opens and scores.
   It only touches this app's own files (same origin, GET). Maps and nearby places (and, if ever switched on,
   weather and AI suggestions) go straight to the network and are never kept. "Delete everything" in the app
   removes this cache and unregisters this worker. Saved spaces stay in localStorage, pictures in IndexedDB. */
'use strict';
const CACHE = 'jeame-index-v0.4.0-beta';
const CORE = ['./', 'index.html', 'app.css', 'engine.js', 'skyline.js', 'legal.js', 'sensors.js', 'capture.js', 'person.js', 'guide.js', 'room3d.js', 'app.js', 'manifest.webmanifest',
  'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  // cache:'reload' skips the browser's HTTP cache, so the kept copy is the current one
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('jeame-index-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;   // other sites: not ours to keep
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    } catch (err) {
      const c = await caches.open(CACHE);
      const hit = await c.match(req) || await c.match(req, { ignoreSearch: true })
        || (req.mode === 'navigate' ? (await c.match('./') || await c.match('index.html')) : undefined);
      if (hit) return hit;
      throw err;
    }
  })());
});
