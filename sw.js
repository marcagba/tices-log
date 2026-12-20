/* TICES Log service worker: makes the app work offline.
 * Strategy: stale-while-revalidate. Files are served from the cache
 * instantly, and refreshed from the network in the background, so a new
 * deploy shows up on the next launch without any manual cache bump.
 * Only the app's own files are cached; entries live in localStorage. */
var CACHE = "tices-log-v1";
var SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "fonts/atkinson-hyperlegible-next-latin-400-normal.woff2",
  "fonts/atkinson-hyperlegible-next-latin-700-normal.woff2",
  "fonts/literata-latin-wght-normal.woff2",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  var url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  // "/" and "/index.html" share one cache entry; any other file (e.g. the
  // sample .md opened directly) is cached under its own URL.
  var isAppPage = req.mode === "navigate" &&
    (/\/$/.test(url.pathname) || /\/index\.html$/.test(url.pathname));
  var key = isAppPage ? "./" : req;

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(key, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(req).then(function (res) {
          if (res && res.ok && res.type === "basic" && !res.redirected) cache.put(key, res.clone());
          return res;
        }).catch(function () { return cached; });
        if (cached) {
          event.waitUntil(network); // refresh in the background
          return cached;
        }
        return network;
      });
    })
  );
});
