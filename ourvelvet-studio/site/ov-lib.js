/* OurVelvet · Libreria locale dei creator (IndexedDB, solo sul tuo dispositivo).
   Condivisa da Z-Sound e dall'Atelier: clip audio, immagini, bozze. Niente viene inviato al server finché non pubblichi tu.
   © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var DB = "ov-creator-lib", V = 1, ST = "items", MAX_ITEM = 80 * 1024 * 1024, MAX_ITEMS = 400;
  var dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (ok, ko) {
      if (!W.indexedDB) return ko(new Error("Archivio locale non disponibile in questo browser."));
      var r = W.indexedDB.open(DB, V);
      r.onupgradeneeded = function () { var s = r.result.createObjectStore(ST, { keyPath: "id", autoIncrement: true }); s.createIndex("kind", "kind"); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { ko(r.error || new Error("Archivio locale non apribile.")); };
    });
    dbp.catch(function () { dbp = null; });
    return dbp;
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (ok, ko) {
        var t = db.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
        t.oncomplete = function () { ok(out && out.result !== undefined ? out.result : out); };
        t.onerror = t.onabort = function () { ko(t.error || new Error("Operazione non riuscita")); };
      });
    });
  }
  var Lib = W.OVLib = {
    kinds: ["audio", "image", "draft"],
    put: function (kind, name, blob, meta) {
      if (Lib.kinds.indexOf(kind) < 0) return Promise.reject(new Error("Tipo non valido"));
      if (blob && blob.size > MAX_ITEM) return Promise.reject(new Error("Elemento troppo grande (massimo 80 MB)"));
      return Lib.count().then(function (n) {
        if (n >= MAX_ITEMS) throw new Error("Libreria piena: elimina qualche elemento.");
        return tx("readwrite", function (s) { return s.add({ kind: kind, name: String(name || "Senza nome").slice(0, 80), blob: blob || null, meta: meta || {}, at: Date.now(), size: blob ? blob.size : 0 }); });
      });
    },
    update: function (id, patch) {
      return tx("readwrite", function (s) { var g = s.get(id); g.onsuccess = function () { var v = g.result; if (!v) return; for (var k in patch) v[k] = patch[k]; v.at = Date.now(); s.put(v); }; return g; });
    },
    get: function (id) { return tx("readonly", function (s) { return s.get(id); }); },
    list: function (kind) {
      return tx("readonly", function (s) { return s.index("kind").getAll(kind); }).then(function (a) { return (a || []).sort(function (x, y) { return y.at - x.at; }); });
    },
    del: function (id) { return tx("readwrite", function (s) { return s.delete(id); }); },
    count: function () { return tx("readonly", function (s) { return s.count(); }); },
    usage: function () {
      return Lib.list("audio").then(function (a) { return Lib.list("image").then(function (b) { return Lib.list("draft").then(function (c) { return a.concat(b, c).reduce(function (t, x) { return t + (x.size || 0); }, 0); }); }); });
    }
  };
})(window);
