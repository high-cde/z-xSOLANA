/* L$D · revoca della mint authority — pagina di auto-firma. © 2026 ZDOS1.3
   Costruisce UNA sola istruzione: SPL Token SetAuthority (MintTokens -> nessuna) sul mint L$D.
   Il sito non firma e non invia nulla: firma e invio avvengono nel wallet di chi apre la pagina,
   e solo se il wallet collegato e A4JY5…G9PJ. JS vanilla, nessuna dipendenza. */
(function (root) {
  "use strict";
  var MINT = "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP";
  var AUTH = "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ";
  var TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
  var RPCS = ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
  var ALPHA = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

  function b58dec(s) {
    var bytes = [0], i, j, c, v;
    for (i = 0; i < s.length; i++) {
      v = ALPHA.indexOf(s[i]); if (v < 0) throw new Error("base58 non valido");
      for (j = 0; j < bytes.length; j++) bytes[j] *= 58;
      bytes[0] += v; c = 0;
      for (j = 0; j < bytes.length; j++) { bytes[j] += c; c = bytes[j] >> 8; bytes[j] &= 255; }
      while (c) { bytes.push(c & 255); c >>= 8; }
    }
    for (i = 0; i < s.length && s[i] === "1"; i++) bytes.push(0);
    return new Uint8Array(bytes.reverse());
  }
  function b58enc(u8) {
    var d = [], i, j, c, s = "";
    for (i = 0; i < u8.length; i++) {
      c = u8[i];
      for (j = 0; j < d.length; j++) { c += d[j] << 8; d[j] = c % 58; c = (c / 58) | 0; }
      while (c) { d.push(c % 58); c = (c / 58) | 0; }
    }
    for (i = 0; u8[i] === 0 && i < u8.length - 1; i++) s += "1";
    for (i = d.length - 1; i >= 0; i--) s += ALPHA[d[i]];
    return s;
  }
  function b64(u8) { var s = ""; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }

  /* Messaggio legacy: [fee payer = autorità (firma, scrive)] [mint (scrive)] [programma Token (sola lettura)]
     istruzione: programma #2, conti [mint #1, autorità #0], dati [6 = SetAuthority, 0 = MintTokens, 0 = nessun nuovo titolare]. */
  function buildMessage(blockhashB58) {
    var auth = b58dec(AUTH), mint = b58dec(MINT), prog = b58dec(TOKEN_PROGRAM), bh = b58dec(blockhashB58);
    if (auth.length !== 32 || mint.length !== 32 || prog.length !== 32 || bh.length !== 32) throw new Error("chiave o blockhash di lunghezza errata");
    var out = [1, 0, 1, 3]; // 1 firma richiesta, 0 sola lettura firmatari, 1 sola lettura non firmatari, 3 conti
    [auth, mint, prog, bh].forEach(function (k) { for (var i = 0; i < 32; i++) out.push(k[i]); });
    out.push(1);            // 1 istruzione
    out.push(2);            // indice programma
    out.push(2, 1, 0);      // 2 conti: mint, autorità
    out.push(3, 6, 0, 0);   // 3 byte di dati
    return new Uint8Array(out);
  }
  /* Transazione serializzata con firma vuota (64 zeri): la firma la mette il wallet. */
  function buildTx(blockhashB58) {
    var msg = buildMessage(blockhashB58), tx = new Uint8Array(1 + 64 + msg.length);
    tx[0] = 1; tx.set(msg, 65); return tx;
  }
  function describe(txBytes) { // rilettura indipendente di quello che sta per essere firmato
    var m = txBytes.slice(65), keys = [], i, p = 132;
    for (i = 0; i < 3; i++) keys.push(b58enc(m.slice(4 + i * 32, 36 + i * 32)));
    return { firme: m[0], istruzioni: m[p], programma: keys[m[p + 1]], conti: [keys[m[p + 3]], keys[m[p + 4]]], datiHex: Array.prototype.map.call(m.slice(p + 6, p + 6 + m[p + 5]), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""), lunghezza: m.length, fineMessaggio: m.length === p + 6 + m[p + 5] };
  }

  function rpc(method, params) {
    var last = "RPC non raggiungibile", i = 0;
    function next() {
      if (i >= RPCS.length) return Promise.reject(new Error(last));
      var url = RPCS[i++];
      return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j.error) { last = j.error.message || "errore RPC"; return next(); } return j.result; })
        .catch(function (e) { last = e.message || String(e); return next(); });
    }
    return next();
  }
  function readMint() {
    return rpc("getAccountInfo", [MINT, { encoding: "jsonParsed", commitment: "confirmed" }]).then(function (r) {
      var info = r && r.value && r.value.data && r.value.data.parsed && r.value.data.parsed.info;
      if (!info) throw new Error("mint non leggibile");
      return { mintAuthority: info.mintAuthority || null, supply: Number(info.supply) / Math.pow(10, info.decimals), freezeAuthority: info.freezeAuthority || null, owner: r.value.owner };
    });
  }
  function simulate(tx) {
    return rpc("simulateTransaction", [b64(tx), { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" }]);
  }

  var api = { MINT: MINT, AUTH: AUTH, TOKEN_PROGRAM: TOKEN_PROGRAM, b58dec: b58dec, b58enc: b58enc, buildMessage: buildMessage, buildTx: buildTx, describe: describe, rpc: rpc, readMint: readMint, simulate: simulate, b64: b64 };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }
  root.LSDRevoca = api;
})(typeof window !== "undefined" ? window : globalThis);
