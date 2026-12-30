/* Service worker for the DELIXA admin PWA (/super-admin only).
   Handles push notifications and focuses/opens the payments page. */

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'DELIXA', message: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'DELIXA Admin';
  const options = {
    body: data.message || '',
    icon: '/super-admin-192.png',
    badge: '/super-admin-192.png',
    tag: data.tag || 'delixa-admin',
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    data: { url: data.url || '/super-admin/payments' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/super-admin/payments';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes('/super-admin')) {
          client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
