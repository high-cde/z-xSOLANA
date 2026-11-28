/* OV Agents · i personaggi IA di Velvet Pay e ZDOS + missioni "punti merito" · © 2026 ZDOS1.3 (P.IVA 11040550961)
   Si apre solo quando tocchi un personaggio. Punti merito, non token. Safeword ROSSO. */
(function () {
  "use strict";
  if (window.__ovAgents) return; window.__ovAgents = 1;
  var API = "/api/ov-agents/";
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var AV = {
    paddle: '<svg viewBox="0 0 64 64"><rect x="27" y="40" width="10" height="19" rx="4" fill="#be123c" stroke="#0f0409" stroke-width="3"/><rect x="17" y="8" width="30" height="35" rx="9" fill="#e11d5a" stroke="#0f0409" stroke-width="3"/><circle cx="27" cy="23" r="2.3" fill="#0f0409"/><circle cx="37" cy="23" r="2.3" fill="#0f0409"/><path d="M27 29 Q32 34 37 29" fill="none" stroke="#0f0409" stroke-width="2.5" stroke-linecap="round"/><circle cx="23" cy="27" r="2.2" fill="#ff9cc2"/><circle cx="41" cy="27" r="2.2" fill="#ff9cc2"/></svg>',
    wand: '<svg viewBox="0 0 64 64"><rect x="27" y="29" width="10" height="28" rx="5" fill="#f472b6" stroke="#0f0409" stroke-width="3"/><circle cx="32" cy="20" r="14" fill="#ff9cc2" stroke="#0f0409" stroke-width="3"/><circle cx="27" cy="18" r="2.2" fill="#0f0409"/><circle cx="37" cy="18" r="2.2" fill="#0f0409"/><path d="M28 24 Q32 28 36 24" fill="none" stroke="#0f0409" stroke-width="2.4" stroke-linecap="round"/><path d="M12 14 L8 11 M52 14 L56 11" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/></svg>',
    whip: '<svg viewBox="0 0 64 64"><rect x="13" y="42" width="10" height="16" rx="4" transform="rotate(-25 18 50)" fill="#a855f7" stroke="#0f0409" stroke-width="3"/><path d="M21 43 C28 18, 48 10, 54 22 C58 31, 44 38, 36 31" fill="none" stroke="#e11d5a" stroke-width="4" stroke-linecap="round"/><circle cx="44" cy="21" r="9" fill="#fde047" stroke="#0f0409" stroke-width="2.6"/><circle cx="41" cy="20" r="1.8" fill="#0f0409"/><circle cx="47" cy="20" r="1.8" fill="#0f0409"/><path d="M41 24 Q44 27 47 24" fill="none" stroke="#0f0409" stroke-width="2" stroke-linecap="round"/></svg>',
    cuffs: '<svg viewBox="0 0 64 64"><path d="M26 36 L38 30" stroke="#fde047" stroke-width="3.5" stroke-dasharray="3 2"/><circle cx="20" cy="39" r="12" fill="#fb923c" stroke="#0f0409" stroke-width="3"/><circle cx="20" cy="39" r="5" fill="#240c18" stroke="#0f0409" stroke-width="2.5"/><circle cx="44" cy="26" r="12" fill="#a855f7" stroke="#0f0409" stroke-width="3"/><circle cx="44" cy="26" r="5" fill="#240c18" stroke="#0f0409" stroke-width="2.5"/><circle cx="17" cy="32" r="1.5" fill="#0f0409"/><circle cx="23" cy="32" r="1.5" fill="#0f0409"/><circle cx="41" cy="19" r="1.5" fill="#0f0409"/><circle cx="47" cy="19" r="1.5" fill="#0f0409"/></svg>',
    zdos: '<svg viewBox="0 0 64 64"><line x1="32" y1="4" x2="32" y2="11" stroke="#f5c36c" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="4" r="2.6" fill="#fb7185"/><rect x="13" y="11" width="38" height="27" rx="10" fill="#2a0c1a" stroke="#f5c36c" stroke-width="2.6"/><rect x="18" y="18" width="28" height="11" rx="5.5" fill="#12050c"/><circle cx="26" cy="23.5" r="3" fill="#67e8f9"/><circle cx="38" cy="23.5" r="3" fill="#67e8f9"/><rect x="18" y="40" width="28" height="20" rx="8" fill="#2a0c1a" stroke="#f5c36c" stroke-width="2.4"/><circle cx="32" cy="50" r="6.5" fill="#f5c36c"/><path d="M29 47h6l-6 6h6" fill="none" stroke="#2a0c1a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    ov: '<svg viewBox="0 0 64 64"><defs><radialGradient id="ovaOrb" cx=".32" cy=".28" r=".85"><stop offset="0" stop-color="#fb7185"/><stop offset=".62" stop-color="#be123c"/><stop offset="1" stop-color="#4c0519"/></radialGradient></defs><circle cx="32" cy="25" r="19" fill="url(#ovaOrb)" stroke="#f5c36c" stroke-width="2"/><rect x="19" y="19" width="26" height="10" rx="5" fill="#1a0610"/><circle cx="26" cy="24" r="2.6" fill="#fda4af"/><circle cx="38" cy="24" r="2.6" fill="#fda4af"/><circle cx="51" cy="12" r="3.2" fill="#fb7185"/><path d="M22 46 Q32 54 42 46 L40 60 H24 Z" fill="#9f1239" stroke="#f5c36c" stroke-width="2"/><path d="M32 50.5c-1.6-1.6-4-.2-2.6 1.8L32 55l2.6-2.7c1.4-2-1-3.4-2.6-1.8z" fill="#f5c36c"/></svg>'
  };
  var CH = {
    paddle: { name: "Mr. Paddle", role: "Guardiano del saldo", hi: "Eccomi, sono il guardiano del saldo. Chiedimi di saldi, HOLD o come leggere un wallet: solo lettura, prometto.", tips: ["Come leggo i miei saldi?", "Cosa vuol dire HOLD?"], act: "Leggi i miei saldi" },
    wand: { name: "Miss Wand", role: "Sentinella della rete", hi: "Buone vibrazioni! Ti racconto come sta la rete e cosa dice K.I.R.A. sui token.", tips: ["Cos'è K.I.R.A.?", "Cos'è il vBLOCKCHAIN?"], act: "Controlla la rete" },
    whip: { name: "Lady Whip", role: "Cassiera del wallet", hi: "In riga! Ti aiuto con Phantom e la sicurezza del wallet. La seed phrase? Non la voglio, né io né nessuno.", tips: ["Come collego Phantom?", "Come riconosco una truffa?"], act: "Connetti Phantom" },
    cuffs: { name: "Twin Cuffs", role: "Notaio delle firme", hi: "Noi due verifichiamo le firme. Chiedici la differenza tra firmare un messaggio e una transazione.", tips: ["Firmare l'accesso muove fondi?", "Come uso /verifica/?"], act: "Verifica signature" },
    zdos: { name: "Robottino ZDOS", role: "Guida di ZDOS", hi: "Bip! Sono la guida di ZDOS: ti porto dove serve, dalla DeFi alla verifica delle firme.", tips: ["Da dove comincio?", "Come funziona il gioco?"] },
    ov: { name: "Robottino OV", role: "Anima della community", hi: "Ciao! Sono il cuore della community OurVelvet. Ti va un indizio per l'indovinello di oggi?", tips: ["Dammi un indizio", "Come entro nella community?"] }
  };
  var page = document.querySelector(".toys-stage") ? "pay" : document.getElementById("zdosDuo") ? "home" : document.getElementById("ovGame") ? "gioco" : "altro";
  var me = null, cur = null, logs = {}, sheet, els = {};

  function h(t, c, html) { var e = document.createElement(t); if (c) e.className = c; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function api(path, body) {
    return fetch(API + path, body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.json(); });
  }
  function css() {
    if (document.getElementById("ovaCss")) return;
    var l = document.createElement("link"); l.id = "ovaCss"; l.rel = "stylesheet"; l.href = "/ov-agents/ov-agents.css?v=3"; document.head.appendChild(l);
  }

  function build() {
    if (sheet) return;
    css();
    sheet = h("div", "ova-sheet"); sheet.hidden = true; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "false"); sheet.setAttribute("aria-labelledby", "ovaName");
    sheet.innerHTML =
      '<div class="ova-grip" aria-hidden="true"></div>' +
      '<div class="ova-head"><span class="ova-av" id="ovaAv"></span><div class="ova-who"><b id="ovaName"></b><span id="ovaRole"></span></div>' +
      '<button type="button" class="ova-rosso" id="ovaRosso" title="Safeword: ferma e azzera la conversazione">ROSSO</button>' +
      '<button type="button" class="ova-x" id="ovaClose" aria-label="Chiudi">×</button></div>' +
      '<div class="ova-tabs" role="tablist"><button type="button" role="tab" class="on" data-tab="chat">Chat</button><button type="button" role="tab" data-tab="mis">Missioni <span class="ova-pts" id="ovaPts"></span></button></div>' +
      '<div class="ova-body" id="ovaChat"><div class="ova-log" id="ovaLog" aria-live="polite"></div><div class="ova-tips" id="ovaTips"></div>' +
      '<form class="ova-form" id="ovaForm" autocomplete="off"><input id="ovaIn" maxlength="400" placeholder="Scrivi un messaggio…" aria-label="Messaggio"><button type="submit" id="ovaSend">Invia</button></form>' +
      '<p class="ova-note" id="ovaNote">18+ · risposte generate da IA · ROSSO ferma tutto · mai seed phrase o chiavi in chat</p></div>' +
      '<div class="ova-body" id="ovaMis" hidden></div>';
    document.body.appendChild(sheet);
    ["Av", "Name", "Role", "Rosso", "Close", "Log", "Tips", "Form", "In", "Send", "Note", "Chat", "Mis", "Pts"].forEach(function (k) { els[k] = document.getElementById("ova" + k); });
    els.Close.onclick = close;
    els.Rosso.onclick = function () { rosso(); };
    els.Form.onsubmit = function (e) { e.preventDefault(); sendMsg(els.In.value); };
    sheet.querySelectorAll(".ova-tabs button").forEach(function (b) { b.onclick = function () { tab(b.getAttribute("data-tab")); }; });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) close(); });
  }
  function tab(t) {
    sheet.querySelectorAll(".ova-tabs button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === t); b.setAttribute("aria-selected", b.getAttribute("data-tab") === t ? "true" : "false"); });
    els.Chat.hidden = t !== "chat"; els.Mis.hidden = t !== "mis";
    if (t === "mis") renderMissions();
  }
  function add(role, text, extra) {
    var m = h("div", "ova-m ova-" + role + (extra ? " " + extra : ""));
    m.textContent = text; els.Log.appendChild(m); els.Log.scrollTop = els.Log.scrollHeight;
    (logs[cur] = logs[cur] || []).push({ role: role, text: text, extra: extra || "" });
    return m;
  }
  function open(id, opts) {
    build(); var c = CH[id]; if (!c) return;
    cur = id;
    els.Av.innerHTML = AV[id]; els.Name.textContent = c.name; els.Role.textContent = c.role;
    els.Log.innerHTML = "";
    (logs[id] || []).forEach(function (m) { var e = h("div", "ova-m ova-" + m.role + (m.extra ? " " + m.extra : "")); e.textContent = m.text; els.Log.appendChild(e); });
    if (!(logs[id] || []).length) add("bot", c.hi);
    els.Tips.innerHTML = "";
    c.tips.forEach(function (t) { var b = h("button", "ova-chip"); b.type = "button"; b.textContent = t; b.onclick = function () { sendMsg(t); }; els.Tips.appendChild(b); });
    if (c.act && page === "pay") { var a = h("button", "ova-chip ova-act"); a.type = "button"; a.textContent = "⚡ " + c.act; a.onclick = function () { runAct(c.act); }; els.Tips.appendChild(a); }
    sheet.hidden = false; void sheet.offsetWidth; sheet.classList.add("up");
    tab(opts && opts.tab || "chat");
    refreshMe();
    if (!(opts && opts.tab === "mis") && matchMedia("(min-width:700px)").matches) setTimeout(function () { els.In.focus(); }, 50);
  }
  function close() { if (!sheet) return; sheet.classList.remove("up"); setTimeout(function () { sheet.hidden = true; }, reduce ? 0 : 220); }
  function runAct(label) {
    close();
    var btns = document.querySelectorAll(".pl-actions button");
    for (var i = 0; i < btns.length; i++) if (btns[i].textContent.trim() === label) { btns[i].click(); btns[i].scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" }); return; }
  }
  var busy = false;
  function sendMsg(text) {
    text = String(text || "").trim(); if (!text || busy) return;
    els.In.value = ""; add("me", text);
    var wait = add("bot", "…", "ova-wait"); busy = true; els.Send.disabled = true;
    api("chat", { character: cur, text: text, page: page }).then(function (j) {
      wait.remove(); logs[cur].splice(logs[cur].length - 1, 1);
      if (!j || !j.ok) { add("bot", (j && j.errore) || "Non riesco a rispondere ora.", "ova-soft"); return; }
      if (j.resting) add("sys", "💤 I personaggi riposano: l’IA ha finito il budget per ora. Risposta di riserva, riprova più tardi.");
      add("bot", j.text, j.rosso ? "ova-stop" : j.resting ? "ova-soft" : j.model === "guardrail" ? "ova-guard" : "");
      if (j.rosso) { logs[cur] = logs[cur].slice(-1); }
      if (typeof j.left === "number") els.Note.textContent = "18+ · IA · ROSSO ferma tutto · mai seed phrase in chat · messaggi rimasti oggi: " + j.left;
    }).catch(function () { wait.remove(); add("bot", "Connessione persa: riprova tra poco.", "ova-soft"); })
      .then(function () { busy = false; els.Send.disabled = false; });
  }
  function rosso() {
    api("rosso", { character: cur }).catch(function () {});
    logs[cur] = [];
    els.Log.innerHTML = "";
    add("bot", "ROSSO: tutto fermo e conversazione azzerata. Nessun problema, quando vuoi si riparte.", "ova-stop");
  }

  /* ---------- missioni ---------- */
  function refreshMe() {
    return api("me").then(function (j) { if (j && j.ok) { me = j; if (els.Pts) els.Pts.textContent = j.oggi + "/" + j.tettoGiorno; } return j; }).catch(function () { return null; });
  }
  function renderMissions(only, target) {
    var box = target || els.Mis; box.innerHTML = '<p class="ova-note">Carico le missioni…</p>';
    refreshMe().then(function (j) {
      if (!j) { box.innerHTML = '<p class="ova-note">Missioni non disponibili ora.</p>'; return; }
      box.innerHTML = "";
      var top = h("div", "ova-score");
      top.innerHTML = "<b>" + j.oggi + "</b> oggi (tetto " + j.tettoGiorno + ") · <b>" + j.totale + "</b> in totale" +
        '<span class="ova-badge">punti merito, non sono token</span>' +
        (j.wallet ? '<span class="ova-w">wallet ' + esc(j.wallet) + "</span>" : '<span class="ova-w">sessione anonima: accedi con il wallet per la classifica</span>');
      box.appendChild(top);
      var list = j.missions.filter(function (m) { return only === "all" || m.who === cur || (cur === "zdos" && m.id === "checkin"); });
      if (only !== "all" && !list.length) list = j.missions;
      list.forEach(function (m) { box.appendChild(missionCard(m)); });
      var more = h("a", "ova-more", "Tutte le missioni e la classifica →"); more.href = "/gioco/"; box.appendChild(more);
    });
  }
  function result(card, j) {
    var r = card.querySelector(".ova-res") || card.appendChild(h("p", "ova-res"));
    r.textContent = j.messaggio || j.errore || "";
    r.className = "ova-res " + (j.esito ? "ok" : "ko");
    if (j.esito) { card.classList.add("done"); if (!reduce) burst(card); }
    var sc = card.parentNode && card.parentNode.querySelector(".ova-score b"); if (sc && typeof j.oggi === "number") { sc.textContent = j.oggi; var bs = card.parentNode.querySelectorAll(".ova-score b"); if (bs[1] && typeof j.totale === "number") bs[1].textContent = j.totale; }
    if (els.Pts && typeof j.oggi === "number") els.Pts.textContent = j.oggi + "/" + (me ? me.tettoGiorno : 60);
    document.dispatchEvent(new CustomEvent("ova-points", { detail: j }));
  }
  function burst(card) { for (var k = 0; k < 5; k++) { var s = h("span", "ova-spark", ["♥", "✦", "★", "♥", "✦"][k]); s.style.left = 20 + k * 15 + "%"; s.style.animationDelay = k * 0.06 + "s"; card.appendChild(s); setTimeout(function (x) { return function () { x.remove(); }; }(s), 1300); } }
  function go(card, body, btn) { if (btn) btn.disabled = true; api("mission", body).then(function (j) { result(card, j); if (j.missions) { var m = j.missions.find(function (x) { return x.id === body.id; }); if (m && !m.done && (m.attemptsLeft == null || m.attemptsLeft > 0)) setTimeout(function () { var n = missionCard(m); card.replaceWith(n); n.appendChild(card.querySelector(".ova-res")); }, 1400); } }).catch(function () { result(card, { esito: false, messaggio: "Errore di rete, riprova." }); if (btn) btn.disabled = false; }); }
  function missionCard(m) {
    var c = h("div", "ova-mc" + (m.done ? " done" : ""));
    c.innerHTML = '<div class="ova-mh"><span class="ova-mav">' + AV[m.who] + '</span><div><b>' + esc(m.title) + '</b><small>' + esc(m.name) + " · +" + m.pts + (m.daily ? " al giorno" : " una volta") + (m.attemptsLeft != null && !m.done ? " · tentativi " + m.attemptsLeft : "") + '</small></div><span class="ova-tick">' + (m.done ? "✓" : "") + "</span></div><p>" + esc(m.desc) + "</p>";
    if (m.done) return c;
    if (m.attemptsLeft === 0) { c.appendChild(h("p", "ova-res ko", "Tentativi finiti per oggi.")); return c; }
    if (m.id === "checkin") { var b = h("button", "ova-btn", "Fai check-in"); b.type = "button"; b.onclick = function () { go(c, { id: "checkin" }, b); }; c.appendChild(b); }
    else if (m.questions) {
      var f = h("form", "ova-quiz");
      m.questions.forEach(function (q, i) {
        var fs = h("fieldset"); fs.innerHTML = "<legend>" + (i + 1) + ". " + esc(q.text) + "</legend>";
        q.options.forEach(function (o, k) { var lb = h("label"); lb.innerHTML = '<input type="radio" name="q' + i + '" value="' + k + '"> ' + esc(o); fs.appendChild(lb); });
        f.appendChild(fs);
      });
      var sb = h("button", "ova-btn", "Consegna"); sb.type = "submit"; f.appendChild(sb);
      f.onsubmit = function (e) { e.preventDefault(); var a = m.questions.map(function (q, i) { var x = f.querySelector('input[name="q' + i + '"]:checked'); return x ? Number(x.value) : -1; }); if (a.indexOf(-1) >= 0) { result(c, { esito: false, messaggio: "Rispondi a tutte e tre le domande." }); return; } go(c, { id: m.id, answers: a }, sb); };
      c.appendChild(f);
    } else if (m.id === "notaio" && m.candidates) {
      var g = h("div", "ova-sigs");
      m.candidates.forEach(function (s, k) {
        var d = h("label", "ova-sig"); d.innerHTML = '<input type="radio" name="sig" value="' + k + '"> <b>Firma ' + (k + 1) + "</b><code>messaggio: " + esc(s.message) + "</code><code>indirizzo: " + esc(s.address) + "</code><code>firma: " + esc(s.signature.slice(0, 22)) + "…</code>";
        var cp = h("button", "ova-mini", "Copia per /verifica/"); cp.type = "button";
        cp.onclick = function (e) { e.preventDefault(); var t = "Messaggio:\n" + s.message + "\nIndirizzo:\n" + s.address + "\nFirma:\n" + s.signature; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { cp.textContent = "Copiato ✓"; }, function () { prompt("Copia questi dati", t); }); };
        d.appendChild(cp); g.appendChild(d);
      });
      c.appendChild(g);
      c.appendChild(h("p", "ova-hint", 'Suggerimento: incolla messaggio, indirizzo e firma in <a href="/verifica/" target="_blank" rel="noopener">/verifica/</a> e guarda quale risulta valida. Un solo tentativo al giorno.'));
      var nb = h("button", "ova-btn", "È questa"); nb.type = "button";
      nb.onclick = function () { var x = g.querySelector("input:checked"); if (!x) { result(c, { esito: false, messaggio: "Scegli una firma." }); return; } go(c, { id: "notaio", choice: Number(x.value) }, nb); };
      c.appendChild(nb);
    } else if (m.id === "enigma" && m.riddle) {
      c.appendChild(h("blockquote", "ova-riddle", esc(m.riddle)));
      var ef = h("form", "ova-form"); ef.innerHTML = '<input maxlength="60" placeholder="La tua risposta" aria-label="Risposta"><button type="submit">Prova</button>';
      ef.onsubmit = function (e) { e.preventDefault(); var v = ef.querySelector("input").value.trim(); if (v) go(c, { id: "enigma", answer: v }, ef.querySelector("button")); };
      c.appendChild(ef);
    } else if (m.id === "firma") {
      if (me && me.wallet) { var fb = h("button", "ova-btn", "Riscatta +" + m.pts); fb.type = "button"; fb.onclick = function () { go(c, { id: "firma" }, fb); }; c.appendChild(fb); }
      else { var box = h("div", "ova-firma"); c.appendChild(box); mountFirma(box, function () { refreshMe().then(function () { go(c, { id: "firma" }); }); }); }
    }
    return c;
  }
  var firmaLoad = null;
  function mountFirma(box, done) {
    box.innerHTML = '<p class="ova-hint">Accesso con firma del wallet: non è una transazione, non muove fondi.</p>';
    if (!firmaLoad) firmaLoad = fetch("/api/firma/health", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return new Promise(function (ok, ko) {
      if (window.ZDOSFirma) return ok();
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/firma/firma.css"; document.head.appendChild(l);
      var s = document.createElement("script"); s.src = "/firma/firma.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s);
    }); });
    firmaLoad.then(function () {
      var slot = h("div"); box.appendChild(slot);
      window.ZDOSFirma.mount(slot, function (err) { if (!err) done(); });
    }).catch(function () { box.innerHTML = '<p class="ova-hint">Su questo sito l’accesso con firma non è disponibile: apri <a href="https://x-zdos.it/gioco/">x-zdos.it/gioco/</a>.</p>'; });
  }

  /* ---------- aggancio ai personaggi ---------- */
  function hookPay() {
    var stage = document.querySelector(".toys-stage"); if (!stage) return;
    var ids = ["paddle", "wand", "whip", "cuffs"];
    stage.querySelectorAll(".toy-card").forEach(function (c, i) {
      c.addEventListener("click", function () { setTimeout(function () { open(ids[i]); }, reduce ? 0 : 260); });
      c.addEventListener("keydown", function (e) { if (e.key === "Enter") setTimeout(function () { open(ids[i]); }, 0); });
    });
    var hint = h("p", "ova-hint ova-stagehint", "💬 Tocca un personaggio per parlarci davvero (IA) e fare le sue missioni: punti merito, non token.");
    stage.parentNode.insertBefore(hint, stage);
  }
  function hookHome() {
    var duo = document.getElementById("zdosDuo"); if (!duo) return;
    duo.setAttribute("aria-label", "Robottini ZDOS e OV. Tocca il robottino di sinistra per parlare con ZDOS, quello di destra per OV.");
    duo.addEventListener("click", function (e) {
      var r = duo.getBoundingClientRect(); var x = (e.clientX || (r.left + r.width / 2)) - r.left;
      var id = e.detail === 0 ? "zdos" : (x < r.width / 2 ? "zdos" : "ov");
      setTimeout(function () { open(id); }, reduce ? 0 : 450);
    });
    var hint = h("p", "ova-hint ova-duohint", "💬 Tocca un robottino per parlarci · <a href=\"/gioco/\">missioni e punti merito</a>");
    duo.parentNode.appendChild(hint);
  }
  window.OVAgents = { open: open, missions: function (id) { open(id || "zdos", { tab: "mis" }); }, api: api, AV: AV, CH: CH, renderAll: function (box) { renderMissions("all", box); } };
  function init() { css(); hookPay(); hookHome(); document.dispatchEvent(new Event("ova-ready")); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
