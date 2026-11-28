/* SalvageLens service worker — installability cache + Web Push */

const CACHE_VERSION = 'salvagelens-shell-v1';
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/apple-touch-icon.png',
];

function sameOrigin(url) {
  return url.origin === self.location.origin;
}

/** Never cache auth, APIs, or cross-origin (Supabase Realtime / Nest). */
function shouldBypass(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return true;
  }
  if (!sameOrigin(url)) {
    return true;
  }
  if (
    url.pathname.startsWith('/auth/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/dev/') ||
    url.pathname === '/sw.js'
  ) {
    return true;
  }
  // Opaque Range / streaming media — leave alone.
  if (request.headers.get('range')) {
    return true;
  }
  return false;
}

function isNavigation(request) {
  return request.mode === 'navigate'
    || (request.method === 'GET'
      && request.headers.get('accept')?.includes('text/html'));
}

function isStaticAsset(url) {
  if (url.pathname.startsWith('/_next/static/')) {
    return true;
  }
  return /\.(?:js|css|png|jpg|jpeg|gif|webp|svg|woff2?|ico|webmanifest)$/i.test(
    url.pathname,
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await cache.addAll(PRECACHE_URLS);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('salvagelens-') && key !== CACHE_VERSION)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (shouldBypass(request, url)) {
    return;
  }

  if (isNavigation(request)) {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(cacheFirstAsset(request));
    return;
  }

  // Same-origin GETs that are not HTML/static: network only (no cache).
});

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    return response;
  } catch {
    const cached = await caches.match('/offline.html');
    if (cached) {
      return cached;
    }
    return new Response('You are offline.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function cacheFirstAsset(request) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_VERSION);
      void cache.put(request, response.clone());
    }
    return response;
  } catch {
    const fallback = await caches.match(request);
    if (fallback) {
      return fallback;
    }
    return Response.error();
  }
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'SalvageLens',
    body: 'You have a new alert.',
    url: '/catalog',
    device_id: null,
  };

  try {
    if (event.data) {
      const data = event.data.json();
      const kind = data.kind || 'match';
      if (data.url) {
        payload.url = data.url;
      } else if (data.device_id) {
        if (kind === 'depot_reminder') {
          payload.url = `/inventory?device=${encodeURIComponent(data.device_id)}`;
        } else if (kind === 'scan_finished') {
          payload.url = `/devices/${encodeURIComponent(data.device_id)}`;
        } else if (kind === 'handoff_complete') {
          payload.url = '/impact';
        } else if (
          kind === 'claim_on_yours' ||
          kind === 'claim_expiring' ||
          kind === 'claim_approved' ||
          kind === 'claim_rejected' ||
          kind === 'claim_chat'
        ) {
          payload.url = `/claims?device=${encodeURIComponent(data.device_id)}`;
        } else {
          payload.url = `/catalog?device=${encodeURIComponent(data.device_id)}`;
        }
      }
      payload.title = data.title
        || (data.org_name ? `Match for ${data.org_name}` : 'SalvageLens');
      payload.body = data.body
        || (data.part_label
          ? `${data.part_label} is available nearby.`
          : payload.body);
      payload.device_id = data.device_id ?? null;
    }
  } catch {
    // Keep defaults when payload is not JSON.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      data: { url: payload.url },
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || '/catalog';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.includes(self.location.origin)) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
