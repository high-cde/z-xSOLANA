/* OurVelvet Radar 18+ · client · © 2026 ZDOS1.3. Nessun tracciamento; solo API dello stesso sito. */
(function () {
  "use strict";
  var API = "/api/radar18/", QAPI = "/api/ov-agents/quiz/";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function call(base, path, body) {
    var o = { cache: "no-store", credentials: "same-origin" };
    if (body !== undefined) { o.method = "POST"; o.headers = { "Content-Type": "application/json" }; o.body = JSON.stringify(body); }
    return fetch(base + path, o).then(function (r) { return r.json().catch(function () { return { ok: false, errore: "risposta non valida" }; }).then(function (j) { j._status = r.status; if (j.codice === "age") showGate(); return j; }); });
  }
  var S = { opz: null, me: null, deck: [], cur: null, chatWith: null, poll: null, seed: null };

  /* ---------- gate 18+ ---------- */
  function showGate() { $("#gate").hidden = false; }
  function setupGate() {
    var a = $("#gAdult"), c = $("#gCons"), b = $("#gEnter");
    function upd() { b.disabled = !(a.checked && c.checked); }
    a.onchange = c.onchange = upd;
    b.onclick = function () {
      b.disabled = true;
      call(API, "age", { adult: true, consenso: true }).then(function (j) {
        if (j.ok) { try { localStorage.setItem("ovrAge", "1"); } catch (e) {} $("#gate").hidden = true; init(); } else { $("#gMsg").textContent = j.errore || "Errore"; upd(); }
      });
    };
  }

  /* ---------- tab ---------- */
  function tab(name) {
    $$(".rv-tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === name); });
    $$(".rv-pane").forEach(function (p) { p.hidden = p.id !== "pane-" + name; });
    if (name === "radar") loadDeck(); if (name === "match") loadMatches(); if (name === "profilo") loadProfile();
    if (name !== "match") { clearInterval(S.poll); }
  }

  /* ---------- opzioni / me ---------- */
  function loadOpz() { return S.opz ? Promise.resolve(S.opz) : call(API, "opzioni").then(function (j) { S.opz = j; return j; }); }
  function loadMe() { return call(API, "me").then(function (j) { if (j.ok) S.me = j; return j; }); }
  function chips(box, list, sel, max, single) {
    box.innerHTML = "";
    list.forEach(function (t) {
      var b = document.createElement("button"); b.type = "button"; b.className = "rv-chip"; b.textContent = t; b.setAttribute("aria-pressed", sel.indexOf(t) >= 0 ? "true" : "false");
      b.onclick = function () {
        var i = sel.indexOf(t);
        if (single) { sel.length = 0; sel.push(t); } else if (i >= 0) sel.splice(i, 1); else if (sel.length < max) sel.push(t);
        $$("button", box).forEach(function (x) { x.setAttribute("aria-pressed", sel.indexOf(x.textContent) >= 0 ? "true" : "false"); });
        if (box.onchange) box.onchange();
      };
      box.appendChild(b);
    });
  }

  /* ---------- carte ---------- */
  function avatar(p) { return window.RvAvatar ? window.RvAvatar.svg(p.seed, p.role) : ""; }
  function cardHtml(p) {
    return '<div class="rv-avwrap"><div class="rv-av">' + avatar(p) + '</div><div class="rv-id"><b>@' + esc(p.handle) + '</b><span class="rv-role ' + esc(p.role) + '">' + esc(p.role) + "</span>" +
      '<span class="rv-km">📍 ' + esc(p.area) + (p.km != null ? " · ~" + (p.km <= 5 ? "&lt; 5" : esc(p.km)) + " km" : "") + "</span>" + (p.demo ? '<span class="rv-demo">profilo demo</span>' : "") + "</div></div>" +
      '<p class="rv-bio">' + esc(p.bio || "") + "</p>" +
      '<div class="rv-chips">' + p.interests.map(function (t) { return '<span class="rv-chip">' + esc(t) + "</span>"; }).join("") + "</div>" +
      (p.limits.length ? '<p class="rv-lab">Limiti</p><div class="rv-chips">' + p.limits.map(function (t) { return '<span class="rv-chip lim">' + esc(t) + "</span>"; }).join("") + "</div>" : "") +
      '<p class="rv-safe">Safeword: ROSSO · consenso reciproco, sempre.</p>';
  }

  /* ---------- radar / deck ---------- */
  function loadDeck() {
    var area = $("#fArea").value || "milano", r = $("#fRaggio").value, ruolo = $("#fRuolo").value;
    $("#deck").innerHTML = '<p class="rv-empty">Cerco intorno a te…</p>';
    call(API, "radar?area=" + encodeURIComponent(area) + "&raggio=" + encodeURIComponent(r) + (ruolo ? "&ruolo=" + encodeURIComponent(ruolo) : "")).then(function (j) {
      if (!j.ok) { $("#deck").innerHTML = '<p class="rv-empty">' + esc(j.errore || "Errore") + "</p>"; return; }
      S.deck = j.profili; S.canAct = j.haProfilo;
      $("#fAreaRow").hidden = Boolean(j.haProfilo);
      $("#deckNote").textContent = j.haProfilo ? "Distanze calcolate da " + j.da + "." : (j.accesso ? "Crea il tuo profilo per fare swipe." : "Stai solo guardando: accedi e crea un profilo per fare swipe.");
      drawDeck();
    });
  }
  function drawDeck() {
    var box = $("#deck"); box.innerHTML = ""; $("#deckActions").hidden = !S.deck.length;
    if (!S.deck.length) { box.innerHTML = '<div class="rv-empty"><b>🌙</b>Nessun profilo per ora. Allarga il raggio o torna più tardi.</div>'; return; }
    var nx = S.deck[1], tp = S.deck[0];
    if (nx) { var n = document.createElement("div"); n.className = "rv-card next"; n.innerHTML = cardHtml(nx); box.appendChild(n); }
    var c = document.createElement("div"); c.className = "rv-card top"; c.innerHTML = '<span class="stamp l">MI PIACE</span><span class="stamp p">PASSO</span>' + cardHtml(tp); box.appendChild(c);
    S.cur = tp; bindDrag(c);
  }
  function bindDrag(c) {
    var x0 = null, dx = 0, st = $(".stamp.l", c), sp = $(".stamp.p", c);
    c.onpointerdown = function (e) { if (e.target.closest("button")) return; x0 = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.style.transition = "none"; };
    c.onpointermove = function (e) { if (x0 == null) return; dx = e.clientX - x0; c.style.transform = "translateX(" + dx + "px) rotate(" + dx / 22 + "deg)"; st.style.opacity = Math.max(0, Math.min(1, dx / 90)); sp.style.opacity = Math.max(0, Math.min(1, -dx / 90)); };
    c.onpointerup = c.onpointercancel = function () { if (x0 == null) return; x0 = null; c.style.transition = ""; if (dx > 90) act("like"); else if (dx < -90) act("pass"); else { c.style.transform = ""; st.style.opacity = sp.style.opacity = 0; } };
  }
  function act(kind) {
    var p = S.cur; if (!p) return;
    var c = $(".rv-card.top"); if (c) { c.style.transform = "translateX(" + (kind === "like" ? 420 : -420) + "px) rotate(" + (kind === "like" ? 18 : -18) + "deg)"; c.style.opacity = "0"; }
    if (!S.canAct) { toast("Per fare swipe accedi e crea il tuo profilo."); setTimeout(function () { if (c) { c.style.transform = ""; c.style.opacity = ""; } }, 350); tab("profilo"); return; }
    call(API, "swipe", { a: p.handle, azione: kind }).then(function (j) {
      if (j.codice === "login" || j.codice === "profilo") { tab("profilo"); return; }
      if (!j.ok) { toast(j.errore || "Errore"); }
      if (j.demo) toast(j.messaggio, 5200);
      if (j.match) toast("💞 " + j.messaggio, 6000);
      S.deck.shift(); setTimeout(drawDeck, 260);
    });
  }
  function toast(t, ms) { var el = $("#deckNote"); el.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(function () { el.textContent = ""; }, ms || 3800); }
  function report(block) {
    var p = S.cur; if (!p) return; if (!S.canAct) { toast("Accedi e crea un profilo per segnalare o bloccare."); return; }
    if (block) { call(API, "blocca", { a: p.handle }).then(function () { toast("Profilo bloccato."); S.deck.shift(); drawDeck(); }); return; }
    var m = window.prompt("Motivo della segnalazione: minorenne, denaro-o-escort, contatti-esterni, molestia, contenuto-esplicito, falso-profilo, altro", "altro"); if (!m) return;
    call(API, "segnala", { a: p.handle, motivo: m.trim().toLowerCase() }).then(function (j) { toast(j.messaggio || j.errore || "Fatto", 5000); S.deck.shift(); drawDeck(); });
  }

  /* ---------- match e chat ---------- */
  var STATI = { match: "Match", richiesta: "Richiesta inviata", aperta: "Chat aperta", chiusa: "Chiusa" };
  function loadMatches() {
    var box = $("#matchList"); box.innerHTML = '<p class="ova-note">Carico…</p>';
    call(API, "match").then(function (j) {
      if (j.codice === "login" || j.codice === "profilo") { box.innerHTML = '<p class="ova-note">Accedi e crea il tuo profilo per vedere i match.</p>'; return; }
      if (!j.ok) { box.innerHTML = '<p class="ova-note">' + esc(j.errore) + "</p>"; return; }
      if (!j.match.length) { box.innerHTML = '<p class="ova-note">Ancora nessun match: metti qualche ♥ nel Radar.</p>'; return; }
      box.innerHTML = "";
      j.match.forEach(function (m) {
        var d = document.createElement("div"); d.className = "rv-m";
        var stato = m.stato === "richiesta" ? (m.miaRichiesta ? "In attesa che accetti" : "Ti ha chiesto di chattare") : STATI[m.stato];
        d.innerHTML = '<div class="rv-av">' + avatar(m.con) + '</div><div class="rv-mi"><b>@' + esc(m.con.handle) + "</b><small>" + esc(m.con.role) + " · " + esc(m.con.area) + " · " + esc(stato) + '</small></div><div class="rv-ma"></div>';
        var ma = $(".rv-ma", d);
        function B(t, fn, red) { var b = document.createElement("button"); b.type = "button"; b.className = "rv-mini" + (red ? " red" : ""); b.textContent = t; b.onclick = fn; ma.appendChild(b); }
        if (m.stato === "match") B("Chiedi di chattare", function () { call(API, "chat/richiedi", { a: m.con.handle }).then(loadMatches); });
        if (m.stato === "richiesta" && !m.miaRichiesta) { B("Accetta", function () { call(API, "chat/rispondi", { a: m.con.handle, accetta: true }).then(loadMatches); }); B("Rifiuta", function () { call(API, "chat/rispondi", { a: m.con.handle, accetta: false }).then(loadMatches); }, true); }
        if (m.stato === "aperta") B("Apri chat", function () { openChat(m.con.handle); });
        B("🚩", function () { var mt = window.prompt("Motivo: minorenne, denaro-o-escort, contatti-esterni, molestia, contenuto-esplicito, falso-profilo, altro", "altro"); if (mt) call(API, "segnala", { a: m.con.handle, motivo: mt.trim().toLowerCase() }).then(function (r) { window.alert(r.messaggio || r.errore); loadMatches(); }); }, true);
        B("⛔", function () { call(API, "blocca", { a: m.con.handle }).then(loadMatches); }, true);
        box.appendChild(d);
      });
    });
  }
  function openChat(h) { S.chatWith = h; $("#chatBox").hidden = false; $("#chatWho").textContent = "@" + h; refreshChat(); clearInterval(S.poll); S.poll = setInterval(refreshChat, 6000); $("#chatBox").scrollIntoView({ behavior: "smooth" }); }
  function refreshChat() {
    if (!S.chatWith) return;
    call(API, "chat?a=" + encodeURIComponent(S.chatWith)).then(function (j) {
      var log = $("#chatLog");
      if (!j.ok) { log.innerHTML = '<p class="ova-note">' + esc(j.errore) + "</p>"; clearInterval(S.poll); return; }
      log.innerHTML = j.messaggi.length ? j.messaggi.map(function (m) { return '<div class="rv-bub ' + m.da + '">' + esc(m.testo) + "</div>"; }).join("") : '<p class="ova-note">Chat aperta con consenso di entrambi. Dì ciao con garbo.</p>';
      log.scrollTop = log.scrollHeight;
    });
  }
  function setupChat() {
    $("#chatForm").onsubmit = function (e) {
      e.preventDefault(); var t = $("#chatTxt").value.trim(); if (!t || !S.chatWith) return; $("#chatTxt").value = "";
      call(API, "chat/invia", { a: S.chatWith, testo: t }).then(function (j) { if (!j.ok) window.alert(j.errore); if (j.rosso) { $("#chatBox").hidden = true; S.chatWith = null; loadMatches(); } else refreshChat(); });
    };
    $("#chatClose").onclick = function () { if (!S.chatWith) return; call(API, "chat/chiudi", { a: S.chatWith }).then(function () { $("#chatBox").hidden = true; S.chatWith = null; clearInterval(S.poll); loadMatches(); }); };
    $("#chatRosso").onclick = function () { if (!S.chatWith) return; call(API, "chat/invia", { a: S.chatWith, testo: "ROSSO" }).then(function () { $("#chatBox").hidden = true; S.chatWith = null; clearInterval(S.poll); loadMatches(); }); };
  }

  /* ---------- profilo ---------- */
  var firmaLoad = null;
  function mountFirma() {
    var box = $("#firmaBox"); box.innerHTML = "";
    if (!firmaLoad) firmaLoad = fetch("/api/firma/health", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return new Promise(function (ok, ko) {
      if (window.ZDOSFirma) return ok();
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/firma/firma.css"; document.head.appendChild(l);
      var s = document.createElement("script"); s.src = "/firma/firma.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); });
    firmaLoad.then(function () { var slot = document.createElement("div"); box.appendChild(slot); window.ZDOSFirma.mount(slot, function (err) { if (!err) loadProfile(); }); })
      .catch(function () { box.innerHTML = '<p class="ova-note">L’accesso con firma non è disponibile ora.</p>'; });
  }
  var PF = { roles: [], ints: [], lims: [] };
  function loadProfile() {
    loadOpz().then(function () { return loadMe(); }).then(function (j) {
      var logged = j.ok && j.wallet; $("#loginCard").hidden = Boolean(logged); $("#profCard").hidden = !logged;
      if (!logged) { mountFirma(); return; }
      var p = j.profilo;
      PF.roles = p ? [p.role] : []; PF.ints = p ? p.interests.slice() : []; PF.lims = p ? p.limits.slice() : [];
      S.seed = p ? p.seed : rndSeed();
      $("#profTitle").textContent = p ? "Il tuo micro profilo" : "Crea il tuo micro profilo";
      $("#fHandle").value = p ? p.handle : ""; $("#fHandle").readOnly = Boolean(p);
      $("#pBio").value = p ? p.bio : ""; $("#pArea").value = p ? p.city : "milano";
      $("#pDel").hidden = !p;
      chips($("#pRoles"), S.opz.ruoli, PF.roles, 1, true); chips($("#pInt"), S.opz.interessi, PF.ints, 8); chips($("#pLim"), S.opz.limiti, PF.lims, 8);
      $("#pRoles").onchange = prevProf; $("#fHandle").oninput = prevProf; prevProf();
    });
  }
  function rndSeed() { var a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); }
  function prevProf() { var role = PF.roles[0] || "Curious"; $("#pAv").innerHTML = window.RvAvatar.svg(S.seed, role); $("#pHandle").textContent = "@" + ($("#fHandle").value.trim().toLowerCase() || "handle"); $("#pRole").textContent = PF.roles[0] || "Scegli un ruolo"; }
  function saveProfile() {
    var msg = $("#pMsg"); msg.textContent = "Salvo…";
    call(API, "profilo", { handle: $("#fHandle").value, ruolo: PF.roles[0], area: $("#pArea").value, interessi: PF.ints, limiti: PF.lims, bio: $("#pBio").value, seed: S.seed, maggiorenne: $("#cAdult").checked, consenso: $("#cCons").checked }).then(function (j) {
      if (j.ok) { msg.textContent = "Profilo salvato. Ora vai nel Radar!"; S.me = null; setTimeout(function () { tab("radar"); }, 900); } else msg.textContent = j.errore || "Errore";
    });
  }

  /* ---------- quiz 18+ ---------- */
  var QZ = null;
  function qStart() {
    call(QAPI, "start?t=consenso").then(function (j) {
      var box = $("#qBox");
      if (!j.ok) { box.innerHTML = '<p class="ova-note">' + esc(j.errore || "Non disponibile") + "</p>"; return; }
      if (j.chiuso) { box.innerHTML = '<p class="ova-note">' + esc(j.messaggio) + "</p>"; return; }
      QZ = { d: j.domande, i: 0, a: [] }; qShow();
    });
  }
  function qShow() {
    var box = $("#qBox"), d = QZ.d[QZ.i];
    box.innerHTML = '<div class="rv-bar"><span></span></div><p class="ova-note">Domanda ' + (QZ.i + 1) + "/" + QZ.d.length + '</p><p class="rv-q">' + esc(d.text) + "</p>";
    $(".rv-bar span", box).style.width = Math.round(QZ.i / QZ.d.length * 100) + "%";
    d.options.forEach(function (o, k) { var b = document.createElement("button"); b.type = "button"; b.className = "ova-btn rv-qo"; b.textContent = o; b.onclick = function () { QZ.a.push(k); QZ.i++; if (QZ.i < QZ.d.length) qShow(); else qSend(); }; box.appendChild(b); });
  }
  function qSend() {
    call(QAPI, "answer", { t: "consenso", answers: QZ.a }).then(function (j) {
      var box = $("#qBox");
      var h = "<p class=\"rv-q\">" + (j.esito ? "🏆 " : "💪 ") + esc(j.messaggio || j.errore || "") + "</p>" + (j.giuste != null ? "<p class=\"ova-note\">" + j.giuste + " giuste su " + j.su + "</p>" : "");
      if (j.risposte) { h += '<ol class="rv-rev">'; QZ.d.forEach(function (d, i) { var r = j.risposte[i] || {}; var ok = r.tua === r.giusta; h += '<li class="' + (ok ? "ok" : "ko") + '">' + esc(d.text) + "<b>" + (ok ? "✓ " : "✗ ") + esc(d.options[r.giusta]) + "</b></li>"; }); h += "</ol>"; }
      box.innerHTML = h + '<button type="button" class="ova-btn" id="qAgain">Riprova / torna</button>'; $("#qAgain").onclick = function () { box.innerHTML = '<button type="button" class="ova-btn" id="qStart2">Inizia il quiz</button>'; $("#qStart2").onclick = qStart; };
    });
  }

  /* ---------- init ---------- */
  var started = false;
  function init() {
    if (started) return; started = true;
    loadOpz().then(function (o) {
      $("#fRuolo").innerHTML = '<option value="">Tutti</option>' + o.ruoli.map(function (r) { return '<option>' + esc(r) + "</option>"; }).join("");
      var opts = o.aree.map(function (a) { return '<option value="' + esc(a.k) + '">' + esc(a.nome) + "</option>"; }).join("");
      $("#fArea").innerHTML = opts; $("#pArea").innerHTML = opts; $("#fArea").value = "milano"; $("#pArea").value = "milano";
      $$("#fRuolo,#fRaggio,#fArea").forEach(function (s) { s.onchange = loadDeck; });
      return loadMe();
    }).then(function () { tab("radar"); });
  }
  document.addEventListener("DOMContentLoaded", function () {
    setupGate(); setupChat();
    $$(".rv-tabs button").forEach(function (b) { b.onclick = function () { tab(b.dataset.tab); }; });
    $("#bLike").onclick = function () { act("like"); }; $("#bPass").onclick = function () { act("pass"); };
    $("#bRep").onclick = function () { report(false); }; $("#bBlk").onclick = function () { report(true); };
    $("#pRoll").onclick = function () { S.seed = rndSeed(); prevProf(); };
    $("#pSave").onclick = saveProfile;
    $("#pDel").onclick = function () { if (window.confirm("Eliminare profilo, swipe, match e messaggi?")) call(API, "profilo/elimina", {}).then(function () { loadProfile(); }); };
    $("#qStart").onclick = qStart;
    call(API, "me").then(function (j) { if (j.codice === "age" || j._status === 403) showGate(); else if (j.ok) { S.me = j; init(); } });
  });
})();
