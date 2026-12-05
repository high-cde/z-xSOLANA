/* Z-Sound · strumenti audio puri: operazioni sui buffer, tonalità, WAV/MP3. © 2026 ZDOS1.3 · Licenza proprietaria.
   MP3: encoder lamejs (LGPL-3.0) incluso in locale, caricato solo quando serve. */
(function (W) {
  "use strict";
  var ZS = W.ZS, D = W.document;
  var T = ZS.tools = {};
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------- buffer ---------- */
  T.newBuf = function (ch, len, sr) { return ZS.ctx.createBuffer(ch, Math.max(1, len), sr); };
  T.clone = function (b) { var o = T.newBuf(b.numberOfChannels, b.length, b.sampleRate); for (var c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(b.getChannelData(c)); return o; };
  T.slice = function (b, s0, s1) {
    var a = clamp(Math.floor(s0 * b.sampleRate), 0, b.length), e = clamp(Math.floor(s1 * b.sampleRate), 0, b.length); if (e - a < 1) return null;
    var o = T.newBuf(b.numberOfChannels, e - a, b.sampleRate); for (var c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(b.getChannelData(c).subarray(a, e)); return o;
  };
  T.cut = function (b, s0, s1) {
    var a = clamp(Math.floor(s0 * b.sampleRate), 0, b.length), e = clamp(Math.floor(s1 * b.sampleRate), 0, b.length); if (e <= a) return b;
    var n = b.length - (e - a); if (n < 1) return null;
    var o = T.newBuf(b.numberOfChannels, n, b.sampleRate);
    for (var c = 0; c < b.numberOfChannels; c++) { var s = b.getChannelData(c), d = o.getChannelData(c); d.set(s.subarray(0, a), 0); d.set(s.subarray(e), a); }
    return o;
  };
  T.peak = function (b) { var p = 0; for (var c = 0; c < b.numberOfChannels; c++) { var d = b.getChannelData(c); for (var i = 0; i < d.length; i++) { var v = d[i] < 0 ? -d[i] : d[i]; if (v > p) p = v; } } return p; };
  T.gain = function (b, g, s0, s1) {
    var o = T.clone(b), a = s0 == null ? 0 : Math.floor(s0 * b.sampleRate), e = s1 == null ? b.length : Math.floor(s1 * b.sampleRate);
    for (var c = 0; c < o.numberOfChannels; c++) { var d = o.getChannelData(c); for (var i = clamp(a, 0, o.length); i < clamp(e, 0, o.length); i++) d[i] = clamp(d[i] * g, -1, 1); } return o;
  };
  T.normalize = function (b, db) { var p = T.peak(b); if (p < 1e-5) return b; return T.gain(b, Math.pow(10, (db == null ? -1 : db) / 20) / p); };
  T.fade = function (b, s0, s1, dir) { // dir: 1 = entrata, -1 = uscita, sulla finestra s0..s1
    var o = T.clone(b), a = clamp(Math.floor(s0 * b.sampleRate), 0, b.length), e = clamp(Math.floor(s1 * b.sampleRate), 0, b.length), n = e - a; if (n < 2) return o;
    for (var c = 0; c < o.numberOfChannels; c++) { var d = o.getChannelData(c); for (var i = 0; i < n; i++) { var k = i / (n - 1); d[a + i] *= dir > 0 ? k : 1 - k; } }
    return o;
  };
  T.reverse = function (b, s0, s1) {
    var o = T.clone(b), a = s0 == null ? 0 : clamp(Math.floor(s0 * b.sampleRate), 0, b.length), e = s1 == null ? b.length : clamp(Math.floor(s1 * b.sampleRate), 0, b.length);
    for (var c = 0; c < o.numberOfChannels; c++) { var d = o.getChannelData(c); for (var i = a, j = e - 1; i < j; i++, j--) { var t = d[i]; d[i] = d[j]; d[j] = t; } } return o;
  };
  T.silenceTrim = function (b, thrDb) {
    var thr = Math.pow(10, (thrDb == null ? -48 : thrDb) / 20), a = 0, e = b.length - 1, c, i;
    function loud(i) { for (c = 0; c < b.numberOfChannels; c++) { var v = b.getChannelData(c)[i]; if (v > thr || v < -thr) return true; } return false; }
    while (a < e && !loud(a)) a++; while (e > a && !loud(e)) e--;
    if (e - a < 16) return b; var pad = Math.floor(b.sampleRate * 0.005); return T.slice(b, Math.max(0, a - pad) / b.sampleRate, Math.min(b.length, e + pad) / b.sampleRate);
  };
  T.toMono = function (b) {
    if (b.numberOfChannels < 2) return b; var o = T.newBuf(1, b.length, b.sampleRate), d = o.getChannelData(0), l = b.getChannelData(0), r = b.getChannelData(1);
    for (var i = 0; i < b.length; i++) d[i] = (l[i] + r[i]) * 0.5; return o;
  };
  T.peaks = function (b, n) { // coppie min/max per il disegno
    var out = new Float32Array(n * 2), step = b.length / n, ch = b.numberOfChannels, i, c;
    for (i = 0; i < n; i++) {
      var s = Math.floor(i * step), e = Math.max(s + 1, Math.floor((i + 1) * step)), mn = 1, mx = -1, k = Math.max(1, Math.floor((e - s) / 64));
      for (c = 0; c < ch; c++) { var d = b.getChannelData(c); for (var j = s; j < e; j += k) { var v = d[j]; if (v < mn) mn = v; if (v > mx) mx = v; } }
      out[i * 2] = mn; out[i * 2 + 1] = mx;
    }
    return out;
  };

  /* ---------- tonalità (cromagramma + profili di Krumhansl) ---------- */
  var MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  var NAMES = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
  var CAM_MAJ = ["8B", "3B", "10B", "5B", "12B", "7B", "2B", "9B", "4B", "11B", "6B", "1B"], CAM_MIN = ["5A", "12A", "7A", "2A", "9A", "4A", "11A", "6A", "1A", "8A", "3A", "10A"];
  T.NOTE_NAMES = NAMES;
  function fft(re, im) {
    var n = re.length, i, j = 0, k, t;
    for (i = 1; i < n; i++) { var bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) { var cr = 1, ci = 0; for (k = 0; k < len / 2; k++) { var ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
    }
  }
  T.detectKey = function (b) {
    var sr = b.sampleRate, N = 8192, hop = 4096, mono = T.toMono(b).getChannelData(0), maxS = Math.min(mono.length, Math.floor(sr * 90)), start = Math.max(0, Math.floor((mono.length - maxS) / 2));
    var chroma = new Float64Array(12), re = new Float64Array(N), im = new Float64Array(N), win = new Float64Array(N), i, f, e = 0;
    for (i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
    var lo = Math.ceil((T.KEY_LO || 100) * N / sr), hi = Math.min(N / 2 - 1, Math.floor(2000 * N / sr)), map = new Int8Array(N / 2);
    for (i = lo; i <= hi; i++) { var midi = 69 + 12 * Math.log2((i * sr / N) / 440); map[i] = ((Math.round(midi) % 12) + 12) % 12; }
    for (var p = start; p + N <= start + maxS; p += hop) {
      for (i = 0; i < N; i++) { re[i] = mono[p + i] * win[i]; im[i] = 0; }
      fft(re, im);
      for (i = lo; i <= hi; i++) { var m = Math.sqrt(re[i] * re[i] + im[i] * im[i]); chroma[map[i]] += (T.KEY_COMP || Math.sqrt)(m); }
      e++;
    }
    if (!e) return null;
    var best = null, second = -2;
    function corr(a, prof, rot) { var ma = 0, mp = 0, k; for (k = 0; k < 12; k++) { ma += a[k]; mp += prof[k]; } ma /= 12; mp /= 12; var n = 0, da = 0, dp = 0; for (k = 0; k < 12; k++) { var x = a[(k + rot) % 12] - ma, y = prof[k] - mp; n += x * y; da += x * x; dp += y * y; } return n / Math.sqrt(da * dp + 1e-12); }
    var res = [];
    for (var r = 0; r < 12; r++) { res.push({ root: r, minor: false, c: corr(chroma, MAJ, r) }); res.push({ root: r, minor: true, c: corr(chroma, MIN, r) }); }
    res.sort(function (x, y) { return y.c - x.c; }); best = res[0]; second = res[1].c;
    return { root: best.root, minor: best.minor, name: NAMES[best.root] + (best.minor ? " minore" : " maggiore"), camelot: (best.minor ? CAM_MIN : CAM_MAJ)[best.root], conf: Math.round(clamp((best.c - second) * 8 + best.c * 0.5, 0, 1) * 100) / 100, corr: best.c };
  };

  /* ---------- WAV / MP3 ---------- */
  T.wav = function (b, bits) { return ZS.encodeWav(b); }; // 16 bit stereo (motore principale)
  var lameP = null;
  T.loadLame = function () {
    if (W.lamejs && W.lamejs.Mp3Encoder) return Promise.resolve();
    if (lameP) return lameP;
    lameP = new Promise(function (ok, ko) { var s = D.createElement("script"); s.src = "/creator/z-sound/vendor/lame.min.js?v=1"; s.onload = function () { W.lamejs && W.lamejs.Mp3Encoder ? ok() : ko(new Error("Encoder MP3 non disponibile")); }; s.onerror = function () { lameP = null; ko(new Error("Encoder MP3 non caricato")); }; D.head.appendChild(s); });
    return lameP;
  };
  T.mp3 = function (b, kbps, onprog) {
    return T.loadLame().then(function () {
      return new Promise(function (ok, ko) {
        try {
          var ch = Math.min(2, b.numberOfChannels), sr = b.sampleRate; if ([32000, 44100, 48000, 22050, 24000, 16000, 11025, 12000, 8000].indexOf(sr) < 0) throw new Error("Frequenza non supportata per MP3");
          var enc = new W.lamejs.Mp3Encoder(ch, sr, kbps || 192), L = b.getChannelData(0), R = ch > 1 ? b.getChannelData(1) : null, out = [], pos = 0, BL = 1152 * 8;
          function conv(src, a, e) { var o = new Int16Array(e - a); for (var i = 0; i < o.length; i++) { var v = clamp(src[a + i], -1, 1); o[i] = v < 0 ? v * 32768 : v * 32767; } return o; }
          (function step() {
            var t0 = performance.now();
            while (pos < b.length && performance.now() - t0 < 30) {
              var e = Math.min(b.length, pos + BL), l = conv(L, pos, e), d = ch > 1 ? enc.encodeBuffer(l, conv(R, pos, e)) : enc.encodeBuffer(l);
              if (d.length) out.push(new Uint8Array(d)); pos = e;
            }
            if (onprog) onprog(pos / b.length);
            if (pos < b.length) return setTimeout(step, 0);
            var f = enc.flush(); if (f.length) out.push(new Uint8Array(f));
            ok(new Blob(out, { type: "audio/mpeg" }));
          })();
        } catch (e) { ko(e); }
      });
    });
  };
  T.decode = function (blob) { ZS.init(); return blob.arrayBuffer().then(function (ab) { return new Promise(function (ok, ko) { ZS.ctx.decodeAudioData(ab, ok, ko); }); }); };
  T.fmtT = function (s) { if (!isFinite(s) || s < 0) s = 0; var m = Math.floor(s / 60), x = s - m * 60; return (m < 10 ? "0" : "") + m + ":" + (x < 10 ? "0" : "") + x.toFixed(1); };
  T.download = function (blob, name) { var a = D.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; D.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2500); };
  T.stamp = function () { var d = new Date(); function p(n) { return (n < 10 ? "0" : "") + n; } return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()); };
  // WAV piccolo (mono 16 bit) per i progetti: base64
  T.wavMono16 = function (b) { var m = T.toMono(b), d = m.getChannelData(0), n = d.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab); function s(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); } s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVE"); s(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, m.sampleRate, true); v.setUint32(28, m.sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true); for (var i = 0; i < n; i++) { var x = clamp(d[i], -1, 1); v.setInt16(44 + i * 2, x < 0 ? x * 32768 : x * 32767, true); } return new Blob([ab], { type: "audio/wav" }); };
})(window);
