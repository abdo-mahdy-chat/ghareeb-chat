/* غريب — Service Worker للإشعارات */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = { title: 'غريب', body: 'إشعار جديد', url: '/admin' };
  try { Object.assign(d, event.data.json()); } catch (_) {
    try { d.body = event.data.text(); } catch (_) {}
  }
  event.waitUntil(self.registration.showNotification(d.title || 'غريب', {
    body: d.body || '',
    icon: d.icon || '/icons/icon-192.png',
    badge: d.badge || '/icons/icon-192.png',
    tag: 'ghareeb-visitor',
    renotify: true,
    requireInteraction: false,
    vibrate: [200, 100, 200],
    data: { url: d.url || '/admin' }
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/admin';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.includes(url) && 'focus' in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});

/* لازم fetch handler بسيط عشان كروم يعتبر الموقع قابل للتثبيت */
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request).catch(() => caches.match(event.request)));
});
