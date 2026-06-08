const CACHE_NAME = 'gomoku3d-v1';
const ASSETS = ['./', './gomoku3d.html', './gomoku3d.js', './game.js', './ai.js', './board.js', './audio.js', './manifest.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('fetch', (e) => {
  e.respondWith(
    caches.match(e.request).then((r) => r || fetch(e.request).catch(() => caches.match('./')))
  );
});
