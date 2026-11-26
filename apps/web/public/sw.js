/* SalvageLens service worker — Web Push + notification click → /map?device= */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'SalvageLens match',
    body: 'A nearby device matches a wishlist.',
    device_id: null,
  };

  try {
    if (event.data) {
      const data = event.data.json();
      payload = {
        title: data.org_name
          ? `Match for ${data.org_name}`
          : 'SalvageLens match',
        body: data.part_label
          ? `${data.part_label} is available nearby.`
          : payload.body,
        device_id: data.device_id ?? null,
      };
    }
  } catch {
    // Keep defaults when payload is not JSON.
  }

  const url = payload.device_id
    ? `/map?device=${encodeURIComponent(payload.device_id)}`
    : '/map';

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      data: { url },
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || '/map';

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
