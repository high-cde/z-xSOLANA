/* Pagina account X · ZDOS. Nessuna libreria esterna. © 2026 ZDOS1.3 */
(function () {
  var MSG = {
    state: "La richiesta di accesso è scaduta o non è valida. Riprova dall’inizio.",
    negato: "Hai annullato l’accesso su X. Nessun dato è stato salvato.",
    x_errore: "X ha restituito un errore. Riprova tra poco; se persiste, controlla le impostazioni dell’app su X.",
    code: "Risposta di X incompleta. Riprova.",
    scambio: "Non siamo riusciti a completare l’accesso con X. Riprova tra poco.",
    wallet: "Per collegare il wallet devi prima firmare con lo stesso wallet su questo sito.",
    serve_wallet: "Per collegare un wallet firma prima con il wallet qui sotto.",
    wallet_in_uso: "Questo wallet è già collegato a un altro account X.",
    x_gia_collegato: "Questo account X è già collegato a un altro wallet. Scollegalo prima."
  };
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) { var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }
  function short(a) { return a ? a.slice(0, 4) + "…" + a.slice(-4) : ""; }

  var q = new URLSearchParams(location.search), e = q.get("e");
  if (e) { var b = $("xaErr"); b.textContent = MSG[e] || "Accesso non riuscito. Riprova."; b.hidden = false; history.replaceState(null, "", location.pathname); }
  var next = q.get("next") || "";

  function post(path) { return fetch("/auth/x/" + path, { method: "POST", credentials: "include" }).then(function (r) { return r.json(); }); }

  function render(me, firmaAddr) {
    var out = $("xaOut"); out.textContent = "";
    var walletSec = $("wallet"), wBox = $("xaWallet"), fBox = $("xaFirma");
    if (!me || !me.autenticato) {
      out.appendChild(el("p", { "class": "fm-small" }, "Non hai ancora fatto l’accesso con X."));
      var a = el("a", { "class": "fm-btn xa-x", href: "/auth/x/login" + (next ? "?next=" + encodeURIComponent(next) : "") }, "Accedi con X");
      var row = el("div", { "class": "fm-row" }); row.appendChild(a); out.appendChild(row);
      walletSec.hidden = true; return;
    }
    var id = el("div", { "class": "xa-id" });
    if (me.avatar) { var im = el("img", { alt: "", width: "52", height: "52", referrerpolicy: "no-referrer" }); im.src = me.avatar; id.appendChild(im); }
    var t = el("div"); t.appendChild(el("b", null, me.name || me.username)); t.appendChild(el("span", null, "@" + me.username)); id.appendChild(t);
    out.appendChild(id);
    var row2 = el("div", { "class": "fm-row" });
    var bo = el("button", { type: "button", "class": "fm-btn fm-ghost" }, "Esci"); bo.onclick = function () { post("logout").then(function () { location.reload(); }); };
    row2.appendChild(bo); out.appendChild(row2);
    if (next) { try { var nu = new URL(next, location.origin); if (nu.origin === location.origin || /\.x-zdos\.it$/.test(nu.hostname)) { out.appendChild(el("p", { "class": "fm-small" })).appendChild(el("a", { href: nu.href }, "Torna dove eri")); } } catch (x) {} }
    walletSec.hidden = false; wBox.textContent = "";
    if (me.wallet) {
      wBox.appendChild(el("p", { "class": "fm-small" }, "Wallet collegato:"));
      wBox.appendChild(el("p", { "class": "xa-addr" }, me.wallet));
      var bu = el("button", { type: "button", "class": "fm-btn fm-ghost" }, "Scollega wallet"); bu.onclick = function () { post("unlink").then(function () { location.reload(); }); };
      wBox.appendChild(bu); fBox.hidden = true;
    } else if (firmaAddr) {
      wBox.appendChild(el("p", { "class": "fm-small" }, "Wallet firmato su questo sito: " + short(firmaAddr) + "."));
      var bl = el("a", { "class": "fm-btn xa-x", href: "/auth/x/link" }, "Collega questo wallet a @" + me.username);
      wBox.appendChild(bl); fBox.hidden = true;
    } else { fBox.hidden = false; }
  }

  function jget(u) { return fetch(u, { credentials: "include" }).then(function (r) { return r.json(); }).catch(function () { return null; }); }
  function refresh() {
    Promise.all([jget("/auth/x/me"), jget("/api/firma/session")]).then(function (r) {
      var f = r[1] && r[1].autenticato ? r[1].address : null;
      render(r[0], f);
    });
  }
  document.addEventListener("zdos-firma-login", refresh);
  refresh();
})();
