/* Premi OurVelvet · pagina (nessuna dipendenza, nessun tracciamento) · © 2026 ZDOS1.3 · P.IVA 11040550961 */
(function () {
  "use strict";
  var T = function (k, d) { try { if (window.ZI18N && ZI18N.t) { var r = ZI18N.t(k); if (r && r !== k) return r; } } catch (e) {} return d; };
  function $(s) { return document.querySelector(s); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (attrs[k] == null || attrs[k] === false) continue; if (k === "text") e.textContent = attrs[k]; else if (k === "class") e.className = attrs[k]; else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k] === true ? "" : attrs[k]); }
    (kids || []).forEach(function (c) { if (c == null) return; e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function api(path, body) {
    var init = { method: body === undefined ? "GET" : "POST", credentials: "same-origin", cache: "no-store", headers: {} };
    if (body !== undefined) { init.body = JSON.stringify(body); init.headers["Content-Type"] = "application/json"; }
    return fetch(path, init).then(function (r) { return r.json().catch(function () { return { ok: false, errore: "risposta non valida" }; }); }, function () { return { ok: false, errore: "rete non raggiungibile, riprova" }; });
  }
  function eur(n) { return Number(n).toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0 }); }
  function day(s) { return s ? new Date(s).toLocaleDateString("it-IT") : ""; }
  var STATO = { in_coda: "in coda", approvato: "approvato, in invio", erogato: "inviato", rifiutato: "rifiutato", annullato: "annullato" };

  // Programmi di terze parti: link ufficiali, controllati il 5 dicembre 2026. Nessun link di affiliazione.
  var TERZI = [
    { n: "Superteam Earn", t: "Solana · bounty e incarichi retribuiti", d: "Si lavora a un incarico (sviluppo, design, contenuti) e, se scelti, si viene pagati dallo sponsor. Chi vince può dover fare KYC.", u: "https://earn.superteam.fun" },
    { n: "Zealy", t: "Quest di community", d: "Le community pubblicano quest; alcune pagano in USDC, altre con ricompense decise dalla community stessa e non garantite da Zealy.", u: "https://zealy.io" },
    { n: "ZDOS app · premi di terze parti", t: "Elenco curato, senza contenuti 18+", d: "Elenco di programmi esterni nell'app ZDOS (Learn & earn, bounty, quest), con avvisi su requisiti e rischi.", u: "https://x-zdos.it/app/#premi" }
  ];
  function terzi() {
    var ul = $("#terziList");
    TERZI.forEach(function (p) {
      ul.appendChild(el("li", null, [el("b", { text: p.n }), el("a", { class: "pm-go", href: p.u, target: "_blank", rel: "noopener noreferrer nofollow", text: "Apri ↗" }), el("small", { text: p.t + " · " + p.d })]));
    });
  }

  var firmaLoad = null;
  function mountFirma(box, cb) {
    box.textContent = "";
    if (!firmaLoad) firmaLoad = fetch("/api/firma/health", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return new Promise(function (ok, ko) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/firma/firma.css"; document.head.appendChild(l);
      var s = document.createElement("script"); s.src = "/firma/firma.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); });
    firmaLoad.then(function () {
      var slot = el("div", {});
      var row = el("div", { class: "pm-row" }); row.appendChild(el("button", { type: "button", class: "pm-btn", "data-zdos-firma": "" }));
      slot.appendChild(row); slot.appendChild(el("div", { "data-firma-wallets": "", class: "pm-wallets" }));
      slot.appendChild(el("p", { class: "fm-status", "data-firma-status": "", role: "status", "aria-live": "polite" }));
      box.appendChild(slot); window.ZDOSFirma.mount(slot, function (err) { if (!err && cb) cb(); }); })
      .catch(function () { box.appendChild(el("p", { class: "pm-note", text: "L'accesso con firma non è disponibile ora." })); });
  }

  var S = null, ME = null, picked = null;
  function renderStatus() {
    $("#stProg").textContent = S.programma === "attivo" ? T("premi.st.attivo", "ATTIVO") : T("premi.st.preview", "ANTEPRIMA");
    $("#stErog").textContent = S.programma === "attivo" ? "" : T("premi.st.nessuno", "nessun premio ancora erogato");
    $("#stBudget").textContent = S.programma === "attivo" ? eur(S.budget.residuo_eur) + " / " + eur(S.budget.mensile_eur) : "da attivare · " + eur(S.budget.mensile_eur) + " previsti";
    $("#stTetto").textContent = eur(S.tetto_utente_mensile_eur);
    $("#stAttesa").textContent = S.attesa_ore + " h";
  }
  function renderPremi() {
    var ul = $("#premList"); ul.textContent = "";
    $("#premEmpty").hidden = !!(S.premi && S.premi.length);
    (S.premi || []).forEach(function (p) {
      var disp = ME && ME.autenticato ? ME.saldo.disponibili : 0;
      var pct = Math.max(0, Math.min(100, Math.round((disp / p.punti) * 100)));
      var can = p.attivo && ME && ME.autenticato && disp >= p.punti && ME.anzianita_ok && !openReq();
      var li = el("li", { class: p.attivo ? "" : "off" }, [
        el("b", { text: p.titolo + " · " + eur(p.valore_eur) }),
        el("span", { class: "pm-cost", text: p.punti + " punti" }),
        el("small", { text: p.attivo ? p.nota : "In valutazione · " + p.nota })
      ]);
      if (p.attivo) {
        var bar = el("div", { class: "pm-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(p.punti), "aria-valuenow": String(Math.min(disp, p.punti)) }, [el("i")]);
        bar.firstChild.style.width = pct + "%";
        li.appendChild(bar);
        var why = !ME || !ME.autenticato ? "Accedi per vedere i tuoi punti" : disp < p.punti ? "Ti mancano " + (p.punti - disp) + " punti" : !ME.anzianita_ok ? "Serve più anzianità (" + S.anzianita_giorni + " giorni dalla prima attività)" : openReq() ? "Hai già una richiesta aperta" : "Puoi richiederlo";
        var btn = el("button", { type: "button", class: "pm-btn", text: "Richiedi", onclick: function () { openForm(p); } });
        if (!can) btn.disabled = true;
        li.appendChild(el("div", { class: "pm-act" }, [el("small", { text: why }), btn]));
      }
      ul.appendChild(li);
    });
  }
  function openReq() { return ME && ME.autenticato && (ME.richieste || []).some(function (r) { return r.stato === "in_coda" || r.stato === "approvato"; }); }
  function renderMe() {
    var box = $("#meBox");
    if (!ME || !ME.autenticato) { box.hidden = true; $("#login").hidden = false; $("#storicoSec").hidden = true; mountFirma($("#firmaBox"), load); return; }
    $("#login").hidden = true; box.hidden = false;
    $("#who").textContent = ME.wallet;
    $("#meDisp").textContent = ME.saldo.disponibili;
    $("#meAnz").textContent = ME.saldo.prima_attivita ? (ME.anzianita_ok ? "anzianità ok" : "anzianità: in corso") : "nessuna attività verificata ancora";
    var ul = $("#storico"); ul.textContent = "";
    (ME.richieste || []).forEach(function (r) {
      var kids = [el("b", { text: r.premio.replace(/-/g, " ") + " · " + eur(r.valore_eur) }), el("small", { text: day(r.creato_il) + " · " + r.punti + " punti" + (r.demo ? " · anteprima, nessun invio" : "") + (r.nota ? " · " + r.nota : "") })];
      var right = el("span", { class: "pm-st", text: STATO[r.stato] || r.stato });
      if (r.stato === "in_coda") right = el("span", null, [right, " ", el("button", { type: "button", class: "pm-btn alt", text: "Annulla", onclick: function () { api("/api/premi/annulla", { id: r.id }).then(load); } })]);
      ul.appendChild(el("li", null, [kids[0], right, kids[1]]));
    });
    $("#storicoSec").hidden = !(ME.richieste || []).length;
  }
  function openForm(p) {
    picked = p; var f = $("#claimForm"); f.hidden = false;
    $("#claimTitle").textContent = p.titolo + " · " + eur(p.valore_eur) + " (" + p.punti + " punti)";
    $("#claimMsg").textContent = ""; $("#claimMsg").className = "pm-msg";
    $("#claimEmail").focus();
  }
  function bind() {
    $("#claimNo").addEventListener("click", function () { $("#claimForm").hidden = true; picked = null; });
    $("#claimForm").addEventListener("submit", function (ev) {
      ev.preventDefault(); if (!picked) return;
      var msg = $("#claimMsg"), go = $("#claimGo"); go.disabled = true; msg.className = "pm-msg"; msg.textContent = "…";
      api("/api/premi/richiedi", { premio: picked.id, email: $("#claimEmail").value, maggiorenne: $("#claimAge").checked, regole: $("#claimRules").checked }).then(function (r) {
        go.disabled = false;
        if (!r.ok) { msg.className = "pm-msg err"; msg.textContent = r.errore || "Richiesta non riuscita"; return; }
        msg.className = "pm-msg ok"; msg.textContent = r.messaggio || "Richiesta registrata.";
        $("#claimEmail").value = ""; $("#claimAge").checked = false; $("#claimRules").checked = false;
        setTimeout(function () { $("#claimForm").hidden = true; load(); }, 1800);
      });
    });
  }
  function load() {
    return Promise.all([api("/api/premi/stato"), api("/api/premi/me")]).then(function (a) {
      if (!a[0].ok) { $("#premEmpty").hidden = false; return; }
      S = a[0]; ME = a[1].ok ? a[1] : null;
      renderStatus(); renderMe(); renderPremi();
    });
  }
  document.addEventListener("zdos-firma-login", load);
  terzi(); bind(); load();
})();
