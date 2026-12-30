/* Part of the service worker: shows reminders, also while the app is closed. */
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Show something anyway: browsers withdraw the permission after silent messages.
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'StockPot', {
      body: message.body || 'Schau nach, was bald abläuft.',
      icon: 'icon-192.png',
      lang: 'de',
      tag: 'erinnerung',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find(({ url }) => url.startsWith(self.registration.scope));
      return open ? open.focus() : self.clients.openWindow(self.registration.scope);
    }),
  );
});
