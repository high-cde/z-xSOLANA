/* Service worker ZDOS app: cache della sola interfaccia; i dati (saldi, classifica, BONK) sono sempre letti dalla rete. © 2026 ZDOS1.3 */
var CACHE = "zdos-app-v5";
var SHELL = ["/app/", "/app/app.css?v=4", "/app/app.js?v=3", "/app/app-extra.js?v=1", "/app/games.css?v=2", "/app/games-quiz.js?v=1", "/app/games.js?v=1", "/app/vendor/nacl-fast.min.js?v=1", "/app/manifest.webmanifest", "/app/icons/coin-96.png", "/app/icons/icon-192.png", "/app/offline.html"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || !u.pathname.startsWith("/app/") || u.pathname.endsWith("config.json")) return;
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(function (res) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put("/app/", cp); }); return res; })
      .catch(function () { return caches.match("/app/").then(function (m) { return m || caches.match("/app/offline.html"); }); }));
    return;
  }
  e.respondWith(caches.match(r).then(function (m) { return m || fetch(r).then(function (res) { if (res.ok) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); } return res; }); }));
});
