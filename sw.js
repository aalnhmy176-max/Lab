/* Service Worker - نظام المعمل */
const VERSION = 'lab-pwa-v35';
const CORE_REQUIRED = ['./', './index.html', './security-guard.js'];
const CORE_OPTIONAL = [
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon.svg'
];
const CDN_URLS = ['https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap'];
const CDN_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];
const INDEX_URL = new URL('./index.html', self.registration.scope).href;

function isAppPage(u) {
  const p = new URL(u).pathname;
  return p === '/' || p.endsWith('/index.html');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await Promise.allSettled(CORE_REQUIRED.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
      await Promise.allSettled(CORE_OPTIONAL.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
      await Promise.allSettled(
        CDN_URLS.map(async (u) => {
          const ac = new AbortController();
          setTimeout(() => ac.abort(), 5000);
          const res = await fetch(new Request(u, { mode: 'no-cors' }), { signal: ac.signal });
          await cache.put(u, res);
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(req);
  const network = fetch(req)
    .then((res) => {
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (cached) {
    network.catch(() => {});
    return cached;
  }
  return (await network) || Response.error();
}

async function networkFirstPage(req) {
  const cache = await caches.open(VERSION);
  const app = isAppPage(req.url);
  try {
    const res = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))
    ]);
    if (res && res.ok) cache.put(app ? INDEX_URL : req, res.clone());
    return res;
  } catch (e) {
    if (app) return (await cache.match(INDEX_URL)) || (await cache.match('./')) || Response.error();
    return (await cache.match(req)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return;
    event.respondWith(req.mode === 'navigate' ? networkFirstPage(req) : staleWhileRevalidate(req));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
});
