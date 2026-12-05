/* ZDOS app · giochi (quiz, puzzle, sudoku), premi di terze parti, viaggi e rivista · © 2026 ZDOS1.3
   JavaScript puro, nessun tracker, nessun worker, nessun calcolo di hash. In locale si salvano solo i punteggi di gioco (mai saldi o chiavi). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(t) { var el = $("#toast"); if (!el) return; el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("on"); }, 2600); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fmtT(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s % 60; return m + ":" + (r < 10 ? "0" : "") + r; }

  /* ---------- flag di build / configurazione ----------
     ARIA_WEB: true nella versione web/PWA. Nella build Google Play / Seeker (it.xzdos.lsd) il link ad ARIA non viene mai creato:
     basta la modalità "play" già usata da app.js (?src=play o referrer android-app://), oppure "ariaWeb": false in config.json. */
  var ARIA_WEB = true;
  var ARIA_URL = "https://ourvelvet.online/aria/";
  var PLAY = false;
  try { var qs = new URLSearchParams(location.search); if (qs.get("src") === "play") localStorage.setItem("zdosMode", "play"); PLAY = localStorage.getItem("zdosMode") === "play"; } catch (e) {}
  if (/^android-app:\/\//.test(document.referrer || "")) PLAY = true;
  if (PLAY) document.documentElement.classList.add("zg-play");
  var VIAGGI_URL = "https://x-zdos.it/viaggi/";
  var CFG = { premiTerzi: true, viaggiUrl: "", ariaWeb: true, ariaUrl: ARIA_URL };

  /* ---------- punteggi locali (solo giochi) ---------- */
  var KEY = "zdosGiochi";
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function best(path) { var o = load(); return o.best && o.best[path]; }
  function setBest(path, val, lowerBetter) { var o = load(); o.best = o.best || {}; var cur = o.best[path]; if (cur == null || (lowerBetter ? val < cur : val > cur)) { o.best[path] = val; save(o); return true; } return false; }

  /* ---------- router interno ---------- */
  var cleanup = null;
  function G() { var q = (location.hash.split("?")[1] || ""); return new URLSearchParams(q).get("g") || ""; }
  function go(g) { location.hash = g ? "#giochi?g=" + g : "#giochi"; }
  function box() { return $("#zgBox"); }
  function render() {
    var v = (location.hash || "#home").slice(1).split("?")[0];
    if (cleanup) { cleanup(); cleanup = null; }
    if (v === "giochi") { var g = G(); ({ quiz: quizHome, puzzle: puzzle, sudoku: sudoku })[g] ? ({ quiz: quizHome, puzzle: puzzle, sudoku: sudoku })[g]() : hub(); }
    if (v === "premi") premi();
    if (v === "viaggi") viaggi();
  }

  function hub() {
    var qb = best("quiz.tot"), pz = best("puzzle.3") || best("puzzle.4"), sd = best("sudoku.facile") || best("sudoku.medio") || best("sudoku.difficile");
    box().innerHTML =
      '<p class="muted">Giochi veri, senza premi e senza account. Si giocano sul telefono; salviamo in locale solo i tuoi record.</p>' +
      '<nav class="tiles zg-tiles">' +
      '<a href="#giochi?g=quiz" class="tile t-orange"><i>?</i><b>Quiz</b><small>3 temi · spiegazioni</small></a>' +
      '<a href="#giochi?g=puzzle" class="tile t-cyan"><i>▦</i><b>Puzzle</b><small>3×3 e 4×4</small></a>' +
      '<a href="#giochi?g=sudoku" class="tile t-violet"><i>9</i><b>Sudoku</b><small>3 livelli</small></a>' +
      "</nav>" +
      '<p class="muted small">Questi giochi non danno punti merito né premi: sono allenamento. I record restano su questo dispositivo.</p>';
  }
  function backBar(title) {
    return '<div class="row between zg-bar"><a class="btn ghost zg-back" href="#giochi">← Giochi</a><b class="zg-title">' + esc(title) + "</b></div>";
  }

  /* ================= QUIZ ================= */
  var Q = null;
  function quizHome() {
    var h = backBar("Quiz") + '<p class="muted small">Scegli un tema. Ogni domanda ha una spiegazione. Nessun premio: serve per imparare.</p><div class="qz-grid">';
    window.ZG_QUIZ.forEach(function (t) {
      var b = best("quiz." + t.id);
      h += '<button class="qz-t" type="button" data-t="' + t.id + '"><i>' + esc(t.icona) + "</i><b>" + esc(t.titolo) + "</b><small>" + t.q.length + " domande" + (b != null ? " · record " + b + "/" + t.q.length : "") + "</small></button>";
    });
    h += "</div>";
    box().innerHTML = h;
    $$(".qz-t", box()).forEach(function (b) { b.onclick = function () { quizStart(b.dataset.t); }; });
  }
  function quizStart(id) {
    var t = window.ZG_QUIZ.filter(function (x) { return x.id === id; })[0]; if (!t) return;
    var qs = shuffle(t.q).map(function (q) {
      var opts = shuffle(q.o.map(function (txt, i) { return { txt: txt, ok: i === q.a }; }));
      return { d: q.d, e: q.e, opts: opts };
    });
    Q = { t: t, qs: qs, i: 0, ok: 0, wrong: [], locked: false };
    quizQ();
  }
  function quizQ() {
    var q = Q.qs[Q.i], n = Q.qs.length;
    var h = backBar(Q.t.titolo) + '<div class="qz-head"><span class="qz-n">' + (Q.i + 1) + " / " + n + '</span><span class="qz-n">✓ ' + Q.ok + "</span></div>" +
      '<div class="qz-bar"><span style="width:' + Math.round(Q.i / n * 100) + '%"></span></div><p class="qz-q">' + esc(q.d) + '</p><div class="zg-opts">';
    q.opts.forEach(function (o, i) { h += '<button type="button" class="btn ghost qz-o zg-o" data-i="' + i + '">' + esc(o.txt) + "</button>"; });
    h += '</div><div id="zgExp" class="zg-exp" hidden></div><div id="zgNext"></div>';
    box().innerHTML = h; Q.locked = false;
    $$(".zg-o", box()).forEach(function (b) { b.onclick = function () { quizPick(+b.dataset.i); }; });
  }
  function quizPick(i) {
    if (Q.locked) return; Q.locked = true;
    var q = Q.qs[Q.i], good = q.opts[i].ok;
    if (good) Q.ok++; else Q.wrong.push({ d: q.d, tua: q.opts[i].txt, giusta: q.opts.filter(function (o) { return o.ok; })[0].txt, e: q.e });
    $$(".zg-o", box()).forEach(function (b, k) { b.disabled = true; if (q.opts[k].ok) b.classList.add("zg-right"); else if (k === i) b.classList.add("zg-wrong"); });
    var ex = $("#zgExp"); ex.hidden = false; ex.innerHTML = "<b>" + (good ? "Giusto." : "Non proprio.") + "</b> " + esc(q.e);
    var last = Q.i + 1 >= Q.qs.length;
    $("#zgNext").innerHTML = '<button class="btn gold" type="button" id="zgGo">' + (last ? "Vedi il risultato" : "Avanti") + "</button>";
    $("#zgGo").onclick = function () { if (last) quizEnd(); else { Q.i++; quizQ(); } };
    $("#zgGo").focus({ preventScroll: true });
  }
  function quizEnd() {
    var n = Q.qs.length, rec = setBest("quiz." + Q.t.id, Q.ok, false);
    var pct = Q.ok / n, msg = pct === 1 ? "Perfetto." : pct >= 0.7 ? "Ottimo risultato." : pct >= 0.4 ? "Buon inizio: rileggi le spiegazioni." : "Si impara rigiocando.";
    var h = backBar(Q.t.titolo) + '<div class="qz-res ' + (pct >= 0.7 ? "win" : "lose") + '"><div class="qz-big">' + (pct >= 0.7 ? "🏆" : "💪") + "</div><h3>" + Q.ok + " giuste su " + n + "</h3><p>" + msg + (rec ? " Nuovo record personale." : "") + "</p></div>";
    if (Q.wrong.length) {
      h += '<p class="muted small">Da rivedere:</p><ol class="qz-rev">';
      Q.wrong.forEach(function (w) { h += '<li class="ko"><span>' + esc(w.d) + "</span><b>✓ " + esc(w.giusta) + "</b><span>" + esc(w.e) + "</span></li>"; });
      h += "</ol>";
    }
    h += '<div class="row"><button class="btn gold" type="button" id="zgAgain">Rigioca</button><button class="btn ghost" type="button" id="zgThemes">Altri temi</button></div>';
    box().innerHTML = h; $("#zgAgain").onclick = function () { quizStart(Q.t.id); }; $("#zgThemes").onclick = quizHome;
  }

  /* ================= PUZZLE SCORREVOLE ================= */
  function puzzle() {
    var N = +(load().puzN || 3), IMG = load().puzImg !== false;
    var tiles, empty, moves, t0, tmr, won, started;
    function solvedArr() { var a = []; for (var i = 0; i < N * N - 1; i++) a.push(i + 1); a.push(0); return a; }
    function isSolved() { var s = solvedArr(); for (var i = 0; i < s.length; i++) if (tiles[i] !== s[i]) return false; return true; }
    function mix() {
      tiles = solvedArr(); empty = N * N - 1; var prev = -1, k = N * N * 40;
      while (k-- > 0 || isSolved()) {
        var r = Math.floor(empty / N), c = empty % N, nb = [];
        if (r > 0) nb.push(empty - N); if (r < N - 1) nb.push(empty + N); if (c > 0) nb.push(empty - 1); if (c < N - 1) nb.push(empty + 1);
        nb = nb.filter(function (x) { return x !== prev; }); var p = nb[Math.floor(Math.random() * nb.length)];
        tiles[empty] = tiles[p]; tiles[p] = 0; prev = empty; empty = p;
      }
      moves = 0; won = false; started = false; t0 = 0; clearInterval(tmr);
    }
    function elapsed() { return started ? (Date.now() - t0) / 1000 : 0; }
    function draw() {
      var rb = best("puzzle." + N);
      var h = backBar("Puzzle scorrevole") +
        '<div class="row between zg-bar"><div class="seg" id="zgSize"><button data-n="3"' + (N === 3 ? ' class="on"' : "") + '>3×3</button><button data-n="4"' + (N === 4 ? ' class="on"' : "") + '>4×4</button></div>' +
        '<div class="seg" id="zgImg"><button data-i="1"' + (IMG ? ' class="on"' : "") + '>Immagine</button><button data-i="0"' + (!IMG ? ' class="on"' : "") + ">Numeri</button></div></div>" +
        '<div class="zg-stat"><span>Mosse <b id="zgMv">' + moves + '</b></span><span>Tempo <b id="zgTm">' + fmtT(elapsed()) + "</b></span><span>Record <b>" + (rb ? rb.m + " · " + fmtT(rb.t) : "—") + "</b></span></div>" +
        '<div class="zg-pz" id="zgPz" style="--n:' + N + '" role="grid" aria-label="Puzzle">';
      for (var i = 0; i < N * N; i++) {
        var v = tiles[i];
        if (!v) { h += '<span class="zg-tile zg-empty"></span>'; continue; }
        var sr = Math.floor((v - 1) / N), sc = (v - 1) % N, st = "";
        if (IMG) st = "background-image:url(/app/icons/icon-512.png);background-size:" + N * 100 + "% " + N * 100 + "%;background-position:" + (N > 1 ? sc / (N - 1) * 100 : 0) + "% " + (N > 1 ? sr / (N - 1) * 100 : 0) + "%";
        h += '<button type="button" class="zg-tile' + (IMG ? " img" : "") + '" data-i="' + i + '" style="' + st + '" aria-label="Tessera ' + v + '"><em>' + v + "</em></button>";
      }
      h += '</div><div class="row"><button class="btn gold" type="button" id="zgNew">Rimescola</button></div><p class="muted small">Tocca una tessera accanto allo spazio vuoto: le tessere sulla stessa riga o colonna scorrono insieme. Anche con le frecce della tastiera.</p>';
      box().innerHTML = h;
      $$("#zgSize button").forEach(function (b) { b.onclick = function () { N = +b.dataset.n; var o = load(); o.puzN = N; save(o); mix(); draw(); }; });
      $$("#zgImg button").forEach(function (b) { b.onclick = function () { IMG = b.dataset.i === "1"; var o = load(); o.puzImg = IMG; save(o); draw(); }; });
      $("#zgNew").onclick = function () { mix(); draw(); };
      $$(".zg-tile[data-i]").forEach(function (b) { b.onclick = function () { slide(+b.dataset.i); }; });
    }
    function slide(i) {
      if (won) return; var r = Math.floor(i / N), c = i % N, er = Math.floor(empty / N), ec = empty % N, step;
      if (r === er) step = c < ec ? 1 : -1; else if (c === ec) step = r < er ? N : -N; else return;
      if (!started) { started = true; t0 = Date.now(); tmr = setInterval(function () { var e = $("#zgTm"); if (e) e.textContent = fmtT(elapsed()); }, 500); }
      var k = empty; while (k !== i) { var from = k - step; tiles[k] = tiles[from]; k = from; } tiles[i] = 0; empty = i; moves++;
      draw();
      if (isSolved()) {
        won = true; clearInterval(tmr); var t = elapsed(), b = best("puzzle." + N);
        if (!b || moves < b.m || (moves === b.m && t < b.t)) { var o = load(); o.best = o.best || {}; o.best["puzzle." + N] = { m: moves, t: Math.round(t) }; save(o); }
        toast("Risolto in " + moves + " mosse, " + fmtT(t) + ".");
      }
    }
    function key(e) {
      if (location.hash.indexOf("g=puzzle") < 0) return;
      var r = Math.floor(empty / N), c = empty % N, t = -1;
      if (e.key === "ArrowUp" && r < N - 1) t = empty + N; else if (e.key === "ArrowDown" && r > 0) t = empty - N; else if (e.key === "ArrowLeft" && c < N - 1) t = empty + 1; else if (e.key === "ArrowRight" && c > 0) t = empty - 1;
      if (t >= 0) { e.preventDefault(); slide(t); }
    }
    addEventListener("keydown", key);
    cleanup = function () { removeEventListener("keydown", key); clearInterval(tmr); };
    mix(); draw();
  }

  /* ================= SUDOKU ================= */
  var ROW = [], COL = [], BOX = [], PEERS = [];
  for (var ci = 0; ci < 81; ci++) { ROW[ci] = Math.floor(ci / 9); COL[ci] = ci % 9; BOX[ci] = Math.floor(ci / 27) * 3 + Math.floor((ci % 9) / 3); }
  for (ci = 0; ci < 81; ci++) { PEERS[ci] = []; for (var cj = 0; cj < 81; cj++) if (cj !== ci && (ROW[cj] === ROW[ci] || COL[cj] === COL[ci] || BOX[cj] === BOX[ci])) PEERS[ci].push(cj); }
  var BITS = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256];
  function countSolutions(grid, limit, randomize, out) {
    var g = grid.slice(), rows = new Array(9).fill(0), cols = new Array(9).fill(0), boxes = new Array(9).fill(0), n = 0, nodes = 0;
    for (var i = 0; i < 81; i++) if (g[i]) { var b = BITS[g[i]]; rows[ROW[i]] |= b; cols[COL[i]] |= b; boxes[BOX[i]] |= b; }
    function rec() {
      if (n >= limit || nodes++ > 400000) return;
      var best = -1, bm = 0, bc = 10;
      for (var i = 0; i < 81; i++) if (!g[i]) {
        var m = ~(rows[ROW[i]] | cols[COL[i]] | boxes[BOX[i]]) & 511, c = 0, x = m; while (x) { c++; x &= x - 1; }
        if (c < bc) { bc = c; best = i; bm = m; if (c <= 1) break; }
      }
      if (best < 0) { n++; if (out && n === 1) out.push(g.slice()); return; }
      if (bc === 0) return;
      var ds = []; for (var d = 1; d <= 9; d++) if (bm & BITS[d]) ds.push(d);
      if (randomize) ds = shuffle(ds);
      for (var k = 0; k < ds.length && n < limit; k++) {
        var dd = ds[k], bt = BITS[dd]; g[best] = dd; rows[ROW[best]] |= bt; cols[COL[best]] |= bt; boxes[BOX[best]] |= bt;
        rec();
        g[best] = 0; rows[ROW[best]] &= ~bt; cols[COL[best]] &= ~bt; boxes[BOX[best]] &= ~bt;
      }
    }
    rec(); return (nodes > 400000 && n < limit) ? 99 : n;
  }
  var LEVELS = { facile: { nome: "Facile", dati: 40 }, medio: { nome: "Medio", dati: 32 }, difficile: { nome: "Difficile", dati: 26 } };
  function genSudoku(level) {
    var out = [], full; countSolutions(new Array(81).fill(0), 1, true, out); full = out[0];
    var puz = full.slice(), order = shuffle(Array.apply(null, { length: 81 }).map(function (_, i) { return i; })), given = 81, target = LEVELS[level].dati;
    for (var k = 0; k < order.length && given > target; k++) {
      var i = order[k], keep = puz[i]; puz[i] = 0;
      if (countSolutions(puz, 2, false) !== 1) puz[i] = keep; else given--;
    }
    return { puz: puz, sol: full };
  }

  function sudoku() {
    var S = load().sudoku || null, tmr = null, built = false;
    function persist() { var o = load(); o.sudoku = S; save(o); }
    function start(level) {
      var r = genSudoku(level);
      S = { level: level, puz: r.puz, sol: r.sol, cur: r.puz.slice(), notes: new Array(81).fill(0), sel: -1, nm: false, hist: [], hints: 0, bad: [], sec: 0, done: false, t: Date.now() };
      persist(); draw();
    }
    function menu() {
      var h = backBar("Sudoku") + '<p class="muted">Ogni schema ha una sola soluzione. Scegli il livello.</p><div class="zg-lv">';
      Object.keys(LEVELS).forEach(function (k) {
        var b = best("sudoku." + k);
        h += '<button class="btn ' + (k === "facile" ? "cyan" : k === "medio" ? "gold" : "pink") + '" type="button" data-l="' + k + '">' + LEVELS[k].nome + '<small> · ' + LEVELS[k].dati + ' numeri' + (b ? " · record " + fmtT(b) : "") + "</small></button>";
      });
      h += "</div>";
      if (S && !S.done) h += '<div class="row"><button class="btn ghost" type="button" id="zgCont">Continua la partita (' + LEVELS[S.level].nome + ", " + fmtT(S.sec) + ")</button></div>";
      box().innerHTML = h;
      $$("[data-l]", box()).forEach(function (b) { b.onclick = function () { box().innerHTML = backBar("Sudoku") + '<p class="muted">Preparo lo schema…</p>'; setTimeout(function () { start(b.dataset.l); }, 30); }; });
      var c = $("#zgCont"); if (c) c.onclick = draw;
    }
    function conflicts() {
      var c = {}; for (var i = 0; i < 81; i++) { var v = S.cur[i]; if (!v) continue; for (var k = 0; k < PEERS[i].length; k++) if (S.cur[PEERS[i][k]] === v) { c[i] = 1; break; } } return c;
    }
    function draw() {
      if (!S) return menu();
      var h = backBar("Sudoku · " + LEVELS[S.level].nome) +
        '<div class="zg-stat"><span>Tempo <b id="zgTm">' + fmtT(S.sec) + "</b></span><span>Indizi <b>" + S.hints + '</b></span><span>Matita <b id="zgNmS">' + (S.nm ? "sì" : "no") + "</b></span></div>" + (S.done ? '<div class="zg-win">🏆 Schema completato.</div>' : "") +
        '<div class="zg-sd" id="zgSd" role="grid" aria-label="Griglia sudoku"></div>' +
        '<div class="zg-pad" id="zgPad"></div>' +
        '<div class="zg-tools"><button class="btn ghost" type="button" id="zgNm">✎ Matita</button><button class="btn ghost" type="button" id="zgEr">⌫ Cancella</button><button class="btn ghost" type="button" id="zgUn">↶ Annulla</button>' +
        '<button class="btn ghost" type="button" id="zgCk">✓ Verifica</button><button class="btn ghost" type="button" id="zgHt">💡 Indizio</button><button class="btn gold" type="button" id="zgNw">Nuovo</button></div>' +
        '<p class="muted small">Tocca una casella, poi un numero. Con «Matita» annoti i candidati. «Verifica» segna gli errori, «Indizio» scrive un numero giusto. Il record vale solo senza indizi.</p>';
      box().innerHTML = h; paint(); wire(); runTimer();
    }
    function paint() {
      var sd = $("#zgSd"); if (!sd) return; var cf = conflicts(), selv = S.sel >= 0 ? S.cur[S.sel] : 0, o = "";
      for (var i = 0; i < 81; i++) {
        var v = S.cur[i], cls = "zg-c";
        if (S.puz[i]) cls += " g"; else if (v) cls += " u";
        if (i === S.sel) cls += " sel"; else if (S.sel >= 0 && PEERS[S.sel].indexOf(i) >= 0) cls += " pe";
        if (selv && v === selv && i !== S.sel) cls += " same";
        if (cf[i] && !S.puz[i]) cls += " cf";
        if (S.bad.indexOf(i) >= 0) cls += " bad";
        if (COL[i] % 3 === 2 && COL[i] < 8) cls += " br"; if (ROW[i] % 3 === 2 && ROW[i] < 8) cls += " bb";
        var inner = "";
        if (v) inner = v; else if (S.notes[i]) { inner = '<span class="nt">'; for (var d = 1; d <= 9; d++) inner += "<i>" + (S.notes[i] & BITS[d] ? d : "") + "</i>"; inner += "</span>"; }
        o += '<button type="button" class="' + cls + '" data-i="' + i + '" aria-label="Riga ' + (ROW[i] + 1) + ", colonna " + (COL[i] + 1) + (v ? ", " + v : ", vuota") + '">' + inner + "</button>";
      }
      sd.innerHTML = o;
      var cnt = new Array(10).fill(0); for (i = 0; i < 81; i++) if (S.cur[i]) cnt[S.cur[i]]++;
      var pad = ""; for (d = 1; d <= 9; d++) pad += '<button type="button" class="zg-n' + (cnt[d] >= 9 ? " full" : "") + '" data-d="' + d + '">' + d + "<small>" + Math.max(0, 9 - cnt[d]) + "</small></button>";
      $("#zgPad").innerHTML = pad;
      var nm = $("#zgNm"); if (nm) nm.classList.toggle("on", S.nm);
      var s = $("#zgNmS"); if (s) s.textContent = S.nm ? "sì" : "no";
      $$("#zgSd .zg-c").forEach(function (b) { b.onclick = function () { S.sel = +b.dataset.i; paint(); }; });
      $$("#zgPad .zg-n").forEach(function (b) { b.onclick = function () { put(+b.dataset.d); }; });
    }
    function snap() { S.hist.push({ cur: S.cur.slice(), notes: S.notes.slice(), bad: S.bad.slice() }); if (S.hist.length > 80) S.hist.shift(); }
    function put(d) {
      if (S.done || S.sel < 0 || S.puz[S.sel]) { if (S.sel < 0) toast("Scegli prima una casella."); return; }
      snap(); var i = S.sel;
      if (S.nm) { if (S.cur[i]) return S.hist.pop(); S.notes[i] ^= BITS[d]; }
      else {
        if (S.cur[i] === d) { S.cur[i] = 0; } else { S.cur[i] = d; S.notes[i] = 0; PEERS[i].forEach(function (p) { S.notes[p] &= ~BITS[d]; }); }
        S.bad = S.bad.filter(function (x) { return x !== i; });
      }
      after();
    }
    function erase() { if (S.done || S.sel < 0 || S.puz[S.sel]) return; snap(); S.cur[S.sel] = 0; S.notes[S.sel] = 0; S.bad = S.bad.filter(function (x) { return x !== S.sel; }); after(); }
    function undo() { var h = S.hist.pop(); if (!h) return toast("Niente da annullare."); S.cur = h.cur; S.notes = h.notes; S.bad = h.bad; after(true); }
    function check() {
      if (S.done) return; var bad = []; for (var i = 0; i < 81; i++) if (S.cur[i] && S.cur[i] !== S.sol[i]) bad.push(i);
      S.bad = bad; paint(); persist(); toast(bad.length ? bad.length + (bad.length === 1 ? " casella da correggere." : " caselle da correggere.") : "Nessun errore finora.");
    }
    function hint() {
      if (S.done) return; var i = S.sel;
      if (i < 0 || S.puz[i] || S.cur[i] === S.sol[i]) { var emp = []; for (var k = 0; k < 81; k++) if (S.cur[k] !== S.sol[k]) emp.push(k); if (!emp.length) return; i = emp[Math.floor(Math.random() * emp.length)]; }
      snap(); S.sel = i; S.cur[i] = S.sol[i]; S.notes[i] = 0; PEERS[i].forEach(function (p) { S.notes[p] &= ~BITS[S.sol[i]]; }); S.bad = S.bad.filter(function (x) { return x !== i; }); S.hints++; after(); draw();
    }
    function after(skipWin) {
      persist(); paint();
      if (!skipWin && !S.done) {
        for (var i = 0; i < 81; i++) if (S.cur[i] !== S.sol[i]) return;
        S.done = true; persist(); clearInterval(tmr);
        var msg = "Schema completato in " + fmtT(S.sec) + ".";
        if (!S.hints && setBest("sudoku." + S.level, S.sec, true)) msg += " Nuovo record.";
        toast(msg);
        var t = $(".zg-stat"); if (t) t.insertAdjacentHTML("afterend", '<div class="zg-win">🏆 ' + esc(msg) + "</div>");
      }
    }
    function wire() {
      $("#zgNm").onclick = function () { S.nm = !S.nm; persist(); paint(); };
      $("#zgEr").onclick = erase; $("#zgUn").onclick = undo; $("#zgCk").onclick = check; $("#zgHt").onclick = hint;
      $("#zgNw").onclick = function () { S = null; var o = load(); delete o.sudoku; save(o); clearInterval(tmr); menu(); };
    }
    function runTimer() {
      clearInterval(tmr); if (S.done) return;
      tmr = setInterval(function () { if (document.hidden || !S || S.done) return; S.sec++; var e = $("#zgTm"); if (e) e.textContent = fmtT(S.sec); if (S.sec % 15 === 0) persist(); }, 1000);
    }
    function key(e) {
      if (location.hash.indexOf("g=sudoku") < 0 || !S || S.done) return;
      if (e.key >= "1" && e.key <= "9") { put(+e.key); return; }
      if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") { erase(); return; }
      var m = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (m) { e.preventDefault(); var n = (S.sel < 0 ? 40 : S.sel) + m; if (n >= 0 && n < 81 && !((e.key === "ArrowLeft" && COL[n] === 8) || (e.key === "ArrowRight" && COL[n] === 0))) { S.sel = n; paint(); } }
    }
    addEventListener("keydown", key);
    cleanup = function () { removeEventListener("keydown", key); clearInterval(tmr); if (S && !S.done) persist(); };
    if (S && S.puz && S.puz.length === 81) menu(); else { S = null; menu(); }
  }

  /* ================= PREMI DI TERZE PARTI ================= */
  var PREMI = [
    { n: "Superteam Earn", t: "Solana · bounty e grant", d: "Compiti retribuiti e grant per costruire nell'ecosistema Solana. Si lavora a un incarico e, se scelti, si viene pagati.", u: "https://superteam.fun/earn" },
    { n: "KuCoin Learn & Earn", t: "Exchange · corsi con quiz", d: "Corsi brevi con quiz su progetti e prodotti; le campagne attive e i premi sono indicati nella pagina. Disponibilità e requisiti variano per Paese.", u: "https://www.kucoin.com/learn-and-earn" },
    { n: "Zealy", t: "Quest di community", d: "Piattaforma dove le community pubblicano quest; alcune hanno ricompense in cripto definite dalla community stessa.", u: "https://zealy.io/earn" },
    { n: "Galxe Quest", t: "Quest e credenziali web3", d: "Elenco di quest di progetti web3, con ricompense decise da ciascun progetto.", u: "https://app.galxe.com/quest" }
  ];
  function premi() {
    var b = $("#zgPremi"); if (!b) return;
    if (CFG.premiTerzi === false) { b.innerHTML = '<p class="muted">Questa sezione non è disponibile in questa versione.</p>'; return; }
    var h = '<p class="zg-note"><b>I premi li pagano terze parti.</b> ZDOS1.3 non dà premi e non partecipa ai programmi qui sotto: ogni sito ha regole, requisiti (età, verifica identità, Paese) e premi propri, che possono cambiare o finire. Non promettiamo guadagni.</p><ul class="zg-prem">';
    PREMI.forEach(function (p) {
      h += '<li><h3>' + esc(p.n) + '</h3><small class="muted">' + esc(p.t) + "</small><p>" + esc(p.d) + '</p><a class="btn ghost" target="_blank" rel="noopener noreferrer" href="' + esc(p.u) + '">Apri il sito ufficiale ↗</a></li>';
    });
    h += '</ul><p class="muted small">Link controllati il 5 dicembre 2026. Prima di iscriverti leggi i termini del programma. Nessun sito serio chiede la frase di recupero del wallet: se succede, chiudi la pagina. Questo elenco non è consulenza finanziaria.</p>';
    b.innerHTML = h;
  }

  /* ================= VIAGGI + RIVISTA ================= */
  function viaggi() {
    var b = $("#zgViaggi"); if (!b) return;
    var V = CFG.viaggiUrl || VIAGGI_URL;
    var h = '<div class="card"><h2>✈ Viaggi · richiesta di preventivo</h2><p>Per viaggi di lavoro e di tempo libero: descrivi la richiesta e ricevi un preventivo scritto in euro.</p>' +
      '<p class="muted small">ZDOS1.3 non è un\'agenzia di viaggi e non vende biglietti o camere in proprio: la richiesta viene inoltrata a partner abilitati. Oggi nessun partner è ancora convenzionato, quindi le richieste vengono salvate e la risposta arriva quando un partner sarà attivo. Nessun pagamento su questo sito.</p>' +
      '<div class="row"><a class="btn cyan" target="_blank" rel="noopener" href="' + esc(V) + '#business">Viaggi di lavoro ↗</a><a class="btn ghost" target="_blank" rel="noopener" href="' + esc(V) + '#leisure">Tempo libero ↗</a></div></div>';
    if (ARIA_WEB && CFG.ariaWeb !== false && !PLAY) {
      h += '<div class="card" id="zgAria"><h2>ARIA · rivista</h2><p>Rivista digitale di naturismo e lifestyle tra adulti, di ZDOS1.3. Si apre sul sito esterno <b>ourvelvet.online</b>, fuori dall\'app.</p>' +
        '<p class="muted small">Contenuto riservato ai maggiorenni (18+). Sul sito ti verrà chiesta una seconda conferma di età.</p>' +
        '<button class="btn pink" type="button" id="zgAriaBtn">Apri ARIA (18+)</button><div id="zgAriaAsk" hidden></div></div>';
    }
    b.innerHTML = h;
    var ab = $("#zgAriaBtn");
    if (ab) ab.onclick = function () {
      var ask = $("#zgAriaAsk"); ab.hidden = true; ask.hidden = false;
      ask.innerHTML = '<p class="zg-note"><b>Solo per maggiorenni.</b> ARIA tratta temi per adulti consenzienti. Prosegui solo se hai almeno 18 anni e se è lecito dove ti trovi.</p><div class="row"><a class="btn pink" id="zgAriaGo" target="_blank" rel="noopener noreferrer" href="' + esc(CFG.ariaUrl || ARIA_URL) + '">Ho 18 anni o più · Apri ↗</a><button class="btn ghost" type="button" id="zgAriaNo">Annulla</button></div>';
      $("#zgAriaNo").onclick = function () { ask.hidden = true; ask.innerHTML = ""; ab.hidden = false; };
      $("#zgAriaGo").onclick = function () { setTimeout(function () { ask.hidden = true; ask.innerHTML = ""; ab.hidden = false; }, 300); };
    };
  }

  /* ---------- avvio ---------- */
  function boot() { addEventListener("hashchange", render); render(); }
  fetch("/app/config.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (c) {
    if (c && typeof c === "object") ["premiTerzi", "viaggiUrl", "ariaWeb", "ariaUrl"].forEach(function (k) { if (c[k] != null) CFG[k] = c[k]; });
    if (typeof CFG.ariaUrl !== "string" || CFG.ariaUrl.indexOf("https://ourvelvet.online/") !== 0) CFG.ariaUrl = ARIA_URL;
    if (CFG.viaggiUrl && !/^https:\/\/([a-z0-9-]+\.)?x-zdos\.it\/[^#?]*$/.test(CFG.viaggiUrl)) CFG.viaggiUrl = "";
  }).catch(function () {}).then(boot);
})();
