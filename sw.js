/* Service Worker - نظام المعمل. غيّر رقم VERSION عند كل تحديث للتطبيق ليحدّث الأجهزة. */
const VERSION = 'lab-pwa-v22';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './icon-maskable-512.png', './apple-touch-icon.png', './favicon.svg', './tailwind.js', './security-guard.js'];
const CDN_URLS = ['https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap'];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];
const INDEX_URL = new URL('./index.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    // مكتبات الواجهة: محاولة تخزين مسبق دون إفشال التثبيت إن كانت الشبكة ضعيفة
    await Promise.allSettled(CDN_URLS.map(async u => {
      const ac = new AbortController(); setTimeout(() => ac.abort(), 5000);
      const res = await fetch(new Request(u, { mode: 'no-cors' }), { signal: ac.signal });
      await cache.put(u, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(req);
  const network = fetch(req).then(res => {
    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (cached) { network.catch(() => {}); return cached; }
  return (await network) || Response.error();
}

async function networkFirstPage(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))
    ]);
    if (res && res.ok) cache.put(INDEX_URL, res.clone());
    return res;
  } catch (e) {
    return (await cache.match(INDEX_URL)) || (await cache.match('./')) || Response.error();
  }
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    event.respondWith(req.mode === 'navigate' ? networkFirstPage(req) : staleWhileRevalidate(req));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
});
