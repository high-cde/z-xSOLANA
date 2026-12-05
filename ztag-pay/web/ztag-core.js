/* ZTag Pay · funzioni comuni (API, traduzioni, wallet, conferma, valore indicativo in €).
   Interfaccia non custodial: le chiavi restano nel wallet, ogni pagamento lo firma l'utente. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var Z = window.ZTag = {};
  var qs = new URLSearchParams(location.search);

  /* ---- traduzioni: chiave stabile + testo italiano di riserva (window.ZI18N se presente) ---- */
  function T(key, it) {
    var I = window.ZI18N;
    if (I && typeof I.t === "function" && I.lang && I.lang !== "it") {
      var r = I.t(key); if (r && r !== key) return r;
      r = I.t(it); if (r) return r;
    }
    return it;
  }
  Z.T = T;
  function applyI18n(root) {
    var I = window.ZI18N; if (!I || !I.lang || I.lang === "it") return;
    [].forEach.call((root || document).querySelectorAll("[data-i18n]"), function (el) {
      var k = el.getAttribute("data-i18n"), r = I.t(k);
      if (r && r !== k && el.children.length === 0) el.textContent = r;
    });
  }
  Z.applyI18n = applyI18n;
  document.addEventListener("DOMContentLoaded", function () { applyI18n(); });

  /* ---- DOM ---- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === "text") e.textContent = attrs[k];
      else if (k === "class") e.className = attrs[k];
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c == null) return; e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  Z.el = el;
  Z.$ = function (s, r) { return (r || document).querySelector(s); };
  Z.short = function (a) { return a ? a.slice(0, 4) + "…" + a.slice(-4) : ""; };

  /* ---- rete: mainnet; devnet solo con ?rete=devnet e se il server la abilita (per prove) ---- */
  Z.cluster = "mainnet";
  Z.ready = fetch("/api/tag/health", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (h) {
    if (h && h.devnet && qs.get("rete") === "devnet") {
      Z.cluster = "devnet";
      var b = el("p", { class: "notice zt-devnet", role: "note" }, [el("b", { text: "DEVNET", "data-i18n": "ztag.devnet.badge" }), " · ", el("span", { "data-i18n": "ztag.devnet.text", text: T("ztag.devnet.text", "Rete di prova: i fondi non hanno valore. Togli ?rete=devnet dall'indirizzo per tornare alla rete principale.") })]);
      var main = document.getElementById("main"); if (main) main.insertBefore(b, main.firstChild);
    }
    return h;
  }).catch(function () { return null; });
  Z.withNet = function (u) { return Z.cluster === "devnet" ? u + (u.indexOf("?") >= 0 ? "&" : "?") + "rete=devnet" : u; };
  Z.explorer = function (sig) { return "https://solscan.io/tx/" + sig + (Z.cluster === "devnet" ? "?cluster=devnet" : ""); };

  /* ---- API ---- */
  Z.api = function (path, body) {
    var o = { cache: "no-store", credentials: "same-origin" };
    if (body !== undefined) { o.method = "POST"; o.headers = { "Content-Type": "application/json" }; o.body = JSON.stringify(body); }
    return fetch(path, o).then(function (r) { return r.json().catch(function () { return { ok: false, errore: T("ztag.err.response", "Risposta non valida dal server.") }; }); })
      .catch(function () { return { ok: false, errore: T("ztag.err.network", "Connessione non riuscita. Riprova.") }; });
  };
  Z.me = function () { return Z.api("/api/tag/me"); };

  /* ---- prezzi indicativi in € (servizio zdos-prices) ---- */
  var eurP = null;
  Z.eur = function () {
    if (!eurP) eurP = fetch("/api/prices/eur", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { return j && j.ok ? { SOL: j.SOL && j.SOL.eur, USDC: j.USDC && j.USDC.eur } : null; }).catch(function () { return null; });
    return eurP;
  };
  Z.eurText = function (token, amount) {
    return Z.eur().then(function (p) {
      var n = Number(amount); if (!p || !p[token] || !(n > 0)) return "";
      return "≈ " + (n * p[token]).toLocaleString("it-IT", { style: "currency", currency: "EUR" }) + " " + T("ztag.eur.indicative", "(indicativo)");
    });
  };
  Z.fmt = function (n, token) { return Number(n).toLocaleString("it-IT", { maximumFractionDigits: token === "SOL" ? 9 : 6 }) + " " + token; };

  /* ---- wallet (Wallet Standard via firma.js, con ripiego sul provider Phantom iniettato) ---- */
  function wallets() { return window.ZDOSFirma && window.ZDOSFirma.wallets ? window.ZDOSFirma.wallets() : []; }
  Z.wallets = wallets;
  Z.isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  Z.phantomBrowse = function (u) { return "https://phantom.app/ul/browse/" + encodeURIComponent(u || location.href) + "?ref=" + encodeURIComponent(location.origin); };
  function injected() { var p = (window.phantom && window.phantom.solana) || window.solana; return p && (p.isPhantom || p.isSolflare || typeof p.request === "function") ? p : null; }
  var current = null; // {wallet, account}
  Z.connect = function (preferred) {
    var ws = wallets();
    var w = preferred || (current && current.wallet) || ws.filter(function (x) { return x.features && x.features["solana:signAndSendTransaction"]; })[0] || ws[0];
    if (!w) return Promise.reject(new Error(T("ztag.err.nowallet", "Nessun wallet Solana trovato in questo browser.")));
    return w.features["standard:connect"].connect().then(function (r) {
      var acc = (r && r.accounts && r.accounts[0]) || (w.accounts && w.accounts[0]);
      if (!acc) throw new Error(T("ztag.err.noaccount", "Il wallet non ha condiviso nessun account."));
      current = { wallet: w, account: acc };
      return { address: acc.address, name: w.name };
    });
  };
  Z.address = function () { return current ? current.account.address : null; };
  function u8(x) { if (x instanceof Uint8Array) return x; if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength); if (x instanceof ArrayBuffer) return new Uint8Array(x); if (Array.isArray(x)) return new Uint8Array(x); throw new Error("formato non valido"); }
  function b64(a) { a = u8(a); var s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  var ALPH = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function bs58(a) {
    a = u8(a); var d = [0], i, j, c;
    for (i = 0; i < a.length; i++) { for (c = a[i], j = 0; j < d.length; j++) { c += d[j] << 8; d[j] = c % 58; c = (c / 58) | 0; } while (c) { d.push(c % 58); c = (c / 58) | 0; } }
    var s = ""; for (i = 0; i < a.length && a[i] === 0; i++) s += "1";
    for (j = d.length - 1; j >= 0; j--) s += ALPH[d[j]];
    return s;
  }
  Z.b64 = b64;
  Z.signMessage = function (text) {
    if (!current) return Promise.reject(new Error("wallet non collegato"));
    var f = current.wallet.features["solana:signMessage"];
    if (!f) return Promise.reject(new Error(T("ztag.err.nosignmsg", "Il wallet non supporta la firma di messaggi.")));
    return f.signMessage({ account: current.account, message: new TextEncoder().encode(text) }).then(function (out) {
      var o = Array.isArray(out) ? out[0] : out; return b64(o.signature != null ? o.signature : o);
    });
  };
  // firma e invio: Wallet Standard signAndSendTransaction > signTransaction + inoltro > provider Phantom (request)
  Z.signAndSend = function (txB64) {
    if (!current) return Promise.reject(new Error("wallet non collegato"));
    var bytes = unb64(txB64), f = current.wallet.features, chain = "solana:" + Z.cluster;
    if (f["solana:signAndSendTransaction"]) {
      return f["solana:signAndSendTransaction"].signAndSendTransaction({ account: current.account, chain: chain, transaction: bytes }).then(function (out) {
        var o = Array.isArray(out) ? out[0] : out; return bs58(o.signature);
      });
    }
    if (f["solana:signTransaction"]) {
      return f["solana:signTransaction"].signTransaction({ account: current.account, chain: chain, transaction: bytes }).then(function (out) {
        var o = Array.isArray(out) ? out[0] : out;
        return Z.api("/api/tag/submit", { cluster: Z.cluster, transazione: b64(o.signedTransaction) }).then(function (j) { if (!j.ok) throw new Error(j.errore); return j.firma; });
      });
    }
    var p = injected();
    if (p && typeof p.request === "function") {
      var n = bytes[0]; var msg = bytes.slice(1 + 64 * n);
      return p.request({ method: "signAndSendTransaction", params: { message: bs58(msg) } }).then(function (r) { return r.signature || r; });
    }
    return Promise.reject(new Error(T("ztag.err.nosend", "Il wallet non permette di firmare transazioni da questa pagina.")));
  };
  Z.isReject = function (e) { var m = (e && e.message) || String(e); return (e && e.code === 4001) || /reject|denied|cancel|rifiut/i.test(m); };

  /* ---- destinatari già pagati (solo in questo browser) ---- */
  function known() { try { return JSON.parse(localStorage.getItem("ztag_known") || "[]"); } catch (e) { return []; } }
  Z.isKnown = function (a) { return known().indexOf(a) >= 0; };
  Z.remember = function (a) { var k = known(); if (k.indexOf(a) < 0) { k.unshift(a); try { localStorage.setItem("ztag_known", JSON.stringify(k.slice(0, 200))); } catch (e) {} } };

  /* ---- schermata di conferma prima della firma ---- */
  Z.confirm = function (o) {
    // o = {tag, nome, wallet, token, importo, avvisi[], memo}
    return new Promise(function (resolve) {
      var first = !Z.isKnown(o.wallet);
      var warn = [];
      if (first) warn.push(T("ztag.warn.first", "Prima volta che paghi questo destinatario da questo browser. Controlla l'indirizzo completo: una transazione firmata non si può annullare."));
      (o.avvisi || []).forEach(function (a) {
        if (a === "mai_usato") warn.push(T("ztag.warn.unused", "Questo indirizzo non ha mai ricevuto nulla sulla rete."));
        if (a === "fuori_curva") warn.push(T("ztag.warn.offcurve", "Indirizzo di un programma (PDA): va bene solo se sai che è un wallet multifirma o un conto di servizio."));
        if (a === "non_wallet") warn.push(T("ztag.warn.notwallet", "L'indirizzo appartiene a un programma, non a un wallet normale."));
        if (a === "verifica_non_disponibile") warn.push(T("ztag.warn.nocheck", "Non è stato possibile controllare l'indirizzo sulla rete."));
      });
      var chk = el("input", { type: "checkbox", id: "zt-chk" });
      var ok = el("button", { class: "btn", type: "button", text: T("ztag.confirm.sign", "Firma nel wallet") });
      var no = el("button", { class: "btn ghost", type: "button", text: T("ztag.confirm.cancel", "Annulla") });
      var eur = el("span", { class: "small" });
      Z.eurText(o.token, o.importo).then(function (t) { eur.textContent = t; });
      var box = el("div", { class: "zt-modal", role: "dialog", "aria-modal": "true", "aria-labelledby": "zt-ct" }, [
        el("div", { class: "zt-sheet" }, [
          el("h2", { id: "zt-ct", text: T("ztag.confirm.title", "Controlla prima di firmare") }),
          el("dl", { class: "zt-dl" }, [
            el("dt", { text: T("ztag.confirm.to", "A") }), el("dd", null, [el("b", { text: o.tag ? "$" + o.tag : T("ztag.confirm.notag", "indirizzo senza $tag") }), o.nome ? " · " + o.nome : null]),
            el("dt", { text: T("ztag.confirm.address", "Indirizzo completo") }), el("dd", null, [el("code", { class: "zt-addr", text: o.wallet })]),
            el("dt", { text: T("ztag.confirm.amount", "Importo") }), el("dd", null, [el("b", { class: "zt-big", text: Z.fmt(o.importo, o.token) }), " ", eur]),
            el("dt", { text: T("ztag.confirm.network", "Rete") }), el("dd", { text: Z.cluster === "devnet" ? "Solana devnet (prova)" : "Solana" }),
            o.memo ? el("dt", { text: T("ztag.confirm.memo", "Nota") }) : null, o.memo ? el("dd", { text: o.memo }) : null
          ]),
          warn.length ? el("ul", { class: "zt-warn" }, warn.map(function (w) { return el("li", { text: w }); })) : null,
          first ? el("label", { class: "zt-check", for: "zt-chk" }, [chk, " ", T("ztag.confirm.checked", "Ho controllato $tag e indirizzo completo")]) : null,
          el("p", { class: "small", text: T("ztag.confirm.fee", "Nessuna commissione ZDOS1.3. La rete Solana chiede una piccola commissione di rete, mostrata dal wallet.") }),
          el("div", { class: "zt-row" }, [no, ok])
        ])
      ]);
      function close(v) { document.removeEventListener("keydown", esc); box.remove(); resolve(v); }
      function esc(e) { if (e.key === "Escape") close(false); }
      if (first) { ok.disabled = true; chk.addEventListener("change", function () { ok.disabled = !chk.checked; }); }
      ok.addEventListener("click", function () { close(true); });
      no.addEventListener("click", function () { close(false); });
      box.addEventListener("click", function (e) { if (e.target === box) close(false); });
      document.addEventListener("keydown", esc);
      document.body.appendChild(box); (first ? chk : ok).focus();
    });
  };

  /* ---- pagamento completo: transazione dal server -> conferma -> firma nel wallet ---- */
  Z.pay = function (o, say) {
    // o = {a: tag/indirizzo, token, importo} oppure {richiesta: id}; say(testo, classe)
    say = say || function () {};
    var res;
    return Z.connect().then(function (acc) {
      say(T("ztag.pay.preparing", "Preparo la transazione…"));
      var body = { payer: acc.address, cluster: Z.cluster };
      if (o.richiesta) body.richiesta = o.richiesta; else { body.a = o.a; body.token = o.token; body.importo = o.importo; }
      return Z.api("/api/tag/tx", body);
    }).then(function (j) {
      if (!j.ok) throw new Error(j.errore);
      res = j;
      return Z.confirm({ tag: j.tag, nome: o.nome, wallet: j.destinatario, token: j.token, importo: j.importo, avvisi: o.avvisi, memo: o.memo });
    }).then(function (yes) {
      if (!yes) throw Object.assign(new Error(T("ztag.pay.cancelled", "Pagamento annullato.")), { quiet: true });
      say(T("ztag.pay.sign", "Conferma nel wallet…"));
      return Z.signAndSend(res.transazione);
    }).then(function (sig) {
      Z.remember(res.destinatario);
      return { firma: sig, reference: res.reference, destinatario: res.destinatario, tag: res.tag, token: res.token, importo: res.importo };
    });
  };

  /* ---- account: barra con accesso wallet / X ---- */
  Z.loginBox = function (host, onChange) {
    host.textContent = "";
    var box = el("div", { class: "zt-login" }, [
      el("button", { class: "btn", type: "button", "data-zdos-firma": "", text: T("ztag.login.wallet", "Accedi con il wallet") }),
      el("div", { "data-firma-wallets": "" }),
      el("p", { class: "fm-status", "data-firma-status": "", role: "status" }),
      el("a", { class: "btn ghost", href: "/auth/x/login?next=" + encodeURIComponent(location.pathname + location.search), text: T("ztag.login.x", "Accedi con X") }),
      Z.isMobile && !wallets().length ? el("a", { class: "btn ghost", href: Z.phantomBrowse(), text: T("ztag.login.openphantom", "Apri questa pagina in Phantom") }) : null,
      el("p", { class: "small", text: T("ztag.login.note", "La firma di accesso non è una transazione e non muove fondi. Con X serve comunque una firma del wallet per collegare il $tag.") })
    ]);
    host.appendChild(box);
    if (window.ZDOSFirma && window.ZDOSFirma.mount) window.ZDOSFirma.mount(box, function (err) { if (!err && onChange) onChange(); });
    var b = box.querySelector("[data-zdos-firma]"); b.textContent = T("ztag.login.wallet", "Accedi con il wallet");
  };
  Z.logout = function () {
    return Promise.all([
      fetch("/api/firma/logout", { method: "POST", credentials: "same-origin" }).catch(function () {}),
      fetch("/auth/x/logout", { method: "POST", credentials: "same-origin" }).catch(function () {})
    ]);
  };

  /* ---- stato di richieste e quote ---- */
  Z.badge = function (st) { return el("span", { class: "zt-badge zt-" + st, text: { aperta: T("ztag.st.open", "in attesa"), pagata: T("ztag.st.paid", "pagata"), scaduta: T("ztag.st.expired", "scaduta"), annullata: T("ztag.st.cancelled", "annullata") }[st] || st }); };

  /* ---- QR (immagine SVG dal server, solo link solana: o pagine x-zdos.it) ---- */
  Z.qr = function (data, size) { return el("img", { class: "zt-qr", src: "/api/tag/qr?d=" + encodeURIComponent(data), width: String(size || 220), height: String(size || 220), alt: T("ztag.qr.alt", "Codice QR di pagamento") }); };

  /* ---- interpretazione di un QR / link incollato ---- */
  Z.parseTarget = function (s) {
    s = String(s || "").trim();
    var m;
    if ((m = /^solana:([1-9A-HJ-NP-Za-km-z]{32,44})(\?.*)?$/.exec(s))) {
      var p = new URLSearchParams((m[2] || "").slice(1));
      return { a: m[1], importo: p.get("amount") || "", token: p.get("spl-token") ? "USDC" : "SOL" };
    }
    if ((m = /x-zdos\.it\/pay\/tag\/r\/([a-z0-9]{10})/.exec(s))) return { richiesta: m[1] };
    if ((m = /x-zdos\.it\/(?:\$|%24|pay\/tag\/u\/)([a-z0-9_]{3,20})/i.exec(s))) return { a: "$" + m[1].toLowerCase() };
    return { a: s };
  };
})();
