/* Z-Sound · produzione: sequencer a step, sintetizzatore, arpeggiatore, render offline e progetto.
   Tutto sintetico, generato nel browser: nessun campione di terzi. © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var ZS = W.ZS, clamp = ZS.clamp;
  var P = ZS.P = {};
  var NPAT = 4, MAXSTEPS = 32;
  P.TRACKS = ZS.PADS.map(function (p) { return { id: p.id, n: p.n, kind: "pad" }; }).concat([{ id: "s1", n: "Clip 1", kind: "user" }, { id: "s2", n: "Clip 2", kind: "user" }]);
  P.clips = { s1: null, s2: null };   // { buf, name }
  P.SCALES = { min: ["Minore", [0, 2, 3, 5, 7, 8, 10]], maj: ["Maggiore", [0, 2, 4, 5, 7, 9, 11]], pmin: ["Pentatonica minore", [0, 3, 5, 7, 10]], pmaj: ["Pentatonica maggiore", [0, 2, 4, 7, 9]], dor: ["Dorica", [0, 2, 3, 5, 7, 9, 10]], blu: ["Blues", [0, 3, 5, 6, 7, 10]], cro: ["Cromatica", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]] };
  P.ARP_MODES = { up: "Su", down: "Giù", ud: "Su e giù", rnd: "Casuale" };

  /* ---------- sintetizzatore: parametri, limiti, preset ---------- */
  var WAVES = ["sine", "triangle", "sawtooth", "square"], FTYPES = ["lowpass", "highpass", "bandpass"], LTO = ["pitch", "filter"];
  P.SYN_SCHEMA = { w1: WAVES, w2: WAVES, semi2: [-24, 24], det: [0, 60], mix2: [0, 1], sub: [0, 1], ft: FTYPES, cut: [40, 12000], res: [0.1, 18], fenv: [-4, 5], fdec: [0.03, 2], key: [0, 1], a: [0.002, 3], d: [0.01, 3], s: [0, 1], r: [0.01, 4], lr: [0.1, 12], ld: [0, 1], lt: LTO, drive: [0, 1] };
  function cleanSynth(o, base) {
    var out = {}, sc = P.SYN_SCHEMA; base = base || P.PRESETS[0].p;
    for (var k in sc) { var v = o && o[k], r = sc[k]; if (r.length === 2 && typeof r[0] === "number") out[k] = typeof v === "number" && isFinite(v) ? clamp(v, r[0], r[1]) : base[k]; else out[k] = r.indexOf(v) >= 0 ? v : base[k]; }
    return out;
  }
  function pr(name, p) { return { name: name, p: p }; }
  P.PRESETS = [
    pr("Pad velluto", { w1: "sawtooth", w2: "sawtooth", semi2: 0, det: 14, mix2: 0.8, sub: 0.2, ft: "lowpass", cut: 1100, res: 0.8, fenv: 1, fdec: 0.9, key: 0.3, a: 0.55, d: 0.8, s: 0.7, r: 1.4, lr: 0.4, ld: 0.25, lt: "filter", drive: 0 }),
    pr("Sub profondo", { w1: "sine", w2: "sine", semi2: 0, det: 0, mix2: 0, sub: 0.8, ft: "lowpass", cut: 600, res: 0.5, fenv: 0.5, fdec: 0.2, key: 0, a: 0.005, d: 0.3, s: 0.8, r: 0.25, lr: 5, ld: 0, lt: "pitch", drive: 0.2 }),
    pr("Lead brillante", { w1: "sawtooth", w2: "square", semi2: 0, det: 8, mix2: 0.5, sub: 0, ft: "lowpass", cut: 3800, res: 2, fenv: 1.5, fdec: 0.3, key: 0.5, a: 0.01, d: 0.2, s: 0.7, r: 0.3, lr: 5.5, ld: 0.12, lt: "pitch", drive: 0.15 }),
    pr("Pluck", { w1: "sawtooth", w2: "sawtooth", semi2: 0, det: 9, mix2: 0.6, sub: 0.1, ft: "lowpass", cut: 700, res: 3, fenv: 3.2, fdec: 0.22, key: 0.4, a: 0.002, d: 0.25, s: 0, r: 0.2, lr: 5, ld: 0, lt: "pitch", drive: 0 }),
    pr("Campana", { w1: "sine", w2: "sine", semi2: 19, det: 3, mix2: 0.55, sub: 0, ft: "lowpass", cut: 9000, res: 0.5, fenv: 0, fdec: 0.5, key: 0.6, a: 0.002, d: 1.6, s: 0, r: 1.2, lr: 5, ld: 0, lt: "pitch", drive: 0 }),
    pr("Organo", { w1: "sine", w2: "sine", semi2: 12, det: 4, mix2: 0.7, sub: 0.6, ft: "lowpass", cut: 5000, res: 0.5, fenv: 0, fdec: 0.3, key: 0.2, a: 0.01, d: 0.1, s: 1, r: 0.12, lr: 6, ld: 0.1, lt: "pitch", drive: 0.1 }),
    pr("Acid", { w1: "sawtooth", w2: "sawtooth", semi2: 0, det: 0, mix2: 0, sub: 0, ft: "lowpass", cut: 380, res: 14, fenv: 3.4, fdec: 0.17, key: 0.2, a: 0.002, d: 0.2, s: 0.5, r: 0.1, lr: 5, ld: 0, lt: "filter", drive: 0.5 }),
    pr("Archi", { w1: "sawtooth", w2: "sawtooth", semi2: 0, det: 20, mix2: 0.9, sub: 0, ft: "lowpass", cut: 2800, res: 0.6, fenv: 0.4, fdec: 0.6, key: 0.5, a: 0.4, d: 0.4, s: 0.85, r: 0.8, lr: 5.5, ld: 0.18, lt: "pitch", drive: 0 }),
    pr("Basso morbido", { w1: "triangle", w2: "sine", semi2: 0, det: 5, mix2: 0.5, sub: 0.5, ft: "lowpass", cut: 800, res: 0.7, fenv: 0.8, fdec: 0.3, key: 0.1, a: 0.01, d: 0.3, s: 0.6, r: 0.15, lr: 5, ld: 0, lt: "pitch", drive: 0.1 })
  ];

  /* ---------- stato ---------- */
  function newPat() { var d = []; for (var i = 0; i < P.TRACKS.length; i++) d.push(new Array(MAXSTEPS).fill(0)); return { d: d, m: new Array(MAXSTEPS).fill(0) }; }
  function defState() {
    var pats = []; for (var i = 0; i < NPAT; i++) pats.push(newPat());
    return { bpm: 112, swing: 0, steps: 16, cur: 0, pats: pats, chain: [0], chainOn: false,
      tv: P.TRACKS.map(function () { return { vol: 0.8, mute: false, solo: false, send: false }; }),
      drumVol: 0.9, synthVol: 0.7, synthSend: false, gate: 0.8, scale: { root: 9, type: "min" }, synth: cleanSynth(P.PRESETS[0].p), preset: 0,
      arp: { on: false, mode: "up", rate: 4, oct: 1, hold: false }, comp: { thr: 0, ratio: 1, att: 0.01, rel: 0.2, makeup: 0 } };
  }
  var S = P.S = defState();
  P.reset = function () { var n = defState(); for (var k in n) S[k] = n[k]; P.refresh(); };

  /* ---------- rig: sorgenti → bus (stesso grafo in tempo reale e nel render offline) ---------- */
  function driveCurve(k) { if (k <= 0.001) return null; var n = 1024, c = new Float32Array(n), a = 1 + k * 24; for (var i = 0; i < n; i++) { var x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(a * x) / Math.tanh(a); } return c; }
  function makeRig(actx, dry, fx, st) {
    var r = {};
    r.drum = actx.createGain(); r.drum.connect(dry); r.drumFx = actx.createGain(); r.drumFx.connect(fx);
    r.synIn = actx.createGain(); r.shaper = actx.createWaveShaper(); r.shaper.oversample = "2x"; r.syn = actx.createGain(); r.synFx = actx.createGain();
    r.synIn.connect(r.shaper); r.shaper.connect(r.syn); r.syn.connect(dry); r.shaper.connect(r.synFx); r.synFx.connect(fx);
    r.apply = function (t) { var T = t === undefined ? actx.currentTime : t; r.drum.gain.setTargetAtTime(st.drumVol, T, 0.02); r.syn.gain.setTargetAtTime(st.synthVol, T, 0.02); r.synFx.gain.setTargetAtTime(st.synthSend ? 0.6 : 0, T, 0.02); r.shaper.curve = driveCurve(st.synth.drive); };
    r.apply(0); return r;
  }
  P.init = function () {
    ZS.init(); if (P.rig) return P.rig;
    var E = ZS.E, ctx = ZS.ctx;
    E.comp = ctx.createDynamicsCompressor(); E.compMk = ctx.createGain();
    try { E.sweep.disconnect(E.vol); } catch (e) {} E.sweep.connect(E.comp); E.comp.connect(E.compMk); E.compMk.connect(E.vol);
    P.rig = makeRig(ctx, E.dry, E.fxIn, S); P.applyComp(); P.rig.apply();
    P.timer = setInterval(tick, 25);
    return P.rig;
  };
  P.applyComp = function () { var E = ZS.E, c = S.comp, t = ZS.ctx.currentTime; if (!E.comp) return; E.comp.threshold.setTargetAtTime(c.thr, t, 0.02); E.comp.ratio.setTargetAtTime(c.ratio, t, 0.02); E.comp.attack.setTargetAtTime(c.att, t, 0.02); E.comp.release.setTargetAtTime(c.rel, t, 0.02); E.comp.knee.value = 12; E.compMk.gain.setTargetAtTime(Math.pow(10, c.makeup / 20), t, 0.02); };
  P.refresh = function () { if (P.rig) { P.rig.apply(); P.applyComp(); } };

  /* ---------- voce del sintetizzatore ---------- */
  function mtof(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  P.mtof = mtof;
  function voice(actx, out, note, t, vel, SP, dur) {
    var f = mtof(note), o1 = actx.createOscillator(), o2 = actx.createOscillator(), os = actx.createOscillator(), g1 = actx.createGain(), g2 = actx.createGain(), gs = actx.createGain(), mx = actx.createGain(), flt = actx.createBiquadFilter(), g = actx.createGain();
    o1.type = SP.w1; o2.type = SP.w2; os.type = "sine"; o1.frequency.value = f; o2.frequency.value = f * Math.pow(2, SP.semi2 / 12); os.frequency.value = f / 2;
    o1.detune.value = -SP.det / 2; o2.detune.value = SP.det / 2;
    g1.gain.value = 0.5; g2.gain.value = 0.5 * SP.mix2; gs.gain.value = 0.5 * SP.sub; mx.gain.value = 0.7;
    o1.connect(g1); o2.connect(g2); os.connect(gs); g1.connect(mx); g2.connect(mx); gs.connect(mx); mx.connect(flt); flt.connect(g); g.connect(out);
    flt.type = SP.ft; flt.Q.value = SP.res;
    var base = clamp(SP.cut * Math.pow(f / 261.63, SP.key), 30, 16000), peakF = clamp(base * Math.pow(2, SP.fenv), 30, 18000);
    flt.frequency.setValueAtTime(peakF, t); flt.frequency.setTargetAtTime(base, t + 0.004, SP.fdec / 3);
    var lfo = null, lg = null;
    if (SP.ld > 0.001) { lfo = actx.createOscillator(); lg = actx.createGain(); lfo.frequency.value = SP.lr; lfo.type = "sine"; lfo.connect(lg); if (SP.lt === "pitch") { lg.gain.value = SP.ld * 60; lg.connect(o1.detune); lg.connect(o2.detune); lg.connect(os.detune); } else { lg.gain.value = SP.ld * 1200; lg.connect(flt.detune); } lfo.start(t); }
    var peak = 0.5 * clamp(vel, 0.05, 1), A = Math.max(0.002, SP.a), Dd = Math.max(0.01, SP.d), R = Math.max(0.01, SP.r), sus = peak * SP.s;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + A); g.gain.setTargetAtTime(sus, t + A, Dd / 3);
    function valAt(tau) { return tau <= A ? peak * tau / A : sus + (peak - sus) * Math.exp(-(tau - A) / (Dd / 3)); }
    o1.start(t); o2.start(t); os.start(t);
    var done = false, v = { note: note, t0: t };
    v.rel = function (tr) {
      if (done) return; done = true; tr = Math.max(tr, t); var ve = Math.max(valAt(tr - t), 0.0001), te = tr + R * 1.3 + 0.05;
      g.gain.cancelScheduledValues(tr); g.gain.setValueAtTime(ve, tr); g.gain.setTargetAtTime(0, tr, R / 3);
      o1.stop(te); o2.stop(te); os.stop(te); if (lfo) lfo.stop(te);
    };
    o1.onended = function () { try { g.disconnect(); flt.disconnect(); mx.disconnect(); if (lg) lg.disconnect(); } catch (e) {} };
    if (dur != null) v.rel(t + Math.max(0.02, dur));
    return v;
  }
  P.voice = voice;

  /* ---------- percussioni ---------- */
  function trackAudible(ti) { var any = S.tv.some(function (x) { return x.solo; }); return any ? S.tv[ti].solo : !S.tv[ti].mute; }
  function playDrum(actx, rig, ti, t, v) {
    var tr = P.TRACKS[ti], buf = tr.kind === "pad" ? ZS.sample(tr.id) : (P.clips[tr.id] && P.clips[tr.id].buf); if (!buf) return;
    var s = actx.createBufferSource(), g = actx.createGain(); s.buffer = buf; g.gain.value = S.tv[ti].vol * (v === 2 ? 1 : 0.68);
    s.connect(g); g.connect(rig.drum); if (S.tv[ti].send) g.connect(rig.drumFx);
    s.start(t); s.onended = function () { try { g.disconnect(); } catch (e) {} };
  }
  P.stepDur = function () { return 60 / S.bpm / 4; };
  function patIndex(k) { var bar = Math.floor(k / S.steps); return S.chainOn && S.chain.length ? S.chain[bar % S.chain.length] : S.cur; }
  P.patIndex = patIndex;
  function scheduleStep(actx, rig, k, t) {
    var si = k % S.steps, pat = S.pats[patIndex(k)], sd = P.stepDur(), tt = t + (si % 2 ? S.swing * 0.33 * sd : 0), ti;
    for (ti = 0; ti < P.TRACKS.length; ti++) { var v = pat.d[ti][si]; if (v && trackAudible(ti)) playDrum(actx, rig, ti, tt, v); }
    var n = pat.m[si]; if (n) voice(actx, rig.synIn, n, tt, 0.8, S.synth, S.gate * sd);
  }

  /* ---------- clock in tempo reale: sequencer + arpeggiatore ---------- */
  var run = { on: false, k: 0, next: 0, q: [] };
  P.running = function () { return run.on; };
  P.play = function () { P.init(); if (run.on) return; var ctx = ZS.ctx; if (ctx.state === "suspended") ctx.resume(); run.on = true; run.k = 0; run.q = []; run.next = ctx.currentTime + 0.08; };
  P.stop = function () { run.on = false; run.q = []; };
  P.pos = function () { // passo corrente (0-based dentro la battuta) o -1
    if (!run.on || !ZS.ctx) return -1; var now = ZS.ctx.currentTime, cur = -1; while (run.q.length && run.q[0].t <= now) { cur = run.q.shift(); run.cur = cur; } return run.cur ? run.cur.k % S.steps : -1;
  };
  P.bar = function () { return run.on && run.cur ? Math.floor(run.cur.k / S.steps) : 0; };
  var held = [], live = {}, arpS = { next: 0, i: 0, dir: 1 }, nLive = 0;
  function arpList() { var base = held.slice().sort(function (a, b) { return a - b; }), out = [], o; for (o = 0; o < S.arp.oct; o++) base.forEach(function (n) { out.push(n + 12 * o); }); return out; }
  function tick() {
    var ctx = ZS.ctx; if (!ctx || ctx.state !== "running") return; var ahead = ctx.currentTime + 0.12;
    if (run.on) { var guard = 0; while (run.next < ahead && guard++ < 64) { scheduleStep(ctx, P.rig, run.k, run.next); run.q.push({ t: run.next, k: run.k }); run.k++; run.next += P.stepDur(); } }
    if (S.arp.on && held.length) {
      var len = 60 / S.bpm / (S.arp.rate / 1); if (arpS.next < ctx.currentTime) arpS.next = ctx.currentTime + 0.02;
      guard = 0; while (arpS.next < ahead && guard++ < 16) {
        var L = arpList(); if (!L.length) break; var m = S.arp.mode, n;
        if (m === "rnd") n = L[Math.floor(Math.random() * L.length)]; else if (m === "down") { arpS.i = (arpS.i - 1 + L.length) % L.length; n = L[arpS.i]; } else if (m === "ud") { if (L.length < 2) arpS.i = 0; else { arpS.i += arpS.dir; if (arpS.i >= L.length - 1) { arpS.i = L.length - 1; arpS.dir = -1; } else if (arpS.i <= 0) { arpS.i = 0; arpS.dir = 1; } } n = L[arpS.i]; } else { arpS.i = (arpS.i + 1) % L.length; n = L[arpS.i]; }
        voice(ctx, P.rig.synIn, n, arpS.next, 0.8, S.synth, len * 0.55); arpS.next += len;
      }
    }
  }
  P.noteOn = function (n, vel) {
    P.init(); var ctx = ZS.ctx; if (ctx.state === "suspended") ctx.resume();
    if (S.arp.on) { if (held.indexOf(n) < 0) held.push(n); return; }
    if (live[n]) return; if (nLive >= 12) { var o = Object.keys(live)[0]; live[o].rel(ctx.currentTime); delete live[o]; nLive--; }
    live[n] = voice(ctx, P.rig.synIn, n, ctx.currentTime + 0.005, vel == null ? 0.8 : vel, S.synth); nLive++;
  };
  P.noteOff = function (n) {
    if (S.arp.on) { if (!S.arp.hold) { held = held.filter(function (x) { return x !== n; }); if (!held.length) arpS.i = 0; } return; }
    var v = live[n]; if (v) { v.rel(ZS.ctx.currentTime); delete live[n]; nLive--; }
  };
  P.allOff = function () { held = []; Object.keys(live).forEach(function (n) { try { live[n].rel(ZS.ctx.currentTime); } catch (e) {} }); live = {}; nLive = 0; };
  P.clearHold = function () { held = []; };
  P.heldCount = function () { return held.length; };

  /* ---------- render offline (stesso grafo, nessun suono dal vivo) ---------- */
  function offlineMaster(oc) {
    var E = ZS.E, mix = oc.createGain(), dry = oc.createGain(), fxIn = oc.createGain(), fxOut = oc.createGain(), c;
    dry.connect(mix); fxOut.connect(mix);
    var d = oc.createDelay(4), fb = oc.createGain(), tone = oc.createBiquadFilter(), ew = oc.createGain();
    d.delayTime.value = E.echoDelay ? E.echoDelay.delayTime.value : 0.375; fb.gain.value = E.echoFb ? E.echoFb.gain.value : 0.4; tone.type = "lowpass"; tone.frequency.value = 4200; ew.gain.value = E.echoWet ? E.echoWet.gain.value : 0;
    fxIn.connect(d); d.connect(tone); tone.connect(fb); fb.connect(d); tone.connect(ew); ew.connect(fxOut);
    var rv = oc.createConvolver(), rw = oc.createGain(); if (E.rev && E.rev.buffer && E.rev.buffer.sampleRate === oc.sampleRate) rv.buffer = E.rev.buffer; rw.gain.value = E.revWet && rv.buffer ? E.revWet.gain.value : 0; fxIn.connect(rv); rv.connect(rw); rw.connect(fxOut);
    c = oc.createDynamicsCompressor(); c.threshold.value = S.comp.thr; c.ratio.value = S.comp.ratio; c.attack.value = S.comp.att; c.release.value = S.comp.rel; c.knee.value = 12;
    var mk = oc.createGain(); mk.gain.value = Math.pow(10, S.comp.makeup / 20); var vol = oc.createGain(); vol.gain.value = 0.85;
    var lim = oc.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.12;
    mix.connect(c); c.connect(mk); mk.connect(vol); vol.connect(lim); lim.connect(oc.destination);
    return { dry: dry, fx: fxIn };
  }
  P.render = function (bars, tail) {
    ZS.init(); var sd = P.stepDur(), total = bars * S.steps, sr = ZS.ctx.sampleRate, dur = total * sd + (tail == null ? 2 : tail);
    var oc = new (W.OfflineAudioContext || W.webkitOfflineAudioContext)(2, Math.ceil(dur * sr), sr), m = offlineMaster(oc), rig = makeRig(oc, m.dry, m.fx, S);
    for (var k = 0; k < total; k++) scheduleStep(oc, rig, k, 0.05 + k * sd);
    return oc.startRendering().then(function (buf) { // tetto di sicurezza: mai oltre -0,2 dBFS, niente clipping nel file
      var pk = ZS.tools.peak(buf); if (pk > 0.977) { var g = 0.977 / pk; for (var c = 0; c < buf.numberOfChannels; c++) { var d = buf.getChannelData(c); for (var i = 0; i < d.length; i++) d[i] *= g; } } return buf; });
  };
  P.hasContent = function () { return S.pats.some(function (p) { return p.m.some(function (x) { return x; }) || p.d.some(function (r, i) { return r.some(function (x) { return x; }); }); }); };

  /* ---------- scala musicale ---------- */
  P.scaleNotes = function (lo, hi) { var iv = P.SCALES[S.scale.type][1], out = []; for (var n = lo; n <= hi; n++) { if (iv.indexOf(((n - S.scale.root) % 12 + 12) % 12) >= 0) out.push(n); } return out; };
  P.quantize = function (n) { var L = P.scaleNotes(24, 108), b = L[0]; L.forEach(function (x) { if (Math.abs(x - n) < Math.abs(b - n)) b = x; }); return b; };
  P.noteName = function (n) { return ZS.tools.NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1); };
  P.randomMelody = function () {
    var L = P.scaleNotes(48, 72), pat = S.pats[S.cur], prev = L[Math.floor(L.length / 2)];
    for (var i = 0; i < S.steps; i++) { if (Math.random() < 0.55) { var j = Math.max(0, Math.min(L.length - 1, L.indexOf(prev) + Math.floor(Math.random() * 5) - 2)); prev = L[j]; pat.m[i] = prev; } else pat.m[i] = 0; }
  };
  P.starter = function () { // schema di base (quattro quarti), non un brano
    var pat = S.pats[S.cur], i; pat.d.forEach(function (r) { r.fill(0); });
    for (i = 0; i < 16; i += 4) pat.d[0][i] = 2; for (i = 4; i < 16; i += 8) pat.d[1][i] = 2; for (i = 2; i < 16; i += 4) pat.d[4][i] = 1; for (i = 0; i < 16; i += 2) pat.d[3][i] = 1;
  };

  /* ---------- progetto: file JSON validato ---------- */
  function b64(blob) { return new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(",")[1] || ""); }; r.onerror = ko; r.readAsDataURL(blob); }); }
  P.toFile = function (withClips) {
    var data = { app: "z-sound", v: 1, saved: new Date().toISOString(), state: JSON.parse(JSON.stringify(S)), clips: {} }, jobs = [];
    if (withClips) ["s1", "s2"].forEach(function (id) { var c = P.clips[id]; if (!c) return; var w = ZS.tools.wavMono16(c.buf); if (w.size > 4 * 1024 * 1024) { data.clips[id] = { skipped: true, name: c.name }; return; } jobs.push(b64(w).then(function (s) { data.clips[id] = { name: c.name, sr: c.buf.sampleRate, wav: s }; })); });
    return Promise.all(jobs).then(function () { return new Blob([JSON.stringify(data)], { type: "application/json" }); });
  };
  function ni(v, lo, hi, d) { return typeof v === "number" && isFinite(v) ? clamp(v, lo, hi) : d; }
  P.fromObject = function (o) {
    if (!o || o.app !== "z-sound" || o.v !== 1 || !o.state || typeof o.state !== "object") throw new Error("Non è un progetto Z-Sound valido.");
    var s = o.state, n = defState();
    n.bpm = ni(s.bpm, 40, 220, 112); n.swing = ni(s.swing, 0, 1, 0); n.steps = s.steps === 32 ? 32 : 16; n.cur = Math.round(ni(s.cur, 0, NPAT - 1, 0));
    if (Array.isArray(s.pats)) s.pats.slice(0, NPAT).forEach(function (p, i) { if (!p) return; (p.d || []).slice(0, P.TRACKS.length).forEach(function (r, ti) { if (Array.isArray(r)) r.slice(0, MAXSTEPS).forEach(function (v, si) { n.pats[i].d[ti][si] = v === 2 ? 2 : v ? 1 : 0; }); }); (p.m || []).slice(0, MAXSTEPS).forEach(function (v, si) { n.pats[i].m[si] = typeof v === "number" && v >= 24 && v <= 108 ? Math.round(v) : 0; }); });
    if (Array.isArray(s.chain)) { var ch = s.chain.slice(0, 16).map(function (x) { return Math.round(ni(x, 0, NPAT - 1, 0)); }); if (ch.length) n.chain = ch; } n.chainOn = !!s.chainOn;
    if (Array.isArray(s.tv)) s.tv.slice(0, P.TRACKS.length).forEach(function (t, i) { if (t) n.tv[i] = { vol: ni(t.vol, 0, 1, 0.8), mute: !!t.mute, solo: !!t.solo, send: !!t.send }; });
    n.drumVol = ni(s.drumVol, 0, 1, 0.9); n.synthVol = ni(s.synthVol, 0, 1, 0.7); n.synthSend = !!s.synthSend; n.gate = ni(s.gate, 0.1, 2, 0.8);
    if (s.scale && P.SCALES[s.scale.type]) n.scale = { root: Math.round(ni(s.scale.root, 0, 11, 9)), type: s.scale.type };
    n.synth = cleanSynth(s.synth); n.preset = Math.round(ni(s.preset, -1, P.PRESETS.length - 1, 0));
    if (s.arp) n.arp = { on: !!s.arp.on, mode: P.ARP_MODES[s.arp.mode] ? s.arp.mode : "up", rate: [2, 4].indexOf(s.arp.rate) >= 0 ? s.arp.rate : 4, oct: Math.round(ni(s.arp.oct, 1, 3, 1)), hold: !!s.arp.hold };
    if (s.comp) n.comp = { thr: ni(s.comp.thr, -60, 0, 0), ratio: ni(s.comp.ratio, 1, 20, 1), att: ni(s.comp.att, 0.001, 0.2, 0.01), rel: ni(s.comp.rel, 0.02, 1, 0.2), makeup: ni(s.comp.makeup, 0, 12, 0) };
    var jobs = [], clips = { s1: null, s2: null };
    ["s1", "s2"].forEach(function (id) {
      var c = o.clips && o.clips[id]; if (!c || !c.wav || typeof c.wav !== "string" || c.wav.length > 6 * 1024 * 1024) return;
      try { var bin = atob(c.wav), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); jobs.push(new Promise(function (ok, ko) { ZS.ctx.decodeAudioData(u.buffer, ok, ko); }).then(function (b) { clips[id] = { buf: b, name: String(c.name || id).slice(0, 40) }; }).catch(function () {})); } catch (e) {}
    });
    return Promise.all(jobs).then(function () { for (var k in n) S[k] = n[k]; P.clips.s1 = clips.s1; P.clips.s2 = clips.s2; P.refresh(); return S; });
  };
  P.loadFile = function (file) {
    if (file.size > 20 * 1024 * 1024) return Promise.reject(new Error("File troppo grande per un progetto (massimo 20 MB)."));
    ZS.init();
    return file.text().then(function (t) { var o; try { o = JSON.parse(t); } catch (e) { throw new Error("File non leggibile: non è un progetto Z-Sound."); } return P.fromObject(o); });
  };
})(window);
