// xCLOUD service worker: guscio dell'app in cache per l'uso offline. Le API non vengono mai messe in cache.
const V = "xcloud-v1-5";
const SHELL = ["./", "index.html", "app.css?v=5", "js/app.js?v=6", "js/core.js", "js/ui.js", "js/auto.js", "js/more.js", "js/plan.js", "js/crypto-core.js", "js/engine.js", "vendor/qrcode.js", "i18n/it.json?v=2", "i18n/en.json?v=2", "icon.svg", "manifest.webmanifest", "/firma/firma.js", "/assets/fonts/fonts.css", "/assets/fonts/SpaceGrotesk-var.woff2"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/xcloud/api/") || u.pathname.startsWith("/api/") || u.pathname.startsWith("/auth/")) return;
  // rete prima, cache come riserva (così gli aggiornamenti arrivano subito)
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: false }).then((r) => r || caches.match(e.request, { ignoreSearch: true })).then((r) => r || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error()))));
});
