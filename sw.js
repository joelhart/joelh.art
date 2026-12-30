const CACHE_VERSION = 'joelh-games-v12';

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
  '/games/noel-beat/',
  '/games/noel-beat/index.html',
  '/games/noel-beat/songs.js',
  '/games/noel-beat/audio.js',
  '/games/noel-beat/game.js',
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
  if (pathname === '/high-country') return '/high-country/';
  if (pathname === '/terraforge') return '/terraforge/';
  if (pathname === '/deepworks') return '/deepworks/';
  if (pathname === '/games/battleship') return '/games/battleship/';
  if (pathname === '/games/coinpusher') return '/games/coinpusher/';
  if (pathname === '/games/mastermind') return '/games/mastermind/';
  if (pathname === '/games/yatzy') return '/games/yatzy/';
  if (pathname === '/games/idea-duel') return '/games/idea-duel/';
  if (pathname === '/games/noel-beat') return '/games/noel-beat/';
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

// Network-first with offline cache fallback so updates always show fresh styles immediately
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const canonicalPath = normalizePath(url.pathname);
  const cacheKey = new URL(canonicalPath, self.location.origin).toString();

  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      try {
        const networkResponse = await fetch(request, { cache: 'no-cache' });
        if (networkResponse && networkResponse.ok && !networkResponse.redirected && networkResponse.type === 'basic') {
          cache.put(cacheKey, networkResponse.clone());
        }
        return networkResponse;
      } catch (_err) {
        const cached = await cache.match(cacheKey, { ignoreSearch: true })
          || (canonicalPath.endsWith('/')
            ? await cache.match(canonicalPath + 'index.html', { ignoreSearch: true })
            : null);
        if (cached) return cached;

        if (request.mode === 'navigate') {
          const fallback = await cache.match('/games/index.html', { ignoreSearch: true })
            || await cache.match('/index.html', { ignoreSearch: true });
          if (fallback) return fallback;
        }

        return new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })
  );
});
