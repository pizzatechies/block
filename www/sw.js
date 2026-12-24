// Makes the web version work offline. Pages load from the saved copy, and each visit
// refreshes that copy in the background, so an update shows up on the next visit.
const CACHE = 'blockaroni';
const FILES = ['./', 'style.css', 'engine.js', 'ads-config.js', 'ads.js', 'game.js', 'manifest.json',
  'fonts/titan-one.woff2', 'fonts/figtree.woff2', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png',
  'icons/hero.svg', 'icons/hero-christmas.svg', 'icons/pizza-technologies.png'];
const HOME = new URL('./', self.registration.scope).href;

// addAll saves everything or nothing, so a dropped connection cannot leave a half-updated game.
const refresh = async () => (await caches.open(CACHE)).addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })));

self.addEventListener('install', e => e.waitUntil(refresh().then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.delete('block-party').then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'refresh') e.waitUntil(refresh().catch(() => {})); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(HOME)) return;
  const path = url.origin + url.pathname, home = path === HOME || path === HOME + 'index.html';
  e.respondWith(caches.open(CACHE).then(c => c.match(home ? HOME : path)).then(hit => hit || fetch(e.request)));
});
