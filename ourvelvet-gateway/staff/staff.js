/* Staff Gateway OurVelvet · dietro htpasswd staff. API: /gateway/staff/api/ (header admin aggiunto da nginx). © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  var API = "/gateway/staff/api";
  var eur = function (x) { return Number(x).toLocaleString("it-IT", { style: "currency", currency: "EUR" }); };
  var when = function (ts) { return new Date(ts * 1000).toLocaleString("it-IT", { timeZone: "Europe/Rome" }); };
  var day = function (iso) { if (!iso) return "—"; var p = String(iso).split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : iso; };
  function j(m, u, b) { return fetch(API + u, { method: m, headers: b ? { "content-type": "application/json" } : {}, body: b ? JSON.stringify(b) : undefined, cache: "no-store" }).then(function (r) { return r.json(); }); }

  /* ---------- Velvet Route (invariato nel comportamento) ---------- */
  var F = "", CUR = null;
  function list() {
    j("GET", "/requests" + (F ? "?stato=" + F : "")).then(function (d) {
      var b = $("#list"); b.textContent = ""; if (!d.ok) { b.textContent = d.errore; return; }
      if (!d.richieste.length) b.appendChild(el("p", "muted", "Nessuna richiesta."));
      d.richieste.forEach(function (r) {
        var it = el("button", "it" + (r.id === CUR ? " on" : "")); it.type = "button";
        it.appendChild(el("b", "", r.id)); if (r.nonLetti) it.appendChild(el("span", "badge", String(r.nonLetti)));
        it.appendChild(el("small", "", r.stato + " · " + r.pacchetto + " · " + r.adulti + " adulti" + (r.test ? " · TEST" : "") + " · " + when(r.aggiornata)));
        it.addEventListener("click", function () { CUR = r.id; show(r.id); list(); }); b.appendChild(it);
      });
    });
  }
  function show(id) {
    j("GET", "/requests/" + id).then(function (d) {
      var b = $("#detail"); b.textContent = ""; if (!d.ok) { b.textContent = d.errore; return; } var r = d.richiesta;
      b.appendChild(el("h2", "", r.id + " · " + r.stato));
      b.appendChild(el("p", "small muted", "Wallet " + r.wallet + " · origine " + r.origine + " · " + (r.tipo === "lista_attesa" ? "lista d'attesa" : "preventivo") + " · creata " + when(r.creata)));
      b.appendChild(el("p", "", r.pacchetto + " · " + r.adulti + " adulti · " + (r.dal || "date libere") + (r.al ? " → " + r.al : "") + (r.budgetEur ? " · budget " + eur(r.budgetEur) : "")));
      if (r.extra.length) b.appendChild(el("p", "small", "Tappe: " + r.extra.join(", ")));
      if (r.nota) b.appendChild(el("p", "small", "Nota: " + r.nota));
      if (r.preventivoEur) {
        b.appendChild(el("p", "", "Preventivo " + eur(r.preventivoEur) + (r.equivalenti ? " ≈ " + r.equivalenti.sol + " SOL · " + (r.equivalenti.lsd || "n/d") + " L$D" : "")));
        if (r.rimborsoProposto) b.appendChild(el("p", "small", "Rimborso L$D proposto: " + r.rimborsoProposto.pct + "% = " + eur(r.rimborsoProposto.refundEur) + (r.rimborsoProposto.refundLsd ? " ≈ " + r.rimborsoProposto.refundLsd + " L$D" : "") + " · merito proposto " + r.meritoProposto + " punti · solo proposta"));
      }
      var ul = el("ul", "msgs"); r.messaggi.forEach(function (m) { var li = el("li", m.da); li.appendChild(el("span", "w", m.da + " · " + when(m.quando))); li.appendChild(document.createTextNode(m.testo)); ul.appendChild(li); }); b.appendChild(ul);
      var f = el("form", "req form-mt");
      var s = el("select"); ["nuova", "in_lavorazione", "preventivo_inviato", "confermata_partner", "completata", "annullata"].forEach(function (x) { var o = el("option", "", x); o.value = x; if (x === r.stato) o.selected = true; s.appendChild(o); });
      var q = el("input"); q.type = "number"; q.step = "0.01"; q.placeholder = "Importo in € (dal partner)"; if (r.preventivoEur) q.value = r.preventivoEur;
      var qn = el("input"); qn.placeholder = "Nota preventivo (partner, condizioni)"; qn.value = r.notaPreventivo || "";
      var bs = el("button", "btn", "Salva stato"); bs.type = "submit";
      var l1 = el("label", "", "Stato"); l1.appendChild(s); var l2 = el("label", "", "Preventivo €"); l2.appendChild(q); var l3 = el("label", "full", "Nota"); l3.appendChild(qn);
      f.appendChild(l1); f.appendChild(l2); f.appendChild(l3); f.appendChild(bs); var out = el("p", "out"); f.appendChild(out); b.appendChild(f);
      f.addEventListener("submit", function (e) { e.preventDefault(); j("POST", "/requests/" + id + "/status", { stato: s.value, preventivoEur: q.value || null, notaPreventivo: qn.value }).then(function (x) { out.textContent = x.ok ? "Salvato" + (x.registro ? " · proposta a registro" : "") : x.errore; show(id); list(); ledger(); }); });
      var f2 = el("form", "req form-msg"); var ta = el("input"); ta.placeholder = "Messaggio al cliente…"; var bb = el("button", "btn ghost", "Invia"); bb.type = "submit";
      f2.appendChild(ta); f2.appendChild(bb); b.appendChild(f2);
      f2.addEventListener("submit", function (e) { e.preventDefault(); if (!ta.value.trim()) return; j("POST", "/requests/" + id + "/messages", { testo: ta.value }).then(function () { show(id); }); });
    });
  }
  function ledger() {
    j("GET", "/ledger").then(function (d) {
      var o = $("#ledgerOut"); o.textContent = ""; if (!d.ok) { o.textContent = d.errore; return; }
      o.appendChild(el("p", "", d.nota));
      var t = el("table"); var h = el("tr"); ["Richiesta", "Wallet", "€", "%", "Rimborso €", "L$D", "Stato"].forEach(function (x) { h.appendChild(el("th", "", x)); }); t.appendChild(h);
      d.rimborsi.forEach(function (r) { var tr = el("tr"); [r.request, r.wallet.slice(0, 4) + "…" + r.wallet.slice(-4), r.eur, r.pct, r.refund_eur, r.refund_lsd == null ? "n/d" : r.refund_lsd + (r.sottile ? " (indic.)" : ""), r.state].forEach(function (x) { tr.appendChild(el("td", "", String(x))); }); t.appendChild(tr); });
      o.appendChild(t);
      o.appendChild(el("p", "", "Merito proposto: " + d.merito.map(function (m) { return m.request + " " + m.points + " pt"; }).join(" · ")));
    });
  }
  document.querySelectorAll("#sec-route [data-f]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); F = a.getAttribute("data-f"); document.querySelectorAll("#sec-route [data-f]").forEach(function (x) { x.classList.toggle("on", x === a); }); list(); }); });
  $("#ledgerBtn").addEventListener("click", function (e) { e.preventDefault(); $("#ledger").scrollIntoView({ behavior: "smooth", block: "start" }); });

  /* ---------- Viaggi ( /gateway/staff/api/biz ) ---------- */
  var BF = "", BID = null;
  var ST_IT = { nuova: "Nuova", in_lavorazione: "In lavorazione", inoltrata_partner: "Inoltrata al partner", preventivo_inviato: "Preventivo inviato", chiusa: "Chiusa", annullata: "Annullata" };
  var TIPO_IT = { business: "Lavoro", leisure: "Piacere" };
  var SVC_IT = { voli: "Voli", hotel: "Hotel", treno: "Treno", auto: "Auto", transfer: "Transfer", eventi: "Eventi" };
  function tipoCls(t) { return t === "leisure" ? "piacere" : "lavoro"; }
  function kv(dl, k, v) { if (v == null || v === "" || v === false) return; dl.appendChild(el("dt", "", k)); var dd = el("dd", ""); if (typeof v === "string" || typeof v === "number") dd.textContent = String(v); else dd.appendChild(v); dl.appendChild(dd); }
  function bizList() {
    j("GET", "/biz" + (BF ? "?stato=" + encodeURIComponent(BF) : "")).then(function (d) {
      var b = $("#bizList"); b.textContent = ""; if (!d.ok) { b.textContent = d.errore || "Impossibile caricare le richieste."; return; }
      if (!d.richieste.length) { b.appendChild(el("p", "muted", "Nessuna richiesta di viaggio.")); return; }
      d.richieste.forEach(function (r) {
        var it = el("button", "it" + (r.id === BID ? " on" : "")); it.type = "button"; it.setAttribute("aria-pressed", r.id === BID ? "true" : "false");
        it.appendChild(el("b", "", r.id));
        var tag = el("span", "tag " + tipoCls(r.tipo), TIPO_IT[r.tipo] || r.tipo); it.appendChild(tag);
        if (r.test) it.appendChild(el("span", "badge", "TEST"));
        var trip = (r.da ? r.da + " → " : "→ ") + (r.a || "—");
        var dates = (r.dal || r.al) ? day(r.dal) + (r.al ? " – " + day(r.al) : "") : "date da definire";
        it.appendChild(el("small", "", trip + " · " + dates));
        it.appendChild(el("small", "", (ST_IT[r.stato] || r.stato) + " · arrivata " + when(r.creata)));
        it.addEventListener("click", function () { BID = r.id; bizShow(r.id); bizList(); });
        b.appendChild(it);
      });
    }).catch(function () { $("#bizList").textContent = "Rete non disponibile. Riprova."; });
  }
  function bizShow(id) {
    j("GET", "/biz/" + id).then(function (d) {
      var b = $("#bizDetail"); b.textContent = ""; if (!d.ok) { b.textContent = d.errore || "Non trovata."; return; }
      var r = d.richiesta;
      var h = el("h2", ""); h.appendChild(document.createTextNode(r.id + " · ")); h.appendChild(el("span", "tag " + tipoCls(r.tipo), TIPO_IT[r.tipo] || r.tipo)); b.appendChild(h);
      b.appendChild(el("p", "small muted", (ST_IT[r.stato] || r.stato) + (r.test ? " · TEST" : "") + " · arrivata " + when(r.creata) + (r.aggiornata && r.aggiornata !== r.creata ? " · aggiornata " + when(r.aggiornata) : "")));
      var dl = el("dl", "kvs");
      kv(dl, "Percorso", (r.da || "Partenza libera") + " → " + (r.a || "—"));
      kv(dl, "Date di viaggio", ((r.dal || r.al) ? day(r.dal) + (r.al ? " – " + day(r.al) : "") : "da definire") + (r.flessibile ? " (flessibili)" : ""));
      if (r.servizi && r.servizi.length) { var sv = el("span", ""); r.servizi.forEach(function (s) { sv.appendChild(el("span", "tag", SVC_IT[s] || s)); }); kv(dl, "Servizi", sv); }
      kv(dl, "Viaggiatori", r.viaggiatori + (r.tipo === "leisure" && r.bambini ? " · " + r.bambini + (r.bambini === 1 ? " bambino" : " bambini") : ""));
      if (r.budgetEur) kv(dl, "Budget", eur(r.budgetEur));
      kv(dl, "Nome", r.nome); kv(dl, "Email", r.email); kv(dl, "Telefono", r.telefono);
      if (r.tipo === "business") {
        kv(dl, "Azienda", r.azienda); kv(dl, "P.IVA", r.piva); kv(dl, "Codice SDI", r.sdi); kv(dl, "PEC", r.pec);
        kv(dl, "Fatturazione", r.indirizzoFatturazione); kv(dl, "Centro di costo", r.centroDiCosto); kv(dl, "Rif. ordine", r.riferimentoOrdine);
        if (r.policy) {
          var bits = [];
          if (r.policy.cabina && r.policy.cabina !== "indifferente") bits.push("cabina " + r.policy.cabina);
          if (r.policy.stelleHotel && r.policy.stelleHotel !== "indifferente") bits.push(r.policy.stelleHotel + " stelle");
          if (r.policy.tariffa && r.policy.tariffa !== "indifferente") bits.push("tariffa " + r.policy.tariffa);
          if (r.policy.approvazioneInterna) bits.push("serve approvazione interna");
          if (r.policy.trasfertaRicorrente) bits.push("trasferta ricorrente");
          if (r.policy.extra) bits.push(r.policy.extra);
          if (bits.length) kv(dl, "Policy aziendale", bits.join(" · "));
        }
      }
      kv(dl, "Note", r.note); kv(dl, "Nota staff", r.notaStaff);
      b.appendChild(dl);
      var f = el("form", "req form-mt");
      var s = el("select"); s.setAttribute("aria-label", "Stato"); ["nuova", "in_lavorazione", "inoltrata_partner", "preventivo_inviato", "chiusa", "annullata"].forEach(function (x) { var o = el("option", "", ST_IT[x]); o.value = x; if (x === r.stato) o.selected = true; s.appendChild(o); });
      var n = el("textarea"); n.rows = 3; n.placeholder = "Nota staff (facoltativa)"; n.value = r.notaStaff || "";
      var l1 = el("label", "", "Stato"); l1.appendChild(s); var l2 = el("label", "full", "Nota"); l2.appendChild(n);
      var bs = el("button", "btn", "Salva"); bs.type = "submit"; var out = el("p", "out");
      f.appendChild(l1); f.appendChild(l2); f.appendChild(bs); f.appendChild(out); b.appendChild(f);
      f.addEventListener("submit", function (e) { e.preventDefault(); j("POST", "/biz/" + id + "/status", { stato: s.value, nota: n.value }).then(function (x) { out.textContent = x.ok ? "Salvato." : (x.errore || "Non salvato."); out.className = "out " + (x.ok ? "ok" : "err"); if (x.ok) { bizShow(id); bizList(); } }); });
    }).catch(function () { $("#bizDetail").textContent = "Rete non disponibile. Riprova."; });
  }
  document.querySelectorAll("#bizFilters [data-bz]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); BF = a.getAttribute("data-bz"); document.querySelectorAll("#bizFilters [data-bz]").forEach(function (x) { x.classList.toggle("on", x === a); }); bizList(); });
  });

  /* ---------- schede ---------- */
  function showSec(s) {
    if (s !== "viaggi") s = "route";
    $("#sec-route").hidden = s !== "route";
    $("#sec-viaggi").hidden = s !== "viaggi";
    document.querySelectorAll("#secTabs [data-sec]").forEach(function (a) { var on = a.getAttribute("data-sec") === s; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    try { history.replaceState(null, "", s === "viaggi" ? "#viaggi" : "#route"); } catch (e) {}
    if (s === "viaggi") bizList(); else { list(); ledger(); }
  }
  document.querySelectorAll("#secTabs [data-sec]").forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); showSec(a.getAttribute("data-sec")); }); });
  showSec((location.hash || "").replace("#", "") === "viaggi" ? "viaggi" : "route");
})();
