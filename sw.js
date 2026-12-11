// The app's background worker. It does NOT keep copies of the pages (a phone never shows an old version).
// Notifications: the message from Apple / Google carries no content; the worker asks our server what it is (with this phone's
// secret, kept in the app's own storage) and shows it on the lock screen. A tap opens the right screen.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
self.addEventListener('push', function (e) {
  e.waitUntil((async function () {
    var title = 'مخيم ١٣', opts = { body: 'لديك نداء جديد', icon: 'brand/app/icon-192.png', badge: 'brand/app/icon-192.png', dir: 'rtl', lang: 'ar',
      vibrate: [300, 150, 300, 150, 300], requireInteraction: true, renotify: true, tag: 'mk-call', data: { url: 'login.html' } };
    try {
      var c = await caches.open('mk-push'), r = await c.match('mk-push-cfg'), cfg = r ? await r.json() : null;
      if (cfg && cfg.api) {
        var sub = await self.registration.pushManager.getSubscription();
        var res = await fetch(cfg.api, { method: 'POST', body: JSON.stringify({ action: 'pushPeek', endpoint: sub ? sub.endpoint : cfg.endpoint, sk: cfg.sk }) });
        var d = await res.json();
        if (d && d.success) { title = d.title || title; opts.body = d.body || opts.body; opts.data.url = d.url || opts.data.url; if (d.tag) opts.tag = d.tag; }
      }
    } catch (err) { /* no network: the plain notice is still shown */ }
    await self.registration.showNotification(title, opts);
  })());
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || 'login.html';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf(url) !== -1 && 'focus' in list[i]) return list[i].focus(); }
    return self.clients.openWindow(url);
  }));
});
