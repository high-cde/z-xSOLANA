/* OurVelvet · inserisce la durata nei WebM registrati dal browser (MediaRecorder non la scrive: il player mostra «∞» e non si può cercare). © 2026 ZDOS1.3 */
(function (W) {
  "use strict";
  function vlen(b) { var l = 1, m = 0x80; while (l <= 8 && !(b & m)) { l++; m >>= 1; } return l; }
  var fix = function (blob, seconds) {
    return blob.arrayBuffer().then(function (ab) {
      try {
        var u = new Uint8Array(ab), o = 0, i;
        function elem(at) { var il = vlen(u[at]), sl = vlen(u[at + il]), id = 0, sz = 0, i2, first = u[at + il] & (0xff >> sl), unk = first === (0xff >> sl); for (i2 = 0; i2 < il; i2++) id = id * 256 + u[at + i2]; sz = first; for (i2 = 1; i2 < sl; i2++) { sz = sz * 256 + u[at + il + i2]; if (u[at + il + i2] !== 0xff) unk = false; } return { id: id, il: il, sl: sl, size: sz, unk: unk, head: il + sl }; }
        var e = elem(0); if (e.id !== 0x1a45dfa3) return blob; o = e.head + e.size;
        var seg = elem(o); if (seg.id !== 0x18538067 || !seg.unk) return blob; o += seg.head;
        for (var n = 0; n < 40; n++) {
          var c = elem(o); if (c.id === 0x1f43b675) return blob;
          if (c.id === 0x1549a966) {
            var ps = o + c.head, pe = ps + c.size, q = ps;
            while (q < pe) { var ch = elem(q); if (ch.id === 0x4489) return blob; q += ch.head + ch.size; }
            var dur = new Uint8Array(11); dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88; new DataView(dur.buffer).setFloat64(3, seconds * 1000, false);
            var ns = c.size + 11, sz = ns < 127 ? [0x80 | ns] : [0x40 | (ns >> 8), ns & 255];
            return new Blob([u.subarray(0, o + c.il), new Uint8Array(sz), u.subarray(ps, pe), dur, u.subarray(pe)], { type: blob.type });
          }
          if (c.unk) return blob; o += c.head + c.size;
        }
      } catch (er) { /* resta il file originale */ }
      return blob;
    });
  };
  W.OVWebm = { fix: fix };
})(window);
