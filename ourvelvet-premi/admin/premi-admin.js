/* Premi · staff (dietro htpasswd-velvet-staff) · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var API = "/creator-radar/admin/premi-api/";
  function $(s) { return document.querySelector(s); }
  function el(t, a, k) { var e = document.createElement(t); if (a) for (var x in a) { if (a[x] == null) continue; if (x === "text") e.textContent = a[x]; else if (x === "class") e.className = a[x]; else if (x.slice(0, 2) === "on") e.addEventListener(x.slice(2), a[x]); else e.setAttribute(x, a[x]); } (k || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }); return e; }
  function get(p) { return fetch(API + p, { cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.json(); }); }
  function post(p, b) { return fetch(API + p, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then(function (r) { return r.json(); }); }
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("on"); setTimeout(function () { t.classList.remove("on"); }, 2800); }
  function eur(n) { return Number(n).toLocaleString("it-IT", { style: "currency", currency: "EUR" }); }
  function d(s) { return s ? new Date(s).toLocaleString("it-IT") : ""; }
  function row(cells) { return el("tr", null, cells.map(function (c) { return el("td", null, [c == null ? "" : typeof c === "object" ? c : String(c)]); })); }
  document.querySelectorAll(".tabs button").forEach(function (b) { b.addEventListener("click", function () { document.querySelectorAll(".tabs button").forEach(function (x) { x.classList.toggle("on", x === b); }); ["coda", "punti", "storico"].forEach(function (k) { $("#t-" + k).hidden = k !== b.getAttribute("data-t"); }); }); });

  function load() {
    get("overview").then(function (j) {
      if (!j.ok) { toast(j.errore || "errore"); return; }
      var c = j.config;
      $("#cfg").textContent = "Programma: " + c.programma.toUpperCase() + (c.programma === "preview" ? " (nessun premio viene erogato)" : "") + " · fornitore: " + c.provider + " (chiave " + (c.fornitore_chiave ? "presente" : "assente") + ") · budget " + eur(c.budget_mensile_eur) + "/mese, usato " + eur(j.budget.usato_eur) + " · tetto persona " + eur(c.tetto_utente_mensile_eur) + " · attesa " + c.attesa_ore + " h";
      $("#stats").textContent = j.coda.length + " aperte";
      var g = $("#coda"); g.textContent = "";
      j.coda.forEach(function (r) {
        var nota = el("textarea", { placeholder: "Motivo (obbligatorio se rifiuti)", maxlength: "300" });
        var rif = el("input", { placeholder: "Rif. ordine del fornitore (per segnare come inviato)", maxlength: "80" });
        var wait = Date.parse(r.approvabile_dal) > Date.now();
        var acts = [];
        if (r.stato === "in_coda") acts.push(el("button", { class: "btn ok", type: "button", text: wait ? "Approva (dal " + d(r.approvabile_dal) + ")" : "Approva", onclick: function () { post("richieste/" + r.id + "/approva", { nota: nota.value }).then(function (x) { toast(x.ok ? "Approvata" : x.errore); load(); }); } }));
        if (r.stato === "approvato") acts.push(el("button", { class: "btn ok", type: "button", text: "Segna inviato", onclick: function () { post("richieste/" + r.id + "/eroga", { rif: rif.value }).then(function (x) { toast(x.ok ? "Inviato: " + x.rif : x.errore); load(); }); } }));
        acts.push(el("button", { class: "btn no", type: "button", text: "Rifiuta", onclick: function () { post("richieste/" + r.id + "/rifiuta", { nota: nota.value }).then(function (x) { toast(x.ok ? "Rifiutata" : x.errore); load(); }); } }));
        g.appendChild(el("div", { class: "item" }, [el("div", { class: "b" }, [
          el("b", { text: r.premio + " · " + eur(r.valore_eur) + " · " + r.punti + " punti" + (r.demo ? " · ANTEPRIMA" : "") }),
          el("small", { class: "mono", text: r.wallet }),
          el("small", { text: "Email: " + (r.email || "-") + " · saldo " + r.saldo.disponibili + " disponibili (" + r.saldo.totale + " totali) · prima attività " + d(r.saldo.prima_attivita) }),
          el("small", { text: "Richiesta " + d(r.creato_il) + " · stato " + r.stato }),
          nota, r.stato === "approvato" ? rif : null, el("div", { class: "row" }, acts)])]));
      });
      $("#codaEmpty").hidden = j.coda.length > 0;
      var rec = $("#rec"); rec.textContent = "";
      j.recenti.forEach(function (r) { rec.appendChild(row([d(r.creato_il), r.wallet, r.premio, r.stato, r.rif || "", r.nota || ""])); });
      var pt = $("#pti"); pt.textContent = "";
      j.punti_recenti.forEach(function (r) { pt.appendChild(row([d(r.creato_il), r.wallet.slice(0, 4) + "…" + r.wallet.slice(-4), r.fonte, r.punti, r.motivo, r.staff || ""])); });
    });
  }
  $("#pGo").addEventListener("click", function () {
    post("punti", { wallet: $("#pWallet").value.trim(), punti: parseInt($("#pPunti").value, 10), motivo: $("#pMotivo").value }).then(function (x) { toast(x.ok ? "Assegnati. Saldo " + x.saldo.totale : x.errore); if (x.ok) { $("#pMotivo").value = ""; load(); } });
  });
  load();
})();
