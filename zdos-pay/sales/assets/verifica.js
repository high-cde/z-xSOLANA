/* ZDOS1.3 · verifica carta/IBAN su x-zdos.it (nessun addebito).
   Parla solo con /api/pay/ e, per l'accesso, con /firma/firma.js (zdos-firma).
   Non si avvia da altri siti. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var box = document.getElementById("vpay-box");
  if (!box) return;
  var msg = document.getElementById("vpay-msg"), btn = document.getElementById("vpay-btn"), login = document.getElementById("vpay-login");
  function show(text, kind) { msg.textContent = text; msg.className = "notice" + (kind === "ok" ? " ok" : ""); }
  function dis(on) { if (on) btn.setAttribute("disabled", "disabled"); else btn.removeAttribute("disabled"); }
  function setLogin(on) { if (login) login.hidden = !on; }
  dis(true); setLogin(false);
  function paint(d) {
    if (!d || d.ok === false) return show("Servizio di verifica non raggiungibile ora. Riprova più tardi.");
    if (d.servizio === "chiave mancante") return show("Verifica in attivazione: non è ancora disponibile.");
    if (!d.autenticato) { setLogin(true); return show("Per collegare la verifica al tuo merito, accedi prima con il wallet (è una firma di accesso, non una transazione)."); }
    setLogin(false);
    if (d.verificato) { btn.hidden = true; return show("Metodo di pagamento verificato" + (d.verificato_il ? " il " + new Date(d.verificato_il).toLocaleDateString("it-IT") : "") + ". Nessun addebito.", "ok"); }
    show("Pronto: nessun addebito. Stripe ti mostra la pagina sicura per carta o IBAN.");
    dis(false);
  }
  function refresh() {
    fetch("/api/pay/verify/status", { cache: "no-store", credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(paint)
      .catch(function () { show("Servizio di verifica non raggiungibile ora. Riprova più tardi."); });
  }
  refresh();
  document.addEventListener("zdos-firma-login", function (ev) { if (ev && ev.detail && !ev.detail.error) refresh(); });
  btn.addEventListener("click", function () {
    dis(true); show("Apro la pagina sicura di Stripe…");
    fetch("/api/pay/verify/start", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "Origin": location.origin }, body: "{}" })
      .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
      .then(function (x) {
        if (x.j && x.j.gia_verificato) return location.reload();
        if (x.j && x.j.ok && typeof x.j.url === "string" && x.j.url.indexOf("https://checkout.stripe.com/") === 0) return location.assign(x.j.url);
        show((x.j && x.j.errore) || "Non è stato possibile avviare la verifica."); if (x.s !== 503 && x.s !== 401) dis(false);
        if (x.s === 401) { setLogin(true); dis(true); }
      })
      .catch(function () { show("Errore di rete. Riprova."); dis(false); });
  });
})();
