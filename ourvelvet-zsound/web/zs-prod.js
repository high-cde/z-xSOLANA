/* Z-Sound · modalità Produzione: interfaccia di sequencer, sintetizzatore, clip e master. © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var ZS = W.ZS, P = ZS.P, T = ZS.tools, D = W.document, h = ZS.h, $ = ZS.$, $$ = ZS.$$, clamp = ZS.clamp, S = P.S, CTL = ZS.controls;
  function on(el, ev, fn, o) { el.addEventListener(ev, fn, o); return el; }
  function btn(txt, cls, fn, at) { var b = h("button", "pad-btn " + (cls || ""), txt, at || {}); b.type = "button"; if (fn) on(b, "click", function (e) { ZS.ensure(); fn(e, b); }); return b; }
  function row(cls) { return h("div", "row " + (cls || "small")); }
  function sel(opts, val, fn, aria) { var s = h("select", "sel", null, { "aria-label": aria || "" }); opts.forEach(function (o) { var op = h("option", "", o[1], { value: o[0] }); if (String(o[0]) === String(val)) op.selected = true; s.appendChild(op); }); on(s, "change", function () { ZS.ensure(); fn(s.value); }); return s; }
  function msg(el, t, cls) { el.textContent = t; el.className = "guard " + (cls || ""); }
  var busy = {};

  /* ---------- modalità e schede ---------- */
  var mode = "dj";
  function setMode(m) {
    mode = m; ZS.mode = m; var prod = m === "prod";
    $("#studio").hidden = prod; $("#tabs").hidden = prod; $("#prod").hidden = !prod; $("#ptabs").hidden = !prod;
    $$("#modebar button").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-mode") === m); b.setAttribute("aria-pressed", b.getAttribute("data-mode") === m ? "true" : "false"); });
    if (prod) { ZS.ensure(); P.init(); ZS.setState(); drawSeq(); drawClip(); } else if (P.rig) P.allOff();
    try { W.sessionStorage.setItem("zs-mode", m); } catch (e) {}
  }
  function setPTab(t) { $("#prod").setAttribute("data-tab", t); $$("#ptabs button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-tab") === t); }); if (t === "clip") drawClip(); W.scrollTo(0, 0); }

  /* ====================================================================== SEQUENCER */
  var page = 0, selStep = 0, melOct = 3, cells = [], melCells = [], trkEls = [];
  function nSteps() { return S.steps; }
  function perPage() { return W.innerWidth < 760 ? 8 : 16; }
  function fmtNote(n) { return n ? P.noteName(n) : "·"; }
  function buildSeq() {
    var p = $("#seqp"); p.appendChild(h("h2", "ph", "Ritmo e melodia"));
    p.appendChild(h("p", "muted sm", "Sequencer a passi con suoni sintetici e una corsia melodica sul sintetizzatore. Tocca un passo: spento, normale, accento."));
    var tr = h("div", "row tp");
    var play = btn("▶ Play", "primary big", function () { if (P.running()) { P.stop(); play.textContent = "▶ Play"; play.classList.remove("on"); } else { P.play(); play.textContent = "■ Stop"; play.classList.add("on"); } }, { id: "seqPlay" });
    tr.appendChild(play);
    var bw = h("label", "bpmw"); bw.appendChild(h("span", "kl", "BPM")); var bi = h("input", "txt bpmi", null, { type: "number", min: "40", max: "220", step: "1", value: String(S.bpm), id: "seqBpm", inputmode: "numeric", "aria-label": "BPM del sequencer" }); bw.appendChild(bi); tr.appendChild(bw);
    on(bi, "change", function () { S.bpm = clamp(Math.round(+bi.value) || 112, 40, 220); bi.value = S.bpm; if (ZS.fx && ZS.ready()) ZS.fx.syncEcho(); });
    var taps = []; tr.appendChild(btn("TAP", "", function () { var n = performance.now(); if (taps.length && n - taps[taps.length - 1] > 2000) taps = []; taps.push(n); if (taps.length > 1) { var iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); S.bpm = clamp(Math.round(60000 / iv), 40, 220); bi.value = S.bpm; } if (taps.length > 6) taps.shift(); }, { title: "Batti il tempo" }));
    tr.appendChild(btn("Da deck", "ghost", function () { var b = ZS.masterBpm(); if (b) { S.bpm = clamp(Math.round(b), 40, 220); bi.value = S.bpm; ZS.toast("BPM dal deck: " + S.bpm); } else ZS.toast("Nessun deck con BPM rilevato"); }, { title: "Usa il BPM del deck in riproduzione" }));
    p.appendChild(tr);
    var r2 = h("div", "knobs seqk");
    r2.appendChild(ZS.knob({ id: "seq.swing", label: "SWING", min: 0, max: 1, val: S.swing, def: 0, fmt: function (v) { return Math.round(v * 100) + "%"; }, cb: function (v) { S.swing = v; } }));
    r2.appendChild(ZS.knob({ id: "seq.gate", label: "NOTA", min: 0.1, max: 2, val: S.gate, def: 0.8, fmt: function (v) { return v.toFixed(1) + " pas."; }, cb: function (v) { S.gate = v; } }));
    r2.appendChild(ZS.knob({ id: "seq.drum", label: "BATTERIA", min: 0, max: 1, val: S.drumVol, def: 0.9, accent: "#f5c36c", fmt: function (v) { return Math.round(v * 100) + "%"; }, cb: function (v) { S.drumVol = v; P.refresh(); } }));
    p.appendChild(r2);

    var pr = h("div", "row small pats"); pr.appendChild(h("span", "kl", "Pattern"));
    ["A", "B", "C", "D"].forEach(function (n, i) { var b = btn(n, i === S.cur ? "on" : "", function () { S.cur = i; $$(".pats .pb").forEach(function (x, j) { x.classList.toggle("on", j === i); }); drawSeq(); }, { "data-pat": i }); b.classList.add("pb"); pr.appendChild(b); });
    var st = btn(S.steps + " passi", "ghost", function () { S.steps = S.steps === 16 ? 32 : 16; st.textContent = S.steps + " passi"; page = 0; drawSeq(); }, { id: "seqSteps" }); pr.appendChild(st);
    pr.appendChild(btn("Svuota", "ghost", function () { var pt = S.pats[S.cur]; pt.d.forEach(function (r) { r.fill(0); }); pt.m.fill(0); drawSeq(); }));
    pr.appendChild(btn("Schema base", "ghost", function () { P.starter(); drawSeq(); }, { title: "Quattro quarti di partenza (kick, snare, hat): è solo un punto di partenza" }));
    p.appendChild(pr);

    var chain = h("div", "row small chain"); chain.appendChild(h("span", "kl", "Catena")); var cl = h("span", "chainl", "", { id: "chainL" }); chain.appendChild(cl);
    ["A", "B", "C", "D"].forEach(function (n, i) { chain.appendChild(btn("+" + n, "ghost", function () { if (S.chain.length < 16) S.chain.push(i); drawChain(); }, { "aria-label": "Aggiungi pattern " + n + " alla catena" })); });
    chain.appendChild(btn("⌫", "ghost", function () { if (S.chain.length > 1) S.chain.pop(); drawChain(); }, { "aria-label": "Togli l'ultimo" }));
    var co = btn("Catena OFF", "ghost", function () { S.chainOn = !S.chainOn; drawChain(); }, { id: "chainOn" }); chain.appendChild(co);
    p.appendChild(chain);

    var pg = h("div", "row small pager", null, { id: "pager" }); p.appendChild(pg);
    var grid = h("div", "seqgrid", null, { id: "seqGrid" }); p.appendChild(grid);
    var mel = h("div", "mel", null, { id: "melLane" }); p.appendChild(mel);

    var sc = h("div", "row small scalerow"); sc.appendChild(h("span", "kl", "Scala"));
    sc.appendChild(sel(T.NOTE_NAMES.map(function (n, i) { return [i, n]; }), S.scale.root, function (v) { S.scale.root = +v; drawNotes(); }, "Nota di partenza della scala"));
    sc.appendChild(sel(Object.keys(P.SCALES).map(function (k) { return [k, P.SCALES[k][0]]; }), S.scale.type, function (v) { S.scale.type = v; drawNotes(); }, "Scala"));
    sc.appendChild(btn("Casuale", "ghost", function () { P.randomMelody(); drawSeq(); }, { title: "Melodia casuale dentro la scala" }));
    sc.appendChild(btn("Nella scala", "ghost", function () { var pt = S.pats[S.cur]; for (var i = 0; i < pt.m.length; i++) if (pt.m[i]) pt.m[i] = P.quantize(pt.m[i]); drawSeq(); }, { title: "Porta le note nella scala scelta" }));
    sc.appendChild(btn("Pulisci", "ghost", function () { S.pats[S.cur].m.fill(0); drawSeq(); }));
    p.appendChild(sc);
    var np = h("div", "notepick", null, { id: "notePick" }); p.appendChild(np);
    var oc = row(); oc.appendChild(btn("Ottava −", "ghost", function () { melOct = Math.max(1, melOct - 1); drawNotes(); })); oc.appendChild(btn("Ottava +", "ghost", function () { melOct = Math.min(6, melOct + 1); drawNotes(); })); oc.appendChild(btn("Togli nota", "ghost", function () { S.pats[S.cur].m[selStep] = 0; drawSeq(); }));
    oc.appendChild(h("span", "fine", "Il passo scelto riceve la nota che tocchi. Suona con il preset del Synth.", { id: "melHint" })); p.appendChild(oc);

    p.appendChild(h("h3", "", "Mixer tracce")); var tm = h("div", "tmix", null, { id: "tmix" }); p.appendChild(tm);
    P.TRACKS.forEach(function (t, i) {
      var r = h("div", "tm-r"), nm = h("span", "tm-n", t.n); r.appendChild(nm);
      var f = h("input", "fader hz", null, { type: "range", min: "0", max: "1", step: "0.01", value: String(S.tv[i].vol), "aria-label": "Volume " + t.n }); on(f, "input", function () { ZS.ensure(); S.tv[i].vol = +f.value; }); r.appendChild(f);
      var m = btn("M", "ghost xs" + (S.tv[i].mute ? " on" : ""), function () { S.tv[i].mute = !S.tv[i].mute; m.classList.toggle("on", S.tv[i].mute); }, { "aria-label": "Muto " + t.n, "aria-pressed": "false" });
      var so = btn("S", "ghost xs", function () { S.tv[i].solo = !S.tv[i].solo; so.classList.toggle("on", S.tv[i].solo); }, { "aria-label": "Solo " + t.n });
      var fx = btn("FX", "ghost xs", function () { S.tv[i].send = !S.tv[i].send; fx.classList.toggle("on", S.tv[i].send); }, { "aria-label": "Invia " + t.n + " agli effetti" });
      r.appendChild(m); r.appendChild(so); r.appendChild(fx); tm.appendChild(r); trkEls.push({ r: r, nm: nm, f: f, m: m, so: so, fx: fx });
    });
    drawChain();
  }
  function drawChain() {
    var l = $("#chainL"); if (!l) return; l.textContent = S.chain.map(function (i) { return "ABCD"[i]; }).join(" ");
    var b = $("#chainOn"); b.textContent = S.chainOn ? "Catena ON" : "Catena OFF"; b.classList.toggle("on", S.chainOn);
  }
  function drawSeq() {
    var g = $("#seqGrid"); if (!g) return; var pp = perPage(), np = Math.ceil(nSteps() / pp); if (page >= np) page = 0;
    var pg = $("#pager"); pg.textContent = ""; if (np > 1) { pg.appendChild(h("span", "kl", "Passi")); for (var q = 0; q < np; q++) (function (q) { var b = btn((q * pp + 1) + "–" + Math.min(nSteps(), (q + 1) * pp), "ghost" + (q === page ? " on" : ""), function () { page = q; drawSeq(); }); pg.appendChild(b); })(q); }
    g.textContent = ""; cells = []; melCells = []; var pat = S.pats[S.cur], first = page * pp, last = Math.min(nSteps(), first + pp);
    g.style.setProperty("--n", last - first);
    P.TRACKS.forEach(function (t, ti) {
      var rowEl = h("div", "sg-r"), lab = h("button", "sg-l", t.n, { type: "button", "aria-label": "Ascolta " + t.n }); lab.classList.toggle("empty", t.kind === "user" && !P.clips[t.id]);
      on(lab, "click", function () { ZS.ensure(); var tr = P.TRACKS[ti], buf = tr.kind === "pad" ? ZS.sample(tr.id) : P.clips[tr.id] && P.clips[tr.id].buf; if (!buf) return ZS.toast("Carica un clip nel tab Clip e invialo qui"); var s = ZS.ctx.createBufferSource(); s.buffer = buf; s.connect(P.rig.drum); s.start(); });
      rowEl.appendChild(lab); var rc = [];
      for (var si = first; si < last; si++) (function (si) {
        var c = h("button", "sc v" + pat.d[ti][si] + (si % 4 === 0 ? " q" : ""), null, { type: "button", "aria-label": t.n + " passo " + (si + 1) }); on(c, "click", function () { ZS.ensure(); pat.d[ti][si] = (pat.d[ti][si] + 1) % 3; c.className = "sc v" + pat.d[ti][si] + (si % 4 === 0 ? " q" : "") + (c.classList.contains("now") ? " now" : ""); if (pat.d[ti][si] && !P.running()) { var tr = P.TRACKS[ti], buf = tr.kind === "pad" ? ZS.sample(tr.id) : P.clips[tr.id] && P.clips[tr.id].buf; if (buf) { var s = ZS.ctx.createBufferSource(), gg = ZS.ctx.createGain(); gg.gain.value = S.tv[ti].vol * (pat.d[ti][si] === 2 ? 1 : 0.68); s.buffer = buf; s.connect(gg); gg.connect(P.rig.drum); s.start(); } } });
        rowEl.appendChild(c); rc.push(c); cells[ti] = rc; })(si);
      g.appendChild(rowEl);
    });
    var ml = $("#melLane"); ml.textContent = ""; var mr = h("div", "sg-r mel-r"); mr.appendChild(h("span", "sg-l mel-l", "Synth")); ml.style.setProperty("--n", last - first);
    for (var mi = first; mi < last; mi++) (function (mi) { var c = h("button", "sc mc" + (mi === selStep ? " sel" : "") + (pat.m[mi] ? " on" : ""), fmtNote(pat.m[mi]), { type: "button", "aria-label": "Melodia passo " + (mi + 1) }); on(c, "click", function () { ZS.ensure(); selStep = mi; melCells.forEach(function (x) { x.c.classList.toggle("sel", x.i === mi); }); }); mr.appendChild(c); melCells.push({ c: c, i: mi }); })(mi);
    ml.appendChild(mr); drawNotes(); trkEls.forEach(function (t, i) { t.nm.classList.toggle("empty", P.TRACKS[i].kind === "user" && !P.clips[P.TRACKS[i].id]); });
  }
  function drawNotes() {
    var np = $("#notePick"); if (!np) return; np.textContent = ""; var lo = 12 * (melOct + 1), L = P.scaleNotes(lo, lo + 16);
    L.forEach(function (n) { np.appendChild(btn(P.noteName(n), "ghost nb" + (((n - S.scale.root) % 12 + 12) % 12 === 0 ? " root" : ""), function () { S.pats[S.cur].m[selStep] = n; var c = melCells.filter(function (x) { return x.i === selStep; })[0]; if (c) { c.c.textContent = fmtNote(n); c.c.classList.add("on"); } P.init(); P.noteOn(n, 0.8); setTimeout(function () { P.noteOff(n); }, 220); })); });
  }
  var lastPos = -2, lastBar = -1;
  function seqFrame() {
    if (mode === "prod") {
      var pos = P.pos(), bar = P.bar(); if (pos !== lastPos || bar !== lastBar) {
        var pp = perPage(); if (lastPos >= 0) { var ps = lastPos - page * pp; cells.forEach(function (r) { if (r && r[ps]) r[ps].classList.remove("now"); }); melCells.forEach(function (x) { x.c.classList.remove("now"); }); }
        if (pos >= 0) { var ci = pos - page * pp; cells.forEach(function (r) { if (r && r[ci]) r[ci].classList.add("now"); }); melCells.forEach(function (x) { x.c.classList.toggle("now", x.i === pos); }); }
        if (S.chainOn && bar !== lastBar && P.running()) { var want = S.chain[bar % S.chain.length]; if (want !== S.cur) { S.cur = want; $$(".pats .pb").forEach(function (x, j) { x.classList.toggle("on", j === want); }); drawSeq(); } }
        lastPos = pos; lastBar = bar;
      }
      var pl = $("#seqPlay"); if (!P.running() && pl.classList.contains("on")) { pl.textContent = "▶ Play"; pl.classList.remove("on"); }
    }
    requestAnimationFrame(seqFrame);
  }

  /* ====================================================================== SINTETIZZATORE */
  var SY = [
    ["semi2", "OSC2 ±", -24, 24, function (v) { return Math.round(v); }, function (x) { return x; }, function (x) { return (x > 0 ? "+" : "") + Math.round(x) + " st"; }, "#9b5cff"],
    ["det", "DETUNE", 0, 60, null, null, function (x) { return Math.round(x) + " ct"; }, "#9b5cff"],
    ["mix2", "OSC2", 0, 1, null, null, pct, "#9b5cff"],
    ["sub", "SUB", 0, 1, null, null, pct, "#9b5cff"],
    ["cut", "CUTOFF", 0, 1, function (v) { return 40 * Math.pow(300, v); }, function (x) { return Math.log(x / 40) / Math.log(300); }, function (x) { return x >= 1000 ? (x / 1000).toFixed(1) + " k" : Math.round(x) + " Hz"; }, "#5ee6ff"],
    ["res", "RISON.", 0.1, 18, null, null, function (x) { return "Q " + x.toFixed(1); }, "#5ee6ff"],
    ["fenv", "INVILUPPO", -4, 5, null, null, function (x) { return (x > 0 ? "+" : "") + x.toFixed(1) + " oct"; }, "#5ee6ff"],
    ["fdec", "DEC. FILTRO", 0.03, 2, null, null, function (x) { return x.toFixed(2) + " s"; }, "#5ee6ff"],
    ["key", "KEYTRACK", 0, 1, null, null, pct, "#5ee6ff"],
    ["a", "ATTACCO", 0.002, 3, null, null, secs, "#f5c36c"],
    ["d", "DECAY", 0.01, 3, null, null, secs, "#f5c36c"],
    ["s", "SUSTAIN", 0, 1, null, null, pct, "#f5c36c"],
    ["r", "RILASCIO", 0.01, 4, null, null, secs, "#f5c36c"],
    ["lr", "LFO", 0.1, 12, null, null, function (x) { return x.toFixed(1) + " Hz"; }, "#ff3d7f"],
    ["ld", "PROFONDITÀ", 0, 1, null, null, pct, "#ff3d7f"],
    ["drive", "DRIVE", 0, 1, null, null, pct, "#ff3d7f"]
  ];
  function pct(x) { return Math.round(x * 100) + "%"; }
  function secs(x) { return x < 1 ? Math.round(x * 1000) + " ms" : x.toFixed(2) + " s"; }
  var pianoOct = 3, kbEl = null, KB = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14 };
  function buildSynth() {
    var p = $("#synp"); p.appendChild(h("h2", "ph", "Sintetizzatore"));
    p.appendChild(h("p", "muted sm", "Due oscillatori, sub, filtro con inviluppo, LFO e drive. Suona la tastiera qui sotto o i tasti A W S E D F T G Y H U J K."));
    var pr = row("small"); pr.appendChild(h("span", "kl", "Preset"));
    var ps = sel(P.PRESETS.map(function (x, i) { return [i, x.name]; }).concat([[-1, "Personalizzato"]]), S.preset, function (v) { v = +v; if (v >= 0) { S.synth = JSON.parse(JSON.stringify(P.PRESETS[v].p)); S.preset = v; syncSynthUI(); P.refresh(); } }, "Preset del sintetizzatore"); ps.id = "synPreset"; pr.appendChild(ps);
    pr.appendChild(btn("Prova", "ghost", function () { var n = P.quantize(57); P.noteOn(n, 0.8); P.noteOn(n + 7, 0.7); setTimeout(function () { P.noteOff(n); P.noteOff(n + 7); }, 700); }, { title: "Suona un accordo di prova" }));
    p.appendChild(pr);
    var wr = row("small");
    var w1 = sel([["sine", "Sinusoide"], ["triangle", "Triangolo"], ["sawtooth", "Dente di sega"], ["square", "Quadra"]], S.synth.w1, function (v) { S.synth.w1 = v; custom(); }, "Forma d'onda oscillatore 1"); w1.id = "synW1";
    var w2 = sel([["sine", "Sinusoide"], ["triangle", "Triangolo"], ["sawtooth", "Dente di sega"], ["square", "Quadra"]], S.synth.w2, function (v) { S.synth.w2 = v; custom(); }, "Forma d'onda oscillatore 2"); w2.id = "synW2";
    var ft = sel([["lowpass", "Passa-basso"], ["highpass", "Passa-alto"], ["bandpass", "Passa-banda"]], S.synth.ft, function (v) { S.synth.ft = v; custom(); }, "Tipo di filtro"); ft.id = "synFt";
    var lt = sel([["pitch", "LFO → intonazione"], ["filter", "LFO → filtro"]], S.synth.lt, function (v) { S.synth.lt = v; custom(); }, "Destinazione LFO"); lt.id = "synLt";
    [["Osc 1", w1], ["Osc 2", w2], ["Filtro", ft], ["LFO", lt]].forEach(function (x) { var l = h("label", "selw"); l.appendChild(h("span", "kl", x[0])); l.appendChild(x[1]); wr.appendChild(l); }); p.appendChild(wr);
    var kn = h("div", "knobs synk");
    SY.forEach(function (d) { var to = d[4] || function (v) { return v; }, from = d[5] || function (x) { return x; }; kn.appendChild(ZS.knob({ id: "syn." + d[0], label: d[1], min: d[2], max: d[3], val: from(S.synth[d[0]]), def: from(P.PRESETS[0].p[d[0]]), accent: d[7], fmt: function (v) { return d[6](to(v)); }, cb: function (v, user) { if (!user) return; S.synth[d[0]] = to(v); custom(); P.refresh(); } })); });
    p.appendChild(kn);
    var vr = h("div", "knobs"); vr.appendChild(ZS.knob({ id: "syn.vol", label: "VOLUME", min: 0, max: 1, val: S.synthVol, def: 0.7, accent: "#3ddc97", fmt: pct, cb: function (v) { S.synthVol = v; P.refresh(); } }));
    var fw = h("div", "knob-w"), fxb = btn("FX", "fxs" + (S.synthSend ? " on" : ""), function () { S.synthSend = !S.synthSend; fxb.classList.toggle("on", S.synthSend); P.refresh(); }, { title: "Invia il synth agli effetti (echo e riverbero)" }); fw.appendChild(fxb); vr.appendChild(fw); p.appendChild(vr);

    var ar = h("div", "glass boxp arp"); ar.appendChild(h("h3", "", "Arpeggiatore")); var ar1 = row("small");
    var ab = btn(S.arp.on ? "Arp ON" : "Arp OFF", "ghost" + (S.arp.on ? " on" : ""), function () { S.arp.on = !S.arp.on; if (!S.arp.on) { P.allOff(); } ab.textContent = S.arp.on ? "Arp ON" : "Arp OFF"; ab.classList.toggle("on", S.arp.on); }, { id: "arpOn" }); ar1.appendChild(ab);
    ar1.appendChild(sel(Object.keys(P.ARP_MODES).map(function (k) { return [k, P.ARP_MODES[k]]; }), S.arp.mode, function (v) { S.arp.mode = v; }, "Modo arpeggiatore"));
    ar1.appendChild(sel([[2, "1/8"], [4, "1/16"]], S.arp.rate, function (v) { S.arp.rate = +v; }, "Velocità arpeggiatore"));
    ar1.appendChild(sel([[1, "1 ottava"], [2, "2 ottave"], [3, "3 ottave"]], S.arp.oct, function (v) { S.arp.oct = +v; }, "Ottave"));
    var hb = btn("Hold", "ghost" + (S.arp.hold ? " on" : ""), function () { S.arp.hold = !S.arp.hold; hb.classList.toggle("on", S.arp.hold); if (!S.arp.hold) { P.clearHold(); } }, { title: "Mantiene le note premute" }); ar1.appendChild(hb); ar.appendChild(ar1);
    ar.appendChild(h("p", "fine", "Con l'arpeggiatore acceso, le note che tieni premute vengono ripetute a tempo sul BPM del sequencer.")); p.appendChild(ar);

    var kr = row("small"); kr.appendChild(btn("Ottava −", "ghost", function () { pianoOct = Math.max(1, pianoOct - 1); drawPiano(); })); kr.appendChild(btn("Ottava +", "ghost", function () { pianoOct = Math.min(6, pianoOct + 1); drawPiano(); })); kr.appendChild(btn("Stop note", "ghost", function () { P.allOff(); }, { title: "Ferma tutte le note" })); p.appendChild(kr);
    kbEl = h("div", "piano", null, { id: "piano", role: "group", "aria-label": "Tastiera" }); p.appendChild(kbEl); drawPiano();
  }
  function custom() { S.preset = -1; var s = $("#synPreset"); if (s) s.value = "-1"; }
  function syncSynthUI() {
    SY.forEach(function (d) { var from = d[5] || function (x) { return x; }, c = CTL["syn." + d[0]]; if (c) c.set(from(S.synth[d[0]]), false, true); });
    $("#synW1").value = S.synth.w1; $("#synW2").value = S.synth.w2; $("#synFt").value = S.synth.ft; $("#synLt").value = S.synth.lt; var ps = $("#synPreset"); if (ps) ps.value = String(S.preset);
    if (CTL["syn.vol"]) CTL["syn.vol"].set(S.synthVol, false, true);
  }
  function drawPiano() {
    kbEl.textContent = ""; var octs = W.innerWidth < 760 ? 1 : 2, lo = 12 * (pianoOct + 1), wh = [0, 2, 4, 5, 7, 9, 11], total = octs * 7 + 1, k;
    kbEl.style.setProperty("--w", total);
    function key(n, black, idx) {
      var b = h("button", "pk " + (black ? "blk" : "wht"), null, { type: "button", "aria-label": P.noteName(n) }); b.dataset.n = n;
      on(b, "pointerdown", function (e) { if (e.button) return; ZS.ensure(); b.setPointerCapture(e.pointerId); b.classList.add("dn"); P.noteOn(n, 0.8); e.preventDefault(); });
      var up = function () { if (!b.classList.contains("dn")) return; b.classList.remove("dn"); P.noteOff(n); }; on(b, "pointerup", up); on(b, "pointercancel", up); on(b, "lostpointercapture", up);
      return b;
    }
    for (var o = 0; o < octs; o++) for (k = 0; k < 7; k++) { var n = lo + o * 12 + wh[k], wk = key(n, false); wk.style.gridColumn = (o * 7 + k + 1) + " / span 1"; kbEl.appendChild(wk); }
    var last = key(lo + octs * 12, false); last.style.gridColumn = (octs * 7 + 1) + " / span 1"; kbEl.appendChild(last);
    var blk = { 0: 1, 1: 3, 3: 6, 4: 8, 5: 10 }; // dopo il bianco k → semitono nero
    for (o = 0; o < octs; o++) Object.keys(blk).forEach(function (kk) { kk = +kk; var bn = lo + o * 12 + blk[kk], bk = key(bn, true); bk.style.left = "calc((" + (o * 7 + kk + 1) + " / " + total + ") * 100% - var(--bw) / 2)"; kbEl.appendChild(bk); });
  }
  function bindPianoKeys() {
    var down = {};
    D.addEventListener("keydown", function (e) {
      if (mode !== "prod" || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; var t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== "range") return;
      var k = e.key.toLowerCase();
      if (k === " " && (!t || t.tagName !== "BUTTON")) { e.preventDefault(); $("#seqPlay").click(); return; }
      if (!(k in KB) || $("#prod").getAttribute("data-tab") === "clip") return; if (W.innerWidth < 1100 && $("#prod").getAttribute("data-tab") !== "syn") return;
      var n = 12 * (pianoOct + 1) + KB[k]; down[k] = n; ZS.ensure(); P.noteOn(n, 0.8); var el = kbEl && kbEl.querySelector('[data-n="' + n + '"]'); if (el) el.classList.add("dn"); e.preventDefault();
    });
    D.addEventListener("keyup", function (e) { var k = e.key.toLowerCase(); if (!(k in down)) return; var n = down[k]; delete down[k]; P.noteOff(n); var el = kbEl && kbEl.querySelector('[data-n="' + n + '"]'); if (el) el.classList.remove("dn"); });
    W.addEventListener("blur", function () { P.allOff(); });
  }

  /* ====================================================================== CLIP: mic, editor, libreria */
  var C = { buf: null, name: "", sel: null, undo: [], src: null, t0: 0, from: 0, loop: false, peaks: null, pw: 0, cursor: 0 };
  var cv, cx, mic = { rec: null, stream: null, an: null, chunks: [], t0: 0, mon: null, raf: 0, ac: null, node: null };
  function setClip(buf, name, keepUndo) {
    stopPlay(); if (C.buf && keepUndo !== false) { C.undo.push({ buf: C.buf, name: C.name }); if (C.undo.length > 8) C.undo.shift(); }
    C.buf = buf; C.name = name || C.name || "Clip"; C.sel = null; C.peaks = null; C.cursor = 0; updClipUI();
  }
  function updClipUI() {
    var has = !!C.buf; $$(".needclip").forEach(function (b) { b.disabled = !has; }); $("#clipUndo").disabled = !C.undo.length;
    $("#clipInfo").textContent = has ? C.name + " · " + T.fmtT(C.buf.duration) + " · " + C.buf.numberOfChannels + " can. · " + Math.round(C.buf.sampleRate / 100) / 10 + " kHz · picco " + (20 * Math.log10(Math.max(1e-5, T.peak(C.buf)))).toFixed(1) + " dB" : "Nessun clip: registra dal microfono, carica un file o renderizza il ritmo.";
    $("#clipSel").textContent = C.sel ? "Selezione " + T.fmtT(C.sel.a) + " → " + T.fmtT(C.sel.b) + " (" + (C.sel.b - C.sel.a).toFixed(2) + " s)" : (has ? "Trascina sulla forma d'onda per selezionare." : "");
    drawClip();
  }
  function drawClip() {
    if (!cv || mode !== "prod" || cv.offsetParent === null) return; var r = Math.min(2, W.devicePixelRatio || 1), w = Math.max(10, Math.floor(cv.clientWidth * r)), hh = Math.max(10, Math.floor(cv.clientHeight * r)); if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; C.peaks = null; }
    cx.clearRect(0, 0, w, hh); cx.fillStyle = "rgba(0,0,0,.35)"; cx.fillRect(0, 0, w, hh);
    if (!C.buf) { cx.fillStyle = "rgba(180,163,204,.6)"; cx.font = (13 * r) + "px sans-serif"; cx.textAlign = "center"; cx.fillText("Nessun clip", w / 2, hh / 2); return; }
    if (!C.peaks || C.pw !== w) { C.peaks = T.peaks(C.buf, w); C.pw = w; }
    var mid = hh / 2, pk = C.peaks; cx.fillStyle = "#9b5cff"; for (var x = 0; x < w; x++) { var mn = pk[x * 2], mx = pk[x * 2 + 1]; cx.fillRect(x, mid - mx * mid * 0.95, 1, Math.max(1, (mx - mn) * mid * 0.95)); }
    var dur = C.buf.duration;
    if (C.sel) { var a = C.sel.a / dur * w, b = C.sel.b / dur * w; cx.fillStyle = "rgba(245,195,108,.22)"; cx.fillRect(a, 0, b - a, hh); cx.fillStyle = "#f5c36c"; cx.fillRect(a - 1, 0, 2 * r, hh); cx.fillRect(b - 1, 0, 2 * r, hh); }
    var cur = C.src ? C.from + (ZS.ctx.currentTime - C.t0) : C.cursor; if (C.src && C.loop && C.sel) { var L = C.sel.b - C.sel.a; cur = C.sel.a + ((cur - C.sel.a) % L + L) % L; }
    if (cur > 0 && cur <= dur) { cx.fillStyle = "#fff"; cx.fillRect(cur / dur * w, 0, 2 * r, hh); }
  }
  function clipFrame() { if (mode === "prod" && cv && cv.offsetParent !== null && (C.src || mic.rec)) { drawClip(); if (mic.rec) $("#micT").textContent = T.fmtT((Date.now() - mic.t0) / 1000); } requestAnimationFrame(clipFrame); }
  function stopPlay() { if (C.src) { try { C.src.onended = null; C.src.stop(); } catch (e) {} C.src = null; } var b = $("#clipPlay"); if (b) { b.textContent = "▶ Ascolta"; b.classList.remove("on"); } }
  function playClip() {
    if (!C.buf) return; ZS.init(); if (C.src) return stopPlay(); var ctx = ZS.ctx; if (ctx.state === "suspended") ctx.resume();
    var a = C.sel ? C.sel.a : C.cursor, b = C.sel ? C.sel.b : C.buf.duration; if (b - a < 0.02 || a >= C.buf.duration - 0.02) a = 0, b = C.buf.duration;
    var s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = C.buf; g.gain.value = 0.9; s.connect(g); g.connect(ctx.destination);
    if (C.loop && C.sel) { s.loop = true; s.loopStart = a; s.loopEnd = b; s.start(0, a); } else s.start(0, a, b - a);
    C.src = s; C.from = a; C.t0 = ctx.currentTime; s.onended = function () { if (C.src === s) { C.src = null; C.cursor = 0; var pb = $("#clipPlay"); pb.textContent = "▶ Ascolta"; pb.classList.remove("on"); drawClip(); } };
    var pb = $("#clipPlay"); pb.textContent = "■ Stop"; pb.classList.add("on");
  }
  function selRange() { return C.sel && C.sel.b - C.sel.a > 0.005 ? [C.sel.a, C.sel.b] : null; }
  function op(fn, label) { return function () { if (!C.buf) return; try { var r = fn(C.buf, selRange()); if (!r) return ZS.toast("Operazione non possibile"); if (r !== C.buf) { var keep = C.sel; setClip(r, C.name); if (label === "keep" && keep) C.sel = keep; updClipUI(); } } catch (e) { ZS.toast("Operazione non riuscita"); } }; }
  function buildClip() {
    var p = $("#clipp"); p.appendChild(h("h2", "ph", "Clip: microfono, modifica, esporta"));
    p.appendChild(h("p", "muted sm", "Registra la voce o un suono, ritaglia, rifinisci e mandalo ai deck, al sequencer o alla pubblicazione. Resta tutto sul tuo dispositivo finché non pubblichi tu."));
    var mr = row("small mic"); var rb = btn("● Microfono", "rec", function () { toggleMic(rb); }, { id: "micBtn" }); mr.appendChild(rb); mr.appendChild(h("span", "rec-t", "00:00.0", { id: "micT" }));
    var mon = h("label", "check"); var mc = h("input", "", null, { type: "checkbox", id: "micMon" }); mon.appendChild(mc); mon.appendChild(h("span", "", " Ascolto in cuffia")); mr.appendChild(mon); on(mc, "change", function () { if (mic.mon) mic.mon.gain.value = mc.checked ? 1 : 0; }); p.appendChild(mr);
    p.appendChild(h("canvas", "mic-vu", null, { id: "micVU", width: "300", height: "8", "aria-hidden": "true" }));
    p.appendChild(h("p", "guard", "", { id: "micMsg", role: "status" }));
    p.appendChild(h("p", "fine", "L'ascolto in cuffia va usato solo con le cuffie: con gli altoparlanti si crea un fischio."));
    var src = row("small"); var fi = h("input", "", null, { type: "file", accept: "audio/*,.wav,.mp3,.m4a,.ogg,.webm", hidden: "" });
    src.appendChild(btn("Carica file", "ghost", function () { fi.click(); })); src.appendChild(fi);
    on(fi, "change", function () { var f = fi.files[0]; fi.value = ""; if (!f) return; if (f.size > 60 * 1024 * 1024) return ZS.toast("File troppo grande (massimo 60 MB)"); ZS.init(); T.decode(f).then(function (b) { setClip(b, f.name.replace(/\.[^.]+$/, "").slice(0, 40)); }).catch(function () { ZS.toast("Formato non leggibile dal browser"); }); });
    src.appendChild(btn("Ultimo mix registrato", "ghost", function () { var r = ZS.rec.last; if (!r) return ZS.toast("Nessun mix registrato: usa REC nel tab Master o in modalità DJ"); T.decode(r.blob).then(function (b) { setClip(b, "Mix registrato"); }).catch(function () { ZS.toast("Registrazione non leggibile"); }); }));
    p.appendChild(src);
    cv = h("canvas", "clipcv", null, { id: "clipCv", role: "img", "aria-label": "Forma d'onda del clip" }); cx = cv.getContext("2d"); p.appendChild(cv);
    p.appendChild(h("p", "fine", "", { id: "clipInfo" })); p.appendChild(h("p", "fine sel", "", { id: "clipSel" }));
    bindCanvas();
    var tr = row("small"); tr.appendChild(btn("▶ Ascolta", "needclip primary", playClip, { id: "clipPlay" }));
    var lp = h("label", "check"), lc = h("input", "", null, { type: "checkbox" }); lp.appendChild(lc); lp.appendChild(h("span", "", " Loop selezione")); on(lc, "change", function () { C.loop = lc.checked; if (C.src) { stopPlay(); playClip(); } }); tr.appendChild(lp);
    tr.appendChild(btn("Seleziona tutto", "ghost needclip", function () { if (C.buf) { C.sel = { a: 0, b: C.buf.duration }; updClipUI(); } })); p.appendChild(tr);
    var ed = row("small edit");
    function e(label, fn, keep, title) { var b = btn(label, "ghost needclip", op(fn, keep), { title: title || "" }); ed.appendChild(b); return b; }
    e("Ritaglia", function (b, r) { return r ? T.slice(b, r[0], r[1]) : null; }, null, "Tieni solo la selezione");
    e("Taglia via", function (b, r) { return r ? T.cut(b, r[0], r[1]) : null; }, null, "Elimina la selezione");
    e("Silenzio", function (b, r) { return r ? T.gain(b, 0, r[0], r[1]) : null; }, "keep", "Azzera la selezione");
    e("Dissolvenza in", function (b, r) { var a = r ? r[0] : 0, z = r ? r[1] : Math.min(b.duration, 0.5); return T.fade(b, a, z, 1); }, "keep", "Sulla selezione, o primo mezzo secondo");
    e("Dissolvenza out", function (b, r) { var a = r ? r[0] : Math.max(0, b.duration - 0.5), z = r ? r[1] : b.duration; return T.fade(b, a, z, -1); }, "keep", "Sulla selezione, o ultimo mezzo secondo");
    e("Normalizza", function (b) { return T.normalize(b, -1); }, null, "Porta il picco a −1 dB");
    e("+3 dB", function (b, r) { return T.gain(b, 1.4125, r && r[0], r && r[1]); }, "keep");
    e("−3 dB", function (b, r) { return T.gain(b, 0.7079, r && r[0], r && r[1]); }, "keep");
    e("Inverti", function (b, r) { return T.reverse(b, r && r[0], r && r[1]); }, "keep");
    e("Togli silenzi ai lati", function (b) { return T.silenceTrim(b, -48); }, null);
    e("Mono", function (b) { return T.toMono(b); }, null);
    var un = btn("Annulla", "ghost", function () { var u = C.undo.pop(); if (u) { stopPlay(); C.buf = u.buf; C.name = u.name; C.sel = null; C.peaks = null; updClipUI(); } }, { id: "clipUndo" }); ed.appendChild(un); p.appendChild(ed);

    var an = row("small"); an.appendChild(btn("Analizza BPM e tonalità", "ghost needclip", function (ev, b) {
      b.disabled = true; var out = $("#clipAn"); out.textContent = "Analisi in corso…"; var buf = C.buf;
      ZS.detectBPM(buf).then(function (r) { var k = null; try { k = T.detectKey(buf); } catch (e) {} out.textContent = "BPM " + (r.bpm ? r.bpm.toFixed(1) : "—") + (r.conf != null ? " (affidabilità " + Math.round(r.conf * 100) + "%)" : "") + " · Tonalità " + (k ? k.name + " · Camelot " + k.camelot + " (affid. " + Math.round(k.conf * 100) + "%)" : "—"); C.lastBpm = r.bpm; C.lastKey = k; $("#clipUseBpm").hidden = !r.bpm; $("#clipUseKey").hidden = !k; b.disabled = false; }).catch(function () { out.textContent = "Analisi non riuscita su questo audio."; b.disabled = false; });
    })); an.appendChild(btn("BPM → sequencer", "ghost", function () { if (C.lastBpm) { S.bpm = clamp(Math.round(C.lastBpm), 40, 220); $("#seqBpm").value = S.bpm; ZS.toast("BPM " + S.bpm); } }, { id: "clipUseBpm", hidden: "" }));
    an.appendChild(btn("Tonalità → scala", "ghost", function () { if (C.lastKey) { S.scale.root = C.lastKey.root; S.scale.type = C.lastKey.minor ? "min" : "maj"; var sc = $$("#seqp .scalerow select"); if (sc[0]) sc[0].value = String(S.scale.root); if (sc[1]) sc[1].value = S.scale.type; drawNotes(); ZS.toast("Scala: " + C.lastKey.name); } }, { id: "clipUseKey", hidden: "" })); p.appendChild(an);
    p.appendChild(h("p", "fine", "", { id: "clipAn" }));

    p.appendChild(h("h3", "", "Invia a")); var sd = row("small");
    sd.appendChild(btn("Deck A", "ghost needclip", function () { ZS.loadBuffer("A", C.buf, C.name, "clip|" + C.name + "|" + C.buf.length).then(function () { ZS.toast("Caricato nel Deck A"); }); }));
    sd.appendChild(btn("Deck B", "ghost needclip", function () { ZS.loadBuffer("B", C.buf, C.name, "clip|" + C.name + "|" + C.buf.length).then(function () { ZS.toast("Caricato nel Deck B"); }); }));
    ["s1", "s2"].forEach(function (id, i) { sd.appendChild(btn("Sequencer · Clip " + (i + 1), "ghost needclip", function () { var b = C.buf; if (b.duration > 8) return ZS.toast("Per il sequencer il clip deve durare al massimo 8 s: ritaglialo"); P.clips[id] = { buf: b, name: C.name }; drawSeq(); ZS.toast("Pronto: riga «Clip " + (i + 1) + "» del sequencer"); })); });
    p.appendChild(sd);
    p.appendChild(h("h3", "", "Esporta")); var ex = row("small"); var fm = sel([["wav", "WAV 16 bit"], ["mp3-128", "MP3 128 kbps"], ["mp3-192", "MP3 192 kbps"], ["mp3-256", "MP3 256 kbps"]], "wav", function () {}, "Formato di esportazione"); fm.id = "expFmt"; ex.appendChild(fm);
    ex.appendChild(btn("Scarica", "primary needclip", function (ev, b) { exportClip(fm.value, b).then(function (bl) { if (bl) T.download(bl, "z-sound-" + slug(C.name) + "." + (fm.value === "wav" ? "wav" : "mp3")); }); }, { id: "expGo" }));
    ex.appendChild(btn("Salva in libreria", "ghost needclip", function (ev, b) { b.disabled = true; var bl = ZS.encodeWav(C.buf); OVLib.put("audio", C.name, bl, { dur: C.buf.duration, sr: C.buf.sampleRate, from: "z-sound" }).then(function () { ZS.toast("Salvato nella libreria di questo dispositivo"); drawLib(); }).catch(function (e) { ZS.toast(e.message || "Salvataggio non riuscito"); }).then(function () { b.disabled = false; }); }));
    ex.appendChild(btn("Pubblica…", "ghost needclip", function (ev, b) { exportClip("mp3-192", b).then(function (bl) { if (bl) goPublish(bl, "audio/mpeg"); }); }, { title: "Prepara un MP3 e apri la pubblicazione nel profilo" }));
    p.appendChild(ex); p.appendChild(h("p", "guard", "", { id: "expMsg", role: "status" }));
    p.appendChild(h("h3", "", "Libreria su questo dispositivo")); p.appendChild(h("div", "lib", null, { id: "libList" })); p.appendChild(h("p", "fine", "La libreria vive nel browser di questo dispositivo (non sul server): se cancelli i dati del sito, sparisce.", { id: "libNote" }));
    drawLib(); updClipUI();
  }
  function slug(s) { return String(s || "clip").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "clip"; }
  function exportClip(f, b) {
    if (!C.buf) return Promise.resolve(null); var m = $("#expMsg"); if (busy.exp) return Promise.resolve(null); busy.exp = 1; if (b) b.disabled = true;
    var p = f === "wav" ? Promise.resolve(ZS.encodeWav(C.buf)) : T.mp3(C.buf, +f.split("-")[1], function (x) { msg(m, "Codifica MP3… " + Math.round(x * 100) + "%"); });
    return p.then(function (bl) { msg(m, (f === "wav" ? "WAV" : "MP3") + " pronto · " + (bl.size / 1024 / 1024).toFixed(2) + " MB", "ok"); return bl; }).catch(function (e) { msg(m, e.message || "Esportazione non riuscita", "bad"); return null; }).then(function (bl) { busy.exp = 0; if (b) b.disabled = false; return bl; });
  }
  function goPublish(blob, mime) {
    if (blob.size > 25 * 1024 * 1024) return ZS.toast("Troppo grande per la pubblicazione (massimo 25 MB): ritaglia o abbassa il bitrate");
    if (!ZS.setPublishSource) return ZS.toast("Pubblicazione non disponibile");
    ZS.setPublishSource({ blob: blob, mime: mime, name: C.name || "Clip", dur: C.buf ? C.buf.duration : 0 }); setMode("dj"); $("#studio").setAttribute("data-tab", "pub"); $$("#tabs button").forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-tab") === "pub"); }); location.hash = "#pubblica"; var pp = $("#pubp"); if (pp && pp.scrollIntoView) pp.scrollIntoView();
  }
  ZS.goPublish = goPublish;
  function drawLib() {
    var l = $("#libList"); if (!l) return; OVLib.list("audio").then(function (a) {
      l.textContent = ""; if (!a.length) { l.appendChild(h("p", "fine", "Ancora nessun clip salvato.")); return; }
      a.slice(0, 30).forEach(function (it) { var r = h("div", "lib-r"); r.appendChild(h("span", "lib-n", it.name)); r.appendChild(h("small", "", (it.meta && it.meta.dur ? Math.round(it.meta.dur) + " s · " : "") + (it.size / 1024 / 1024).toFixed(1) + " MB"));
        r.appendChild(btn("Apri", "ghost xs", function () { T.decode(it.blob).then(function (b) { setClip(b, it.name); }).catch(function () { ZS.toast("Clip non leggibile"); }); }));
        r.appendChild(btn("Elimina", "ghost xs", function () { OVLib.del(it.id).then(drawLib); })); l.appendChild(r); });
    }).catch(function (e) { l.textContent = ""; l.appendChild(h("p", "fine", e.message || "Libreria non disponibile.")); });
  }
  function bindCanvas() {
    var drag = null; function tx(e) { var r = cv.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * (C.buf ? C.buf.duration : 0); }
    on(cv, "pointerdown", function (e) { if (!C.buf) return; cv.setPointerCapture(e.pointerId); var t = tx(e), px = 14 / cv.getBoundingClientRect().width * C.buf.duration; if (C.sel && Math.abs(t - C.sel.a) < px) drag = { fix: C.sel.b }; else if (C.sel && Math.abs(t - C.sel.b) < px) drag = { fix: C.sel.a }; else drag = { fix: t, new: true, t0: t }; e.preventDefault(); });
    on(cv, "pointermove", function (e) { if (!drag || !C.buf) return; var t = tx(e); if (drag.new && Math.abs(t - drag.t0) < C.buf.duration / cv.clientWidth * 3) return; C.sel = { a: Math.min(t, drag.fix), b: Math.max(t, drag.fix) }; drag.new = false; updSel(); });
    var end = function (e) { if (!drag) return; if (drag.new) { C.sel = null; C.cursor = tx(e); } drag = null; updClipUI(); }; on(cv, "pointerup", end); on(cv, "pointercancel", end);
    on(cv, "dblclick", function () { if (C.buf) { C.sel = { a: 0, b: C.buf.duration }; updClipUI(); } });
    function updSel() { $("#clipSel").textContent = C.sel ? "Selezione " + T.fmtT(C.sel.a) + " → " + T.fmtT(C.sel.b) + " (" + (C.sel.b - C.sel.a).toFixed(2) + " s)" : ""; drawClip(); }
  }
  /* microfono */
  function micMsg(t, c) { msg($("#micMsg"), t, c); }
  function toggleMic(b) {
    if (mic.rec) { return stopMic(b); }
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || !W.MediaRecorder) return micMsg("Questo browser non può registrare dal microfono.", "bad");
    ZS.init(); micMsg("Chiedo il permesso del microfono…");
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (st) {
      var ctx = ZS.ctx; mic.stream = st; var srcN = ctx.createMediaStreamSource(st); mic.an = ctx.createAnalyser(); mic.an.fftSize = 512; srcN.connect(mic.an); mic.node = srcN;
      mic.mon = ctx.createGain(); mic.mon.gain.value = $("#micMon").checked ? 1 : 0; srcN.connect(mic.mon); mic.mon.connect(ctx.destination);
      var mime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].filter(function (m) { return W.MediaRecorder.isTypeSupported(m); })[0] || "";
      mic.chunks = []; mic.rec = new W.MediaRecorder(st, mime ? { mimeType: mime } : undefined); mic.mime = mic.rec.mimeType || mime;
      mic.rec.ondataavailable = function (e) { if (e.data && e.data.size) mic.chunks.push(e.data); }; mic.rec.start(300); mic.t0 = Date.now();
      b.textContent = "■ Stop"; b.classList.add("on"); micMsg("Sto registrando…", "ok"); micVU();
      mic.auto = setTimeout(function () { if (mic.rec) stopMic(b); }, 5 * 60 * 1000);
    }).catch(function (e) { var n = e && e.name; micMsg(n === "NotAllowedError" || n === "SecurityError" ? "Microfono non consentito: abilitalo nelle impostazioni del sito e riprova." : n === "NotFoundError" ? "Nessun microfono trovato su questo dispositivo." : "Microfono non disponibile (" + (n || "errore") + ").", "bad"); });
  }
  function micVU() {
    var c = $("#micVU"), g = c.getContext("2d"), buf = new Uint8Array(mic.an.fftSize);
    (function loop() { if (!mic.rec) { g.clearRect(0, 0, c.width, c.height); return; } mic.an.getByteTimeDomainData(buf); var p = 0; for (var i = 0; i < buf.length; i++) { var v = Math.abs(buf[i] - 128) / 128; if (v > p) p = v; } g.clearRect(0, 0, c.width, c.height); g.fillStyle = p > 0.9 ? "#ff6b88" : "#3ddc97"; g.fillRect(0, 0, c.width * Math.min(1, p * 1.2), c.height); requestAnimationFrame(loop); })();
  }
  function stopMic(b) {
    clearTimeout(mic.auto); var rec = mic.rec; mic.rec = null; b.textContent = "● Microfono"; b.classList.remove("on");
    rec.onstop = function () {
      try { mic.stream.getTracks().forEach(function (t) { t.stop(); }); mic.node.disconnect(); mic.mon.disconnect(); } catch (e) {}
      var sec = (Date.now() - mic.t0) / 1000, blob = new Blob(mic.chunks, { type: mic.mime || "audio/webm" }); if (!blob.size) return micMsg("Registrazione vuota.", "bad");
      micMsg("Decodifico la registrazione…"); T.decode(blob).then(function (buf) { setClip(buf, "Registrazione " + T.stamp()); micMsg("Fatto: " + sec.toFixed(1) + " s registrati.", "ok"); }).catch(function () { micMsg("Registrazione non leggibile dal browser.", "bad"); });
    };
    rec.stop();
  }

  /* ====================================================================== MASTER / ESPORTA / PROGETTO */
  function buildExport() {
    var p = $("#expp"); p.appendChild(h("h2", "ph", "Master, render e progetto"));
    p.appendChild(h("h3", "", "Compressore del master")); var k = h("div", "knobs");
    k.appendChild(ZS.knob({ id: "mst.thr", label: "SOGLIA", min: -60, max: 0, val: S.comp.thr, def: 0, accent: "#5ee6ff", fmt: function (v) { return Math.round(v) + " dB"; }, cb: function (v, u) { if (u) { S.comp.thr = v; P.refresh(); } } }));
    k.appendChild(ZS.knob({ id: "mst.ratio", label: "RAPPORTO", min: 1, max: 20, val: S.comp.ratio, def: 1, accent: "#5ee6ff", fmt: function (v) { return v < 1.05 ? "OFF" : v.toFixed(1) + ":1"; }, cb: function (v, u) { if (u) { S.comp.ratio = v; P.refresh(); } } }));
    k.appendChild(ZS.knob({ id: "mst.att", label: "ATTACCO", min: 0.001, max: 0.2, val: S.comp.att, def: 0.01, accent: "#5ee6ff", fmt: function (v) { return Math.round(v * 1000) + " ms"; }, cb: function (v, u) { if (u) { S.comp.att = v; P.refresh(); } } }));
    k.appendChild(ZS.knob({ id: "mst.rel", label: "RILASCIO", min: 0.02, max: 1, val: S.comp.rel, def: 0.2, accent: "#5ee6ff", fmt: function (v) { return Math.round(v * 1000) + " ms"; }, cb: function (v, u) { if (u) { S.comp.rel = v; P.refresh(); } } }));
    k.appendChild(ZS.knob({ id: "mst.mk", label: "GUADAGNO", min: 0, max: 12, val: S.comp.makeup, def: 0, accent: "#f5c36c", fmt: function (v) { return "+" + v.toFixed(1) + " dB"; }, cb: function (v, u) { if (u) { S.comp.makeup = v; P.refresh(); } } }));
    p.appendChild(k); p.appendChild(h("p", "fine", "Agisce su tutto il master (deck, pad, ritmo, synth) ed è incluso nel render. Echo e riverbero si regolano nel tab FX della modalità DJ." ));
    var grd = h("p", "fine", "", { id: "grRead" }); p.appendChild(grd);
    p.appendChild(h("h3", "", "Render del ritmo")); var rr = row("small");
    var bs = sel([[1, "1 battuta"], [2, "2 battute"], [4, "4 battute"], [8, "8 battute"], ["ch", "Catena intera"]], 4, function () {}, "Quante battute renderizzare"); bs.id = "rndBars"; rr.appendChild(bs);
    rr.appendChild(btn("Renderizza nel Clip", "primary", function (ev, b) {
      if (busy.rnd) return; if (!P.hasContent()) return msg($("#rndMsg"), "Il ritmo è vuoto: aggiungi qualche passo nel tab Ritmo.", "bad");
      var bars = bs.value === "ch" ? Math.max(1, S.chain.length) : +bs.value; if (bs.value === "ch" && !S.chainOn) { S.chainOn = true; drawChain(); }
      busy.rnd = 1; b.disabled = true; msg($("#rndMsg"), "Render in corso…");
      P.render(bars, 2).then(function (buf) { var t0 = ZS.tools.peak(buf); setClip(buf, "Ritmo " + S.bpm + " BPM"); msg($("#rndMsg"), "Pronto: " + buf.duration.toFixed(1) + " s, picco " + (20 * Math.log10(Math.max(1e-5, t0))).toFixed(1) + " dB. Lo trovi nel tab Clip: modifica, scarica WAV o MP3, pubblica.", "ok"); setPTab("clip"); }).catch(function () { msg($("#rndMsg"), "Render non riuscito su questo dispositivo.", "bad"); }).then(function () { busy.rnd = 0; b.disabled = false; });
    }, { id: "rndGo" })); p.appendChild(rr); p.appendChild(h("p", "guard", "", { id: "rndMsg", role: "status" }));
    p.appendChild(h("h3", "", "Registra il master dal vivo")); var rc = row("small"); var rb = btn("● REC master", "rec", function () {
      if (!ZS.rec.supported()) return ZS.toast("MediaRecorder non supportato");
      if (!ZS.rec.mr) { ZS.rec.start(); rb.textContent = "■ Stop"; rb.classList.add("on"); } else { rb.disabled = true; ZS.rec.stop().then(function (r) { rb.disabled = false; rb.textContent = "● REC master"; rb.classList.remove("on"); if (!r || !r.blob.size) return; return T.decode(r.blob).then(function (b) { setClip(b, "Master " + T.stamp()); setPTab("clip"); }); }).catch(function () { rb.disabled = false; ZS.toast("Registrazione non leggibile"); }); }
    }, { id: "mstRec" }); rc.appendChild(rb); p.appendChild(rc); p.appendChild(h("p", "fine", "Registra quello che suoni in diretta (synth, ritmo, pad, deck) e lo apre nel Clip."));
    p.appendChild(h("h3", "", "Progetto")); var pj = row("small"); var fi = h("input", "", null, { type: "file", accept: ".json,application/json,.zsound", hidden: "" });
    var inc = h("label", "check"); var ic = h("input", "", null, { type: "checkbox", id: "pjClips", checked: "" }); inc.appendChild(ic); inc.appendChild(h("span", "", " Includi i clip (mono, fino a 4 MB ciascuno)"));
    pj.appendChild(btn("Salva progetto", "primary", function (ev, b) { b.disabled = true; P.toFile(ic.checked).then(function (bl) { T.download(bl, "z-sound-progetto-" + T.stamp() + ".zsound.json"); msg($("#pjMsg"), "Progetto salvato come file (" + Math.round(bl.size / 1024) + " KB).", "ok"); }).catch(function () { msg($("#pjMsg"), "Salvataggio non riuscito.", "bad"); }).then(function () { b.disabled = false; }); }, { id: "pjSave" }));
    pj.appendChild(btn("Apri progetto", "ghost", function () { fi.click(); })); pj.appendChild(fi);
    on(fi, "change", function () { var f = fi.files[0]; fi.value = ""; if (!f) return; P.loadFile(f).then(function () { resyncAll(); msg($("#pjMsg"), "Progetto caricato.", "ok"); }).catch(function (e) { msg($("#pjMsg"), e.message || "Progetto non valido.", "bad"); }); });
    pj.appendChild(btn("Salva nel browser", "ghost", function () { P.toFile(false).then(function (bl) { return bl.text(); }).then(function (t) { try { W.localStorage.setItem("zs-project", t); msg($("#pjMsg"), "Salvato nel browser (senza clip).", "ok"); } catch (e) { msg($("#pjMsg"), "Spazio del browser pieno.", "bad"); } }); }));
    pj.appendChild(btn("Ripristina dal browser", "ghost", function () { var t = null; try { t = W.localStorage.getItem("zs-project"); } catch (e) {} if (!t) return msg($("#pjMsg"), "Niente di salvato nel browser.", "bad"); ZS.init(); try { P.fromObject(JSON.parse(t)).then(function () { resyncAll(); msg($("#pjMsg"), "Ripristinato.", "ok"); }); } catch (e) { msg($("#pjMsg"), "Dati non validi.", "bad"); } }));
    (function () { var nb = btn("Nuovo", "ghost", function () { if (!nb.dataset.arm) { nb.dataset.arm = "1"; nb.textContent = "Conferma: cancella tutto"; setTimeout(function () { delete nb.dataset.arm; nb.textContent = "Nuovo"; }, 4000); return; } delete nb.dataset.arm; nb.textContent = "Nuovo"; P.stop(); P.reset(); P.clips.s1 = P.clips.s2 = null; resyncAll(); msg($("#pjMsg"), "Nuovo progetto.", "ok"); }); pj.appendChild(nb); })();
    p.appendChild(pj); p.appendChild(h("p", "guard", "", { id: "pjMsg", role: "status" }));
    p.appendChild(h("p", "fine", "Il file contiene solo i tuoi dati musicali (ritmo, melodia, synth, master). Nessun campione di terzi."));
    setInterval(function () { if (mode === "prod" && ZS.E.comp && S.comp.ratio > 1.05) grd.textContent = "Riduzione di guadagno: " + ZS.E.comp.reduction.toFixed(1) + " dB"; else grd.textContent = ""; }, 400);
  }
  function resyncAll() {
    $("#seqBpm").value = S.bpm; $("#seqSteps").textContent = S.steps + " passi"; $$(".pats .pb").forEach(function (x, j) { x.classList.toggle("on", j === S.cur); });
    var set = function (id, v) { if (CTL[id]) CTL[id].set(v, false, true); }; set("seq.swing", S.swing); set("seq.gate", S.gate); set("seq.drum", S.drumVol); set("syn.vol", S.synthVol);
    set("mst.thr", S.comp.thr); set("mst.ratio", S.comp.ratio); set("mst.att", S.comp.att); set("mst.rel", S.comp.rel); set("mst.mk", S.comp.makeup);
    syncSynthUI(); trkEls.forEach(function (t, i) { t.f.value = S.tv[i].vol; t.m.classList.toggle("on", S.tv[i].mute); t.so.classList.toggle("on", S.tv[i].solo); t.fx.classList.toggle("on", S.tv[i].send); });
    var sc = $$("#seqp .scalerow select"); if (sc[0]) sc[0].value = String(S.scale.root); if (sc[1]) sc[1].value = S.scale.type;
    $("#arpOn").textContent = S.arp.on ? "Arp ON" : "Arp OFF"; $("#arpOn").classList.toggle("on", S.arp.on);
    var ar = $$("#synp .arp select"); if (ar[0]) ar[0].value = S.arp.mode; if (ar[1]) ar[1].value = String(S.arp.rate); if (ar[2]) ar[2].value = String(S.arp.oct);
    drawChain(); drawSeq();
  }

  /* ---------- avvio ---------- */
  function init() {
    if (!$("#prod")) return;
    on($("#modebar"), "click", function (e) { var b = e.target.closest("button[data-mode]"); if (b) { ZS.ensure(); setMode(b.getAttribute("data-mode")); } });
    $$("#ptabs button").forEach(function (b) { on(b, "click", function () { setPTab(b.getAttribute("data-tab")); }); });
    buildSeq(); buildSynth(); buildClip(); buildExport(); bindPianoKeys(); drawSeq(); requestAnimationFrame(seqFrame); requestAnimationFrame(clipFrame);
    var rz; on(W, "resize", function () { clearTimeout(rz); rz = setTimeout(function () { if (mode === "prod") { drawSeq(); drawPiano(); C.peaks = null; drawClip(); } }, 150); });
    var m = null; try { m = W.sessionStorage.getItem("zs-mode"); } catch (e) {} if (/[?&]prod\b/.test(location.search) || m === "prod") setMode("prod");
  }
  ZS.prodTest = { C: C, setClip: setClip, setMode: setMode, setPTab: setPTab };
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", init); else init();
})(window);
