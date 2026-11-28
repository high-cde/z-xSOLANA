/* ZDOS app · aggiunte: quiz a temi e micro profilo (robottini e creature) · © 2026 ZDOS1.3
   Non modifica app.js: usa le sezioni e le classi già presenti. Nessun dato personale lasciato sul server per il profilo. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(t) { var el = $("#toast"); if (!el) return; el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("on"); }, 2600); }
  function api(url, opt) { return fetch(url, Object.assign({ cache: "no-store", credentials: "same-origin" }, opt || {})).then(function (r) { return r.json().then(function (j) { if (!r.ok || j.ok === false) throw new Error(j.errore || ("HTTP " + r.status)); return j; }); }); }

  /* ================= avatar: robottini e creature ================= */
  function hash(str) { var h = 1779033703 ^ str.length; for (var i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; } return function () { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0; }; }
  function rngFrom(seed) { var s = hash(String(seed))(); return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  var PAL = [["#e11d5a", "#ff9cc2"], ["#a855f7", "#d8b4fe"], ["#0891b2", "#67e8f9"], ["#f59e0b", "#fde68a"], ["#ea580c", "#fdba74"], ["#10b981", "#a7f3d0"], ["#3b82f6", "#bfdbfe"], ["#ec4899", "#fbcfe8"]];
  var INK = "#0f0409", GOLD = "#f5c36c";
  var KINDS = ["robot", "gatto", "orso", "coniglio", "alieno", "blob"];
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  function avatarSvg(seed) {
    var r = rngFrom(seed), pal = pick(r, PAL), kind = pick(r, KINDS), c1 = pal[0], c2 = pal[1];
    var back = "", head = "", face = "", acc = "";
    var sw = 'stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"';
    if (kind === "robot") {
      back = '<line x1="32" y1="4" x2="32" y2="12" stroke="' + GOLD + '" stroke-width="2.6" stroke-linecap="round"/><circle cx="32" cy="4" r="3" fill="' + c2 + '" ' + sw + '/>';
      head = '<rect x="10" y="12" width="44" height="40" rx="12" fill="' + c1 + '" ' + sw + '/><rect x="15" y="21" width="34" height="15" rx="7.5" fill="' + INK + '"/>';
      face = '<g class="pf-eyes"><circle cx="25" cy="28.5" r="3.4" fill="#67e8f9"/><circle cx="39" cy="28.5" r="3.4" fill="#67e8f9"/></g><path d="M25 43 Q32 48 39 43" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/>';
    } else if (kind === "gatto") {
      back = '<path d="M13 22 L15 6 L27 15 Z" fill="' + c1 + '" ' + sw + '/><path d="M51 22 L49 6 L37 15 Z" fill="' + c1 + '" ' + sw + '/><path d="M17 17 L18 11 L23 15 Z" fill="' + c2 + '"/><path d="M47 17 L46 11 L41 15 Z" fill="' + c2 + '"/>';
      head = '<ellipse cx="32" cy="35" rx="23" ry="19" fill="' + c1 + '" ' + sw + '/><ellipse cx="32" cy="42" rx="12" ry="8" fill="' + c2 + '"/>';
      face = '<g class="pf-eyes"><ellipse cx="23.5" cy="31" rx="3" ry="3.6" fill="' + INK + '"/><ellipse cx="40.5" cy="31" rx="3" ry="3.6" fill="' + INK + '"/></g><path d="M30 38 L34 38 L32 41 Z" fill="' + INK + '"/><path d="M32 41 Q29 45 26 43 M32 41 Q35 45 38 43" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/><path d="M8 36 H16 M8 41 L16 40 M56 36 H48 M56 41 L48 40" stroke="' + INK + '" stroke-width="1.8" stroke-linecap="round"/>';
    } else if (kind === "orso") {
      back = '<circle cx="15" cy="14" r="8" fill="' + c1 + '" ' + sw + '/><circle cx="49" cy="14" r="8" fill="' + c1 + '" ' + sw + '/><circle cx="15" cy="14" r="3.6" fill="' + c2 + '"/><circle cx="49" cy="14" r="3.6" fill="' + c2 + '"/>';
      head = '<circle cx="32" cy="35" r="23" fill="' + c1 + '" ' + sw + '/><ellipse cx="32" cy="42" rx="11" ry="8.5" fill="' + c2 + '"/>';
      face = '<g class="pf-eyes"><circle cx="23.5" cy="30" r="3" fill="' + INK + '"/><circle cx="40.5" cy="30" r="3" fill="' + INK + '"/></g><ellipse cx="32" cy="39.5" rx="3.4" ry="2.5" fill="' + INK + '"/><path d="M32 42 V44 Q29 47 26.5 45 M32 44 Q35 47 37.5 45" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linecap="round"/>';
    } else if (kind === "coniglio") {
      back = '<rect x="17" y="1" width="10" height="26" rx="5" fill="' + c1 + '" ' + sw + '/><rect x="37" y="1" width="10" height="26" rx="5" fill="' + c1 + '" ' + sw + '/><rect x="20" y="5" width="4" height="16" rx="2" fill="' + c2 + '"/><rect x="40" y="5" width="4" height="16" rx="2" fill="' + c2 + '"/>';
      head = '<ellipse cx="32" cy="38" rx="22" ry="18" fill="' + c1 + '" ' + sw + '/>';
      face = '<g class="pf-eyes"><circle cx="24" cy="35" r="3" fill="' + INK + '"/><circle cx="40" cy="35" r="3" fill="' + INK + '"/></g><path d="M30 41 L34 41 L32 43.5 Z" fill="' + c2 + '" stroke="' + INK + '" stroke-width="1.6"/><path d="M32 43.5 Q29 47 26 45 M32 43.5 Q35 47 38 45" fill="none" stroke="' + INK + '" stroke-width="2.2" stroke-linecap="round"/><circle cx="19" cy="41" r="3" fill="' + c2 + '" opacity=".8"/><circle cx="45" cy="41" r="3" fill="' + c2 + '" opacity=".8"/>';
    } else if (kind === "alieno") {
      back = '<line x1="22" y1="12" x2="18" y2="4" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/><circle cx="18" cy="4" r="3" fill="' + c2 + '" ' + sw + '/><line x1="42" y1="12" x2="46" y2="4" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/><circle cx="46" cy="4" r="3" fill="' + c2 + '" ' + sw + '/>';
      head = '<path d="M32 10 C52 10 58 28 50 42 C45 52 19 52 14 42 C6 28 12 10 32 10 Z" fill="' + c1 + '" ' + sw + '/>';
      face = '<g class="pf-eyes"><ellipse cx="23" cy="30" rx="6" ry="7.5" fill="' + INK + '" transform="rotate(-12 23 30)"/><ellipse cx="41" cy="30" rx="6" ry="7.5" fill="' + INK + '" transform="rotate(12 41 30)"/><circle cx="21" cy="27" r="1.8" fill="#fff"/><circle cx="39" cy="27" r="1.8" fill="#fff"/></g><path d="M28 43 Q32 46 36 43" fill="none" stroke="' + INK + '" stroke-width="2.4" stroke-linecap="round"/>';
    } else {
      back = '';
      head = '<path d="M10 54 V30 C10 14 22 8 32 8 C42 8 54 14 54 30 V54 Q49 49 44 54 Q38 59 32 54 Q26 59 20 54 Q15 49 10 54 Z" fill="' + c1 + '" ' + sw + '/><ellipse cx="22" cy="20" rx="5" ry="3" fill="' + c2 + '" opacity=".6"/>';
      face = '<g class="pf-eyes"><ellipse cx="24" cy="30" rx="3.4" ry="4.4" fill="' + INK + '"/><ellipse cx="40" cy="30" rx="3.4" ry="4.4" fill="' + INK + '"/></g><path d="M27 40 Q32 46 37 40" fill="none" stroke="' + INK + '" stroke-width="2.6" stroke-linecap="round"/><circle cx="18" cy="38" r="3" fill="' + c2 + '" opacity=".8"/><circle cx="46" cy="38" r="3" fill="' + c2 + '" opacity=".8"/>';
    }
    var A = pick(r, ["occhiali", "papillon", "cuffie", "cappello", "corona", "sciarpa", "stella", "fiore"]);
    if (A === "occhiali") acc = '<g fill="none" stroke="' + GOLD + '" stroke-width="2.4"><circle cx="24" cy="31" r="6.5"/><circle cx="40" cy="31" r="6.5"/><path d="M30.5 31 H33.5"/></g>';
    else if (A === "papillon") acc = '<g class="pf-bob"><path d="M32 56 L22 51 V61 Z M32 56 L42 51 V61 Z" fill="' + pick(r, ["#fb7185", "#fbbf24", "#22d3ee"]) + '" ' + sw.replace('stroke-width="3"', 'stroke-width="2"') + '/><circle cx="32" cy="56" r="3" fill="' + GOLD + '" stroke="' + INK + '" stroke-width="1.6"/></g>';
    else if (A === "cuffie") acc = '<path d="M9 36 C6 12 58 12 55 36" fill="none" stroke="' + INK + '" stroke-width="3.4"/><rect x="5" y="30" width="8" height="14" rx="4" fill="' + c2 + '" ' + sw.replace('stroke-width="3"', 'stroke-width="2.4"') + '/><rect x="51" y="30" width="8" height="14" rx="4" fill="' + c2 + '" ' + sw.replace('stroke-width="3"', 'stroke-width="2.4"') + '/>';
    else if (A === "cappello") acc = '<path d="M20 15 L32 -2 L44 15 Z" fill="' + GOLD + '" ' + sw.replace('stroke-width="3"', 'stroke-width="2.4"') + '/><circle cx="32" cy="-2" r="3.2" fill="#fb7185" stroke="' + INK + '" stroke-width="1.8"/>';
    else if (A === "corona") acc = '<path d="M20 14 L22 3 L28 10 L32 1 L36 10 L42 3 L44 14 Z" fill="' + GOLD + '" ' + sw.replace('stroke-width="3"', 'stroke-width="2.2"') + '/>';
    else if (A === "sciarpa") acc = '<path d="M16 54 Q32 62 48 54 L49 60 Q32 68 15 60 Z" fill="' + pick(r, ["#fb7185", "#22d3ee", "#fbbf24"]) + '" ' + sw.replace('stroke-width="3"', 'stroke-width="2"') + '/>';
    else if (A === "stella") acc = '<path class="pf-star" d="M54 8 l2 5 5 .6 -4 3.5 1.2 5.3 -4.5 -2.7 -4.5 2.7 1.2 -5.3 -4 -3.5 5 -.6 Z" fill="#fde047" stroke="' + INK + '" stroke-width="1.6" stroke-linejoin="round"/>';
    else acc = '<g class="pf-bob"><circle cx="48" cy="16" r="3" fill="#fda4af"/><circle cx="52" cy="12" r="3" fill="#fda4af"/><circle cx="52" cy="18" r="3" fill="#fda4af"/><circle cx="55" cy="14" r="3" fill="#fda4af"/><circle cx="52" cy="15" r="2.2" fill="#fde047"/></g>';
    return '<svg viewBox="0 0 64 64" role="img" aria-label="Avatar generato: ' + kind + '" class="pf-svg">' + back + head + face + acc + "</svg>";
  }
  window.ZdosAvatar = { svg: avatarSvg };

  /* ================= profilo ================= */
  var KEY = "zdosProfilo";
  var HANDLE_RE = /^[a-z0-9_]{3,16}$/;
  function loadP() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function saveP(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) {} }
  function walletShort() { try { var a = localStorage.getItem("zdosWallet") || ""; return a ? a.slice(0, 4) + "…" + a.slice(-4) : ""; } catch (e) { return ""; } }
  function randSeed() { var a = new Uint32Array(2); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : (a[0] = Math.random() * 4e9, a[1] = Math.random() * 4e9); return a[0].toString(36) + a[1].toString(36); }
  var DEMO_NAMES = ["bip", "pixel", "moneta", "stella", "razzo", "luna", "nuvola", "zenzero"];
  function drawProfile() {
    var box = $("#pfBox"); if (!box) return;
    var p = loadP() || { handle: "", seed: randSeed(), draft: true };
    var w = walletShort();
    box.innerHTML =
      '<div class="pf-card"><div class="pf-av" id="pfAv">' + avatarSvg(p.seed) + "</div>" +
      '<div class="pf-meta"><b class="pf-handle" id="pfHandleView">' + (p.handle ? "@" + esc(p.handle) : "@il_tuo_nome") + "</b>" +
      '<small class="muted">' + (w ? "Wallet " + esc(w) + " · sola lettura" : "Wallet non collegato") + "</small></div></div>" +
      '<label class="muted small" for="pfHandle">Il tuo handle (lettere minuscole, numeri e _ · da 3 a 16)</label>' +
      '<input class="field" id="pfHandle" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="es. robottino_77" value="' + esc(p.handle) + '">' +
      '<div class="row"><button class="btn ghost" id="pfRoll" type="button">🎲 Nuovo avatar</button><button class="btn pink" id="pfSave" type="button">Salva profilo</button></div>' +
      '<p class="muted small">Il profilo resta solo su questo dispositivo: nessun dato viene inviato ai server. L’avatar è un robottino o una creatura generata a caso, senza fotografie.</p>';
    var cur = { seed: p.seed };
    $("#pfRoll").onclick = function () { cur.seed = randSeed(); $("#pfAv").innerHTML = avatarSvg(cur.seed); $("#pfAv").classList.remove("pop"); void $("#pfAv").offsetWidth; $("#pfAv").classList.add("pop"); };
    $("#pfHandle").oninput = function () { var v = this.value.toLowerCase().replace(/[^a-z0-9_]/g, ""); if (v !== this.value) this.value = v; $("#pfHandleView").textContent = "@" + (v || "il_tuo_nome"); };
    $("#pfSave").onclick = function () {
      var h = $("#pfHandle").value.trim().toLowerCase();
      if (!HANDLE_RE.test(h)) { toast("Handle non valido: 3-16 caratteri, solo a-z 0-9 _"); return; }
      saveP({ handle: h, seed: cur.seed, salvato: Date.now() }); toast("Profilo salvato su questo dispositivo"); drawProfile(); drawHomeBadge();
    };
  }
  function drawHomeBadge() {
    var t = $("#tileProfiloSmall"); if (!t) return; var p = loadP();
    t.textContent = p && p.handle ? "@" + p.handle : "Crea il tuo avatar";
  }

  /* ================= quiz a temi ================= */
  var Q = { temi: null, cur: null };
  function qBox() { return $("#qzBox"); }
  var COLS = ["t-pink", "t-gold", "t-cyan", "t-violet", "t-orange", "t-cream"];
  function loadThemes() {
    var box = qBox(); if (!box) return;
    box.innerHTML = '<p class="muted">Carico i temi…</p>';
    api("/api/ov-agents/quiz/temi").then(function (j) {
      Q.temi = j;
      var html = '<p class="muted small">Ogni tema: ' + esc(j.perTest) + " domande, servono " + esc(j.sogliaGiuste) + " giuste per +" + esc(j.punti) + " punti merito. 2 tentativi al giorno per tema, con domande diverse. Tetto " + esc(j.tettoGiorno) + " punti al giorno (oggi " + esc(j.oggi) + ").</p><div class=\"qz-grid\">";
      j.temi.forEach(function (t, i) {
        var st = t.fatto ? "✓ superato" : (t.tentativiRimasti ? t.tentativiRimasti + " tentativi" : "riprova domani");
        html += '<button type="button" class="qz-t ' + COLS[i % COLS.length] + (t.fatto || !t.tentativiRimasti ? " done" : "") + '" data-t="' + esc(t.id) + '"><i>' + esc(t.icona) + "</i><b>" + esc(t.nome) + "</b><small>" + esc(t.domande) + " domande · " + st + "</small></button>";
      });
      box.innerHTML = html + "</div>" + '<p class="muted small">Punti merito: non sono token, non si comprano e non valgono denaro. Non è consulenza finanziaria.</p>';
      $$(".qz-t", box).forEach(function (b) { b.onclick = function () { startTheme(b.dataset.t); }; });
    }).catch(function () { box.innerHTML = '<p class="muted">Quiz non disponibile ora. Riprova tra poco.</p>'; });
  }
  function startTheme(id) {
    var box = qBox();
    api("/api/ov-agents/quiz/start?t=" + encodeURIComponent(id)).then(function (j) {
      if (j.chiuso) { toast(j.messaggio); return; }
      Q.cur = { id: id, nome: j.tema.nome, tentativo: j.tentativo, max: j.tentativiMax, domande: j.domande, risposte: [], i: 0 };
      showQ();
    }).catch(function (e) { toast(e.message || "Errore"); });
  }
  function showQ() {
    var c = Q.cur, box = qBox(), d = c.domande[c.i];
    var h = '<div class="qz-head"><b>' + esc(c.nome) + '</b><span class="qz-n">' + (c.i + 1) + "/" + c.domande.length + '</span></div><div class="qz-bar"><span></span></div>' +
      '<p class="qz-q">' + esc(d.text) + "</p>";
    d.options.forEach(function (o, k) { h += '<button type="button" class="btn ghost qz-o" data-k="' + k + '">' + esc(o) + "</button>"; });
    h += '<button type="button" class="btn ghost qz-x" id="qzBack">← Torna ai temi</button>';
    box.innerHTML = h;
    $(".qz-bar span", box).style.width = Math.round(c.i / c.domande.length * 100) + "%";
    $$(".qz-o", box).forEach(function (b) { b.onclick = function () { $$(".qz-o", box).forEach(function (x) { x.disabled = true; }); b.classList.add("pick"); c.risposte.push(Number(b.dataset.k)); setTimeout(function () { c.i++; if (c.i < c.domande.length) showQ(); else submit(); }, 280); }; });
    $("#qzBack").onclick = loadThemes;
  }
  function submit() {
    var c = Q.cur, box = qBox();
    box.innerHTML = '<p class="muted">Controllo le risposte…</p>';
    api("/api/ov-agents/quiz/answer", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: c.id, answers: c.risposte }) }).then(function (j) {
      var h = '<div class="qz-res ' + (j.esito ? "win" : "lose") + '"><div class="qz-big">' + (j.esito ? "🏆" : "💪") + "</div><h3>" + esc(j.messaggio) + "</h3>" +
        (j.giuste != null ? "<p>" + esc(j.giuste) + " giuste su " + esc(j.su) + "</p>" : "") + "</div><ol class=\"qz-rev\">";
      if (j.risposte) c.domande.forEach(function (d, i) {
        var r = j.risposte[i] || {}; var okk = r.tua === r.giusta;
        h += '<li class="' + (okk ? "ok" : "ko") + '"><span>' + esc(d.text) + "</span><b>" + (okk ? "✓ " : "✗ ") + esc(d.options[r.giusta]) + "</b></li>";
      });
      h += "</ol>";
      h += '<button class="btn gold" type="button" id="qzAgain">Altri temi</button>';
      box.innerHTML = h; $("#qzAgain").onclick = loadThemes;
    }).catch(function (e) { box.innerHTML = '<p class="muted">' + esc(e.message || "Errore") + '</p><button class="btn ghost" type="button" id="qzAgain">Torna ai temi</button>'; $("#qzAgain").onclick = loadThemes; });
  }

  /* ================= router ================= */
  var inited = {};
  function onRoute() {
    var v = (location.hash || "#home").slice(1).split("?")[0];
    if (v === "quiz") loadThemes();
    if (v === "profilo") drawProfile();
    if (v === "home") drawHomeBadge();
  }
  addEventListener("hashchange", onRoute);
  onRoute();
  /* l’avatar generato compare anche nell’intestazione del profilo sulla home */
  drawHomeBadge();
})();
