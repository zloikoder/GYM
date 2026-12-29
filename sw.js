'use strict';

const CACHE_NAME = 'gym-app-v1.8.1';

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
];

const OPTIONAL_ASSETS = [
  './assets/alt_1.jpg',
  './assets/alt_2.jpg',
  './assets/gryaz_1.jpg',
  './assets/gryaz_2.jpg',
  './assets/icon.jpg',
];

const FONT_HOSTS = new Set([
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);

async function precacheOptionalAssets(cache) {
  await Promise.allSettled(
    OPTIONAL_ASSETS.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'no-cache' });
        if (response && response.ok) {
          await cache.put(url, response);
        }
      } catch (_) {
        // Отсутствующий файл в assets/ не должен ломать установку SW
      }
    })
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(CORE_ASSETS);
      await precacheOptionalAssets(cache);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function networkFirstLocal(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
      cache.put(request, networkResponse.clone()).catch(() => {});
    }
    return networkResponse;
  } catch (_) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;

    if (request.mode === 'navigate') {
      const fallbackIndex = (await cache.match('./index.html')) || (await cache.match('./'));
      if (fallbackIndex) return fallbackIndex;
    }

    return new Response('', { status: 503, statusText: 'Offline' });
  }
}

async function handleGoogleFonts(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok) {
      cache.put(request, networkResponse.clone()).catch(() => {});
    }
    return networkResponse;
  } catch (_) {
    const cached = await cache.match(request);
    if (cached) return cached;
    const isCss = request.url.includes('fonts.googleapis.com');
    return new Response('', {
      status: 200,
      headers: {
        'Content-Type': isCss ? 'text/css; charset=utf-8' : 'application/octet-stream',
      },
    });
  }
}

async function handleTelegramSdk(request) {
  try {
    return await fetch(request);
  } catch (_) {
    return new Response('', {
      status: 200,
      headers: { 'Content-Type': 'application/javascript; charset=utf-8' },
    });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (_) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirstLocal(request));
    return;
  }

  if (url.hostname === 'telegram.org' && url.pathname.endsWith('/telegram-web-app.js')) {
    event.respondWith(handleTelegramSdk(request));
    return;
  }

  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(handleGoogleFonts(request));
  }
});
