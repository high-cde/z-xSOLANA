/* Velvet Ciclo · archivio locale (IndexedDB). Nessun dato lascia il dispositivo. © ZDOS1.3 · MIT */
(function (root) {
  'use strict';
  var NAME = 'velvet-ciclo', VER = 1, dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('days')) db.createObjectStore('days', { keyPath: 'date' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      };
      r.onsuccess = function () { var db = r.result; db.onversionchange = function () { db.close(); dbp = null; }; res(db); };
      r.onerror = function () { dbp = null; rej(r.error); };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, mode), out = fn(t);
        t.oncomplete = function () { res(out instanceof IDBRequest ? out.result : undefined); };
        t.onerror = t.onabort = function () { rej(t.error); };
      });
    });
  }
  root.CicloDB = {
    getMeta: function (k) { return tx('meta', 'readonly', function (t) { return t.objectStore('meta').get(k); }); },
    setMeta: function (k, v) { return tx('meta', 'readwrite', function (t) { t.objectStore('meta').put(v, k); }); },
    getDay: function (d) { return tx('days', 'readonly', function (t) { return t.objectStore('days').get(d); }); },
    putDay: function (o) { return tx('days', 'readwrite', function (t) { t.objectStore('days').put(o); }); },
    delDay: function (d) { return tx('days', 'readwrite', function (t) { t.objectStore('days').delete(d); }); },
    allDays: function () { return tx('days', 'readonly', function (t) { return t.objectStore('days').getAll(); }); },
    replaceAll: function (days, meta) {
      return tx(['days', 'meta'], 'readwrite', function (t) {
        t.objectStore('days').clear();
        days.forEach(function (d) { t.objectStore('days').put(d); });
        if (meta) Object.keys(meta).forEach(function (k) { t.objectStore('meta').put(meta[k], k); });
      });
    },
    wipe: function () {
      return open().then(function (db) { db.close(); dbp = null; return new Promise(function (res) {
        var r = indexedDB.deleteDatabase(NAME);
        r.onsuccess = r.onerror = r.onblocked = function () { res(); };
      }); });
    }
  };
})(typeof self !== 'undefined' ? self : this);
