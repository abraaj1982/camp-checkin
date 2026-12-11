// The app's background worker. Part 1 (the app on the home screen): it does NOT keep copies of the pages, so a phone never shows
// an old version (every page still comes from the site, as before). Part 2 (notifications) will add the «push» handler here.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });
