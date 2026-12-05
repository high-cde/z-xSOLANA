/* Velvet Ciclo · PIN e backup cifrato (WebCrypto). Tutto locale. © ZDOS1.3 · MIT */
(function (root) {
  'use strict';
  var enc = new TextEncoder(), dec = new TextDecoder();
  var ITER_BACKUP = 250000, ITER_PIN = 150000;
  function b64(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { var bin = atob(s), b = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return b; }
  function baseKey(secret) { return crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey', 'deriveBits']); }
  async function pinHash(pin, saltB64, iter) {
    var salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    iter = iter || ITER_PIN;
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, await baseKey('pin:' + pin), 256);
    return { salt: b64(salt), hash: b64(bits), iter: iter };
  }
  function eq(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
  async function pinVerify(pin, rec) { var h = await pinHash(pin, rec.salt, rec.iter); return eq(h.hash, rec.hash); }
  async function aesKey(pass, salt, iter, usage) {
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, await baseKey(pass), { name: 'AES-GCM', length: 256 }, false, usage);
  }
  async function encryptBackup(obj, pass) {
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    var key = await aesKey(pass, salt, ITER_BACKUP, ['encrypt']);
    var ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, enc.encode(JSON.stringify(obj)));
    return JSON.stringify({ app: 'velvet-ciclo', v: 1, kdf: 'PBKDF2-SHA256', iter: ITER_BACKUP, cipher: 'AES-256-GCM', salt: b64(salt), iv: b64(iv), data: b64(ct) });
  }
  async function decryptBackup(text, pass) {
    var f;
    try { f = JSON.parse(text); } catch (e) { throw new Error('formato'); }
    if (!f || f.app !== 'velvet-ciclo' || f.v !== 1 || typeof f.salt !== 'string' || typeof f.iv !== 'string' || typeof f.data !== 'string') throw new Error('formato');
    var iter = +f.iter; if (!(iter >= 100000 && iter <= 2000000)) throw new Error('formato');
    var key = await aesKey(pass, unb64(f.salt), iter, ['decrypt']), pt;
    try { pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, unb64(f.data)); } catch (e) { throw new Error('passphrase'); }
    try { return JSON.parse(dec.decode(pt)); } catch (e) { throw new Error('formato'); }
  }
  root.CicloCrypto = { pinHash: pinHash, pinVerify: pinVerify, encryptBackup: encryptBackup, decryptBackup: decryptBackup };
})(self);
