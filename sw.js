// Service worker: guarda o app no aparelho para funcionar sem internet.
// Ao publicar uma nova versão, aumente o número em VERSION.
const VERSION = 'diariofit-v3';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/config.js', 'js/util.js', 'js/store.js', 'js/ui.js', 'js/foods.js', 'js/exercises.js', 'js/sync.js',
  'js/body.js', 'js/photos.js', 'js/image.js', 'js/chart.js',
  'js/views/today.js', 'js/views/workouts.js', 'js/views/food.js', 'js/views/measures.js', 'js/views/photos.js', 'js/views/settings.js',
  'data/taco.json', 'data/ibge.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Google Drive e login passam direto
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = req.mode === 'navigate' ? 'index.html' : req;
    const hit = await cache.match(key, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await cache.match('index.html')) || Response.error();
    }
  })());
});
