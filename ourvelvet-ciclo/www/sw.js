/* Velvet Ciclo · service worker (ambito /ciclo/). Solo cache dei file dell'app e promemoria locali. © ZDOS1.3 · MIT */
'use strict';
importScripts('engine.js', 'idb.js');
var VER = 'ciclo-v1.0.0';
var FILES = ['./', 'index.html', 'app.css', 'app.js', 'engine.js', 'idb.js', 'crypto.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VER).then(function (c) { return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf('ciclo-') === 0 && k !== VER; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/ciclo/') !== 0) return;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(function (hit) {
    if (hit) return hit;
    if (r.mode === 'navigate') return caches.match('index.html');
    return fetch(r);
  }).catch(function () { return caches.match('index.html'); }));
});

/* Promemoria in background (dove il browser li consente): stessa logica della pagina, tutto dai dati locali */
async function checkReminders() {
  try {
    var st = E().cleanSettings(await CicloDB.getMeta('settings')), rem = st.remind;
    if (!rem.on || !(await CicloDB.getMeta('onboarded'))) return;
    if (await CicloDB.getMeta('lock')) { /* con PIN attivo il testo resta sempre discreto */ rem.discreet = true; }
    var days = await CicloDB.allDays(), pd = days.filter(function (d) { return d && d.period; }).map(function (d) { return d.date; });
    var today = E().todayS(), an = E().analyze(pd, st, today), due = E().dueReminders(an, rem, today), sent = (await CicloDB.getMeta('sent')) || {}, changed = false;
    for (var i = 0; i < due.length; i++) if (!sent[due[i].key]) {
      sent[due[i].key] = today; changed = true;
      await self.registration.showNotification('Velvet Ciclo', { body: rem.discreet ? 'Hai un promemoria. Apri l’app per vederlo.' : due[i].text, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'ciclo-' + due[i].key, data: { url: '/ciclo/' } });
    }
    if (changed) await CicloDB.setMeta('sent', sent);
  } catch (err) { /* nessun log: niente da inviare */ }
}
function E() { return self.CicloEngine; }
self.addEventListener('periodicsync', function (e) { if (e.tag === 'ciclo-check') e.waitUntil(checkReminders()); });
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) if (cs[i].url.indexOf('/ciclo/') >= 0 && 'focus' in cs[i]) return cs[i].focus();
    return self.clients.openWindow('/ciclo/');
  }));
});
