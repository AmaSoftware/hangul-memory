// Hangul Memory service worker.
// Serves the saved copy straight away (works offline) and refreshes the
// saved copy in the background whenever the phone is online, so an edited
// course.csv, rules.json or index.html shows up on the next launch.
// The datasets are not in FILES: index.html saves them in this cache, under the same name. An update takes them
// over from the cache of the version before.
// Other apps on the same web address keep their copies in the same store, under their own names. This file
// only uses CACHE, and only removes older caches of this app. index.html has the same CACHE and FILES.
var CACHE = 'hangul-memory-v1';
var FILES = ['./', 'index.html', 'datasets.json', 'rules.json', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

// The files come from the server, never from the browser's own copies: GitHub Pages lets the browser keep a file
// for 10 minutes, and an old one would then stay in the new cache.
self.addEventListener('install', function (e) {
  var requests = FILES.map(function (name) { return new Request(name, { cache: 'reload' }); });
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(requests); }).then(function () { return self.skipWaiting(); }));
});

// Copies what an older cache holds and this one does not: the datasets. A copy that is here is newer and stays.
function takeOver(name) {
  return Promise.all([caches.open(name), caches.open(CACHE)]).then(function (c) {
    return c[0].keys().then(function (saved) {
      return Promise.all(saved.map(function (req) {
        return c[1].match(req, { ignoreSearch: true }).then(function (here) {
          return here || c[0].match(req).then(function (copy) { return copy && c[1].put(req, copy); });
        });
      }));
    });
  });
}

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    // One after the other, the latest first. An older cache goes also when it could not be copied, for example
    // without room on the phone: the app then loads the dataset with the next connection.
    return keys.filter(function (k) { return k.startsWith('hangul-memory-') && k !== CACHE; }).reverse().reduce(function (before, k) {
      return before.then(function () { return takeOver(k); }).catch(function () {}).then(function () { return caches.delete(k); });
    }, Promise.resolve());
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Opened once: opening it again after an update has removed it would bring it back.
  var own = caches.open(CACHE);
  var fresh = fetch(req).then(function (res) {
    if (!res || !res.ok) return res;
    var copy = res.clone();
    // When the copy cannot be saved, for example without room on the phone, the app still gets the file.
    return own.then(function (c) { return c.put(req, copy); }).catch(function () {}).then(function () { return res; });
  });
  e.waitUntil(fresh.catch(function () {}));
  e.respondWith(own.then(function (c) {
    return c.match(req, { ignoreSearch: true });
  }).catch(function () {}).then(function (cached) {
    return cached || fresh;
  }));
});
