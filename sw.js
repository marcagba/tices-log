/* TICES Log service worker: makes the app work offline.
 *
 * Each release is cached as a whole, under its own name. A new release is
 * downloaded completely (bypassing the browser's HTTP cache) before it can
 * take over, so a page never mixes files from two releases. It then waits:
 * it takes over on the next launch, or sooner if the person chooses
 * "Reload" in the page. Entries live in localStorage, never in this cache.
 *
 * VERSION must match index.html and the changelog; run
 * `node tools/check-version.mjs` before releasing. */
var VERSION = "0.4.1";
var CACHE = "tices-log-" + VERSION;
var Q = "?v=" + VERSION;
var PAGE = "./";
var FILES = [
  "styles.css" + Q,
  "app.js" + Q,
  "manifest.webmanifest",
  "fonts/atkinson-hyperlegible-next-latin-400-normal.woff2",
  "fonts/atkinson-hyperlegible-next-latin-700-normal.woff2",
  "fonts/literata-latin-wght-normal.woff2",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png"
];

function fresh(url) {
  return fetch(new Request(url, { cache: "reload" })).then(function (res) {
    if (!res.ok) throw new Error(url + ": HTTP " + res.status);
    return res;
  });
}

self.addEventListener("install", function (event) {
  var existed = false;
  event.waitUntil(
    caches.has(CACHE).then(function (has) {
      existed = has;
      return caches.open(CACHE);
    }).then(function (cache) {
      // Right after a deploy, a CDN can still hand out the previous page.
      // Only accept the page that belongs to this release; otherwise the
      // install fails, the current release keeps working, and the browser
      // tries again on a later visit.
      var page = fresh(PAGE).then(function (res) {
        return res.clone().text().then(function (html) {
          if (html.indexOf("styles.css" + Q) === -1) {
            throw new Error("index.html is not release " + VERSION + " yet");
          }
          return cache.put(PAGE, res);
        });
      });
      var files = Promise.all(FILES.map(function (url) {
        return fresh(url).then(function (res) { return cache.put(url, res); });
      }));
      return Promise.all([page, files]);
    }).catch(function (err) {
      // Don't leave half a release in storage. A cache that was already
      // there may belong to the running version, so it stays.
      var cleanup = existed ? Promise.resolve() : caches.delete(CACHE);
      return cleanup.then(function () { throw err; });
    })
  );
});

// The page asks the waiting release to take over when the person chooses
// "Reload"; it never happens behind their back.
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf("tices-log-") === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  var url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;

  // "/" and "/index.html" are the same page. Anything not in this release's
  // cache (the sample .md, a file from an older page) goes to the network.
  var isAppPage = req.mode === "navigate" &&
    (/\/$/.test(url.pathname) || /\/index\.html$/.test(url.pathname));

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(isAppPage ? PAGE : req).then(function (hit) {
        return hit || fetch(req);
      });
    })
  );
});
