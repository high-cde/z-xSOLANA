/* Velvet Shop · moderazione staff (dietro htpasswd-velvet-staff) · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var API = "/creator-radar/admin/shop-api/";
  function $(s) { return document.querySelector(s); }
  function el(t, a, k) { var e = document.createElement(t); if (a) for (var x in a) { if (a[x] == null) continue; if (x === "text") e.textContent = a[x]; else if (x === "class") e.className = a[x]; else if (x.slice(0, 2) === "on") e.addEventListener(x.slice(2), a[x]); else e.setAttribute(x, a[x]); } (k || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }); return e; }
  function get(p) { return fetch(API + p, { cache: "no-store", credentials: "same-origin" }).then(function (r) { return r.json(); }); }
  function post(p, b) { return fetch(API + p, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b || {}) }).then(function (r) { return r.json(); }); }
  function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("on"); setTimeout(function () { t.classList.remove("on"); }, 2600); }
  function eur(c) { return ((c || 0) / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" }); }
  function d(s) { return s ? new Date(s).toLocaleString("it-IT") : ""; }
  function row(cells) { return el("tr", null, cells.map(function (c) { return el("td", null, [c == null ? "" : typeof c === "object" ? c : String(c)]); })); }
  document.querySelectorAll(".tabs button").forEach(function (b) { b.addEventListener("click", function () { document.querySelectorAll(".tabs button").forEach(function (x) { x.classList.toggle("on", x === b); }); ["coda", "ordini", "creator"].forEach(function (k) { $("#t-" + k).hidden = k !== b.getAttribute("data-t"); }); }); });

  function loadQueue() {
    get("queue").then(function (j) {
      var g = $("#coda"); g.textContent = "";
      (j.coda || []).forEach(function (p) {
        var nota = el("textarea", { placeholder: "Motivo (obbligatorio se rifiuti, lo vede il creator)", maxlength: "300" });
        var img = p.cover ? el("img", { src: API + "cover/" + p.id, alt: "copertina" }) : el("div", { class: "ph", text: "📦" });
        g.appendChild(el("div", { class: "item" }, [img, el("div", { class: "b" }, [
          el("b", { text: p.titolo }),
          el("small", { text: "@" + p.creator.handle + (p.creator.ufficiale ? " · ZDOS1.3" : "") + " · " + p.tipo + " · " + (p.prezzo_cent ? eur(p.prezzo_cent) : "gratis") + (p.pwyw ? " (prezzo libero)" : "") + (p.quantita ? " · " + p.quantita + " pezzi" : "") }),
          el("p", { text: p.descrizione || "(nessuna descrizione)" }),
          el("small", { text: "Tag: " + (p.tags.join(", ") || "-") }),
          el("small", null, ["File: ", el("a", { href: API + "file/" + p.id, text: p.file || "?" }), " · " + Math.round((p.size || 0) / 1024) + " KB"]),
          el("small", { class: "mono", text: "sha256 " + (p.sha256 || "") }),
          nota,
          el("div", { class: "row" }, [
            el("button", { class: "btn ok", type: "button", text: "Approva", onclick: function () { post("products/" + p.id + "/approva", { nota: nota.value }).then(function (r) { toast(r.ok ? "Approvato" : r.errore); loadAll(); }); } }),
            el("button", { class: "btn no", type: "button", text: "Rifiuta", onclick: function () { post("products/" + p.id + "/rifiuta", { nota: nota.value }).then(function (r) { toast(r.ok ? "Rifiutato" : r.errore); loadAll(); }); } })])])]));
      });
      $("#codaEmpty").hidden = (j.coda || []).length > 0;
      var rec = $("#rec"); rec.textContent = "";
      (j.recenti || []).forEach(function (r) { rec.appendChild(row([d(r.aggiornato_il), el("a", { href: "/shop/p/" + r.id, target: "_blank", rel: "noopener", text: r.titolo }), "@" + r.handle, r.stato, r.nota_mod || ""])); });
      $("#stats").textContent = (j.coda || []).length + " in revisione";
    });
  }
  function loadOverview() {
    get("overview").then(function (j) {
      if (!j.ok) return;
      var c = j.config;
      $("#cfg").textContent = "Commissione " + (c.fee_bps / 100) + "% · wallet commissione: " + c.fee_wallet + " · Solana Pay: " + c.solana_pay + " · Carta: " + c.stripe + " (solo ZDOS1.3) · Stripe Connect: " + (c.connect ? "attivo" : "in preparazione");
      var l = $("#led"); l.textContent = "";
      j.ledger.forEach(function (r) { l.appendChild(row(["@" + r.handle, r.metodo, r.stato.replace(/_/g, " "), r.k, eur(r.lordo), eur(r.fee), eur(r.netto)])); });
      var o = $("#ord"); o.textContent = "";
      j.ordini.forEach(function (r) { o.appendChild(row([d(r.creato_il), r.id, r.titolo, "@" + r.handle, r.metodo, r.importo_cent ? eur(r.importo_cent) : "gratis", r.stato])); });
      var cr = $("#cre"); cr.textContent = "";
      j.creators.forEach(function (r) {
        var sosp = r.stato === "sospeso";
        cr.appendChild(row([el("a", { href: "/shop/@" + r.handle, target: "_blank", rel: "noopener", text: "@" + r.handle }), r.nome + (r.ufficiale ? " · ZDOS1.3" : ""), r.prodotti, r.stato,
          el("button", { class: "btn " + (sosp ? "ok" : "no"), type: "button", text: sosp ? "Riattiva" : "Sospendi", onclick: function () { if (!sosp && !confirm("Sospendere @" + r.handle + "? I suoi prodotti spariscono dallo Shop.")) return; post("creators/" + r.handle + "/" + (sosp ? "riattiva" : "sospendi")).then(function (x) { toast(x.ok ? "Fatto" : x.errore); loadAll(); }); } })]));
      });
    });
  }
  function loadAll() { loadQueue(); loadOverview(); }
  loadAll();
})();
