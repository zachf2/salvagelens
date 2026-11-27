/* SalvageLens service worker — Web Push + notification click */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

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
        } else if (
          kind === 'claim_on_yours' ||
          kind === 'claim_expiring' ||
          kind === 'claim_approved' ||
          kind === 'claim_rejected'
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
