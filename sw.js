const CACHE_VERSION = 'joelh-games-v5';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/games/',
  '/games/index.html',
  '/games/battleship/',
  '/games/battleship/index.html',
  '/games/coinpusher/',
  '/games/coinpusher/index.html',
  '/games/mastermind/',
  '/games/mastermind/index.html',
  '/games/yatzy/',
  '/games/yatzy/index.html',
  '/games/idea-duel/',
  '/games/idea-duel/index.html',
  '/games/idea-duel/game.js',
  '/css/app.css',
  '/js/pwa.js',
  '/manifest.webmanifest',
  '/images/favicon.ico',
  '/icons/icon.svg',
  '/icons/apple-touch-icon.png',
  '/icons/pwa-192x192.png',
  '/icons/pwa-512x512.png',
  '/icons/pwa-maskable-512x512.png',
];

function normalizePath(pathname) {
  if (pathname === '/games') return '/games/';
  if (pathname === '/games/battleship') return '/games/battleship/';
  if (pathname === '/games/coinpusher') return '/games/coinpusher/';
  if (pathname === '/games/mastermind') return '/games/mastermind/';
  if (pathname === '/games/yatzy') return '/games/yatzy/';
  if (pathname === '/games/idea-duel') return '/games/idea-duel/';
  return pathname;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const canonicalPath = normalizePath(url.pathname);
  const cacheLookupUrl = canonicalPath !== url.pathname
    ? new URL(canonicalPath, self.location.origin).toString()
    : request.url;

  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(cacheLookupUrl, { ignoreSearch: true })
        || (canonicalPath.endsWith('/')
          ? await cache.match(canonicalPath + 'index.html')
          : null);

      const networkPromise = fetch(cacheLookupUrl)
        .then((response) => {
          if (response && response.ok && !response.redirected && response.type === 'basic') {
            cache.put(cacheLookupUrl, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkPromise);
        return cached;
      }

      const networkResponse = await networkPromise;
      if (networkResponse) {
        return networkResponse;
      }

      if (request.mode === 'navigate') {
        const fallback = await cache.match('/games/index.html') || await cache.match('/index.html');
        if (fallback) return fallback;
      }

      return new Response('Offline', { status: 503, statusText: 'Offline' });
    })
  );
});
