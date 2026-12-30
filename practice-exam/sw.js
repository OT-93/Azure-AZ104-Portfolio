/* Service worker: works fully offline after the first visit. The page is fetched from the network first when online. */
var CACHE = 'az104-exam-d9da017bc7';
var FILES = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './data/questions.js',
  './data/lessons.js',
  './icons/icon-192-v2.png',
  './icons/icon-512-v2.png',
  './icons/icon-512-maskable-v2.png',
  './icons/apple-touch-icon-v2.png',
  './lessons/img/LP1-L1_cloud-shell.jpg',
  './lessons/img/LP1-L2a_arm-templates.jpg',
  './lessons/img/LP1-L2b_deployment-modes-dependson-export.jpg',
  './lessons/img/LP1-L3_bicep.jpg',
  './lessons/img/LP1-riepilogo.jpg',
  './lessons/img/LP2-L1_entra-id.jpg',
  './lessons/img/LP2-L2_users-groups-licenses.jpg',
  './lessons/img/LP2-L3_architecture-governance.jpg',
  './lessons/img/LP2-L4_azure-policy.jpg'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  var sameOrigin = url.origin === location.origin;
  var isPage = e.request.mode === 'navigate' || (sameOrigin && /\/(index\.html)?$/.test(url.pathname));
  if (isPage) {
    // the page: network first when online (so updates show at once), cached copy when offline
    e.respondWith(fetch(e.request, { cache: 'no-store' }).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put('./index.html', copy); }); }
      return res;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  // everything else: cache first (the cache name changes whenever any file changes)
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(e.request).then(function (res) {
      if (res && res.ok && sameOrigin) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return res;
    }).catch(function () { return caches.match('./index.html'); });
  }));
});
