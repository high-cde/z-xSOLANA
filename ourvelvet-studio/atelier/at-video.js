/* Atelier · slideshow video: foto + musica di Z-Sound → WebM, tutto nel browser (MediaRecorder). Il video resta sul tuo dispositivo.
   © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var AT = W.AT, h = AT.h, $ = AT.$, $$ = AT.$$, clamp = AT.clamp, P = $("#tab-video"), D = W.document;
  var FORMATS = { v: ["Verticale 9:16 · 720×1280", 720, 1280], q: ["Quadrato 1:1 · 720×720", 720, 720], o: ["Orizzontale 16:9 · 1280×720", 1280, 720] };
  var MAXSL = 20, MAXSEC = 120, TR = 0.8;
  var V = { slides: [], fmt: "v", dur: 3, trans: "fade", move: "zoom", title: "", audio: null, loop: true, running: false, cancel: false, url: null, uid: 0 };

  function total() { return V.slides.length * V.dur; }
  function build() {
    P.appendChild(h("h2", "at-h", "Slideshow video"));
    P.appendChild(h("p", "muted sm", "Unisci le tue foto in un breve video con la musica creata in Z-Sound. Il video si crea nel browser e resta sul tuo dispositivo (file WebM): al momento nel profilo si pubblicano foto e musica."));
    var r = h("div", "at-row"), fi = h("input", "", null, { type: "file", accept: "image/jpeg,image/png,image/webp,image/*", multiple: "", hidden: "", id: "vdFiles" });
    r.appendChild(AT.btn("Aggiungi foto", "primary sm", function () { fi.click(); })); r.appendChild(fi); r.appendChild(AT.btn("Dalla libreria", "ghost sm", toggleLib)); P.appendChild(r);
    fi.addEventListener("change", function () { var fs = Array.prototype.slice.call(fi.files); fi.value = ""; fs.forEach(function (f) { addSlide(f, f.name.replace(/\.[^.]+$/, "")); }); });
    P.appendChild(h("div", "at-grid", null, { id: "vdLib", hidden: "" }));
    P.appendChild(h("div", "at-slides", null, { id: "vdSlides" }));
    P.appendChild(h("p", "muted sm", "Nessuna foto ancora: aggiungine almeno due.", { id: "vdEmpty" }));
    P.appendChild(h("h3", "at-h2", "Impostazioni"));
    var s = h("div", "at-row");
    s.appendChild(AT.sel(Object.keys(FORMATS).map(function (k) { return [k, FORMATS[k][0]]; }), V.fmt, function (v) { V.fmt = v; }, "Formato"));
    s.appendChild(AT.sel([["fade", "Dissolvenza"], ["none", "Stacco netto"]], V.trans, function (v) { V.trans = v; }, "Transizione"));
    s.appendChild(AT.sel([["zoom", "Zoom lento"], ["still", "Fermo"]], V.move, function (v) { V.move = v; }, "Movimento")); P.appendChild(s);
    P.appendChild(AT.rng("Per ogni foto", { min: 2, max: 8, val: 3, def: 3, fmt: function (v) { return v + " s"; }, cb: function (v) { V.dur = v; updTot(); } }));
    P.appendChild(h("label", "at-lbl", "Testo di apertura (facoltativo)", { for: "vdTitle" })); var ti = h("input", "at-in", null, { id: "vdTitle", maxlength: "60", placeholder: "es. Serata di velluto" }); P.appendChild(ti); ti.addEventListener("input", function () { V.title = ti.value; });
    P.appendChild(h("h3", "at-h2", "Musica"));
    P.appendChild(h("p", "muted sm", "Scegli un brano salvato in libreria da Z-Sound, oppure un tuo file audio. Se è più corto del video si ripete, se è più lungo si taglia con una dissolvenza finale."));
    var a = h("div", "at-row"); var as = h("select", "at-sel sm", null, { id: "vdAudio", "aria-label": "Brano dalla libreria" }); as.addEventListener("change", pickAudio); a.appendChild(as);
    var af = h("input", "", null, { type: "file", accept: "audio/*,.wav,.mp3,.m4a,.ogg,.webm", hidden: "", id: "vdAF" }); a.appendChild(AT.btn("Carica un file audio", "ghost sm", function () { af.click(); })); a.appendChild(af); a.appendChild(AT.btn("Apri Z-Sound", "ghost sm", function () { W.location.href = "/creator/z-sound/?prod"; })); P.appendChild(a);
    af.addEventListener("change", function () { var f = af.files[0]; af.value = ""; if (!f) return; if (f.size > 60 * 1024 * 1024) return AT.msg($("#vdMsg"), "File audio troppo grande (massimo 60 MB).", "bad"); decode(f, f.name.replace(/\.[^.]+$/, ""), "file"); });
    P.appendChild(h("p", "fine", "Nessun brano scelto: il video sarà muto.", { id: "vdAInfo" }));
    var go = h("div", "at-row"); go.appendChild(AT.btn("Crea il video", "primary", render, { id: "vdGo" })); go.appendChild(AT.btn("Annulla", "ghost sm", function () { V.cancel = true; }, { id: "vdCancel", hidden: "" })); P.appendChild(go);
    P.appendChild(h("p", "fine", "", { id: "vdTot" })); P.appendChild(h("div", "at-prog", null, { id: "vdProg", hidden: "" })); $("#vdProg").appendChild(h("i")); P.appendChild(h("p", "guard", "", { id: "vdMsg", role: "status" }));
    var st = h("div", "at-stage", null, { id: "vdStage", hidden: "" }); P.appendChild(st);
    P.appendChild(h("div", "at-row", null, { id: "vdRes", hidden: "" }));
    updSlides(); updTot(); AT.tabs.video = function () { fillAudio(); };
  }
  function updTot() { var t = total(); $("#vdTot").textContent = V.slides.length ? V.slides.length + " foto · durata " + t + " s" + (t > MAXSEC ? " (troppo lungo: massimo " + MAXSEC + " s)" : "") : ""; }
  function addSlide(blob, name) {
    if (V.slides.length >= MAXSL) return AT.msg($("#vdMsg"), "Massimo " + MAXSL + " foto.", "bad");
    if (blob.size > 40 * 1024 * 1024) return AT.msg($("#vdMsg"), "Immagine troppo grande (massimo 40 MB).", "bad");
    AT.loadImage(blob).then(function (im) {
      var s = AT.imgSize(im), sc = Math.min(1, 1600 / Math.max(s.w, s.h)), c = D.createElement("canvas"); c.width = Math.max(1, Math.round(s.w * sc)); c.height = Math.max(1, Math.round(s.h * sc)); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); if (im.close) try { im.close(); } catch (e) {}
      V.slides.push({ id: ++V.uid, name: (name || "Foto").slice(0, 40), cv: c, thumb: c.toDataURL("image/jpeg", 0.6) }); updSlides(); updTot();
    }).catch(function () { AT.msg($("#vdMsg"), "Immagine non leggibile.", "bad"); });
  }
  AT.addSlide = addSlide;
  function updSlides() {
    var b = $("#vdSlides"); b.textContent = ""; $("#vdEmpty").hidden = V.slides.length > 0;
    V.slides.forEach(function (s, i) {
      var r = h("div", "at-slide"); r.appendChild(h("img", "", null, { src: s.thumb, alt: "" })); r.appendChild(h("span", "nm", (i + 1) + ". " + s.name));
      var c = h("div", "at-row"); c.style.margin = "0"; c.appendChild(AT.btn("↑", "ghost sm", function () { if (i > 0) { V.slides.splice(i - 1, 0, V.slides.splice(i, 1)[0]); updSlides(); } }, { "aria-label": "Sposta su" })); c.appendChild(AT.btn("↓", "ghost sm", function () { if (i < V.slides.length - 1) { V.slides.splice(i + 1, 0, V.slides.splice(i, 1)[0]); updSlides(); } }, { "aria-label": "Sposta giù" })); c.appendChild(AT.btn("✕", "ghost sm", function () { V.slides.splice(i, 1); updSlides(); updTot(); }, { "aria-label": "Rimuovi" })); r.appendChild(c); b.appendChild(r);
    });
  }
  function toggleLib() {
    var box = $("#vdLib"); if (!box.hidden) { box.hidden = true; return; } box.hidden = false; box.textContent = "";
    OVLib.list("image").then(function (a) {
      if (!a.length) { box.appendChild(h("p", "muted sm", "La libreria è vuota: salva le foto dall'editor o aggiungile dalla scheda «Bozze e libreria».")); return; }
      a.slice(0, 40).forEach(function (it) { var c = h("div", "at-card"); c.appendChild(h("img", "", null, { alt: it.name, loading: "lazy", src: URL.createObjectURL(it.blob) })); c.appendChild(h("b", "", it.name)); c.appendChild(AT.btn("Aggiungi", "ghost sm", function () { addSlide(it.blob, it.name); })); box.appendChild(c); });
    }).catch(function (e) { box.appendChild(h("p", "muted sm", e.message || "Libreria non disponibile.")); });
  }
  /* audio */
  var libAudio = [];
  function fillAudio() {
    var s = $("#vdAudio"); var cur = s.value; s.textContent = ""; s.appendChild(h("option", "", "Nessun brano (video muto)", { value: "" }));
    OVLib.list("audio").then(function (a) { libAudio = a; a.forEach(function (it) { s.appendChild(h("option", "", "Libreria · " + it.name + (it.meta && it.meta.dur ? " (" + Math.round(it.meta.dur) + " s)" : ""), { value: it.id })); }); if (cur && s.querySelector('option[value="' + cur + '"]')) s.value = cur; }).catch(function () {});
  }
  function pickAudio() { var id = +$("#vdAudio").value; if (!id) { V.audio = null; $("#vdAInfo").textContent = "Nessun brano scelto: il video sarà muto."; return; } var it = libAudio.filter(function (x) { return x.id === id; })[0]; if (it) decode(it.blob, it.name, "libreria"); }
  function decode(blob, name, from) {
    $("#vdAInfo").textContent = "Leggo l'audio…";
    blob.arrayBuffer().then(function (ab) { return new Promise(function (ok, ko) { new (W.OfflineAudioContext || W.webkitOfflineAudioContext)(1, 1, 44100).decodeAudioData(ab, ok, ko); }); }).then(function (buf) { V.audio = { name: name, buf: buf }; $("#vdAInfo").textContent = "Musica: " + name + " · " + Math.round(buf.duration) + " s (" + from + ")."; }).catch(function () { V.audio = null; $("#vdAInfo").textContent = "Audio non leggibile dal browser."; });
  }
  /* render */
  function drawFrame(g, cvs, Wd, Hd, t) {
    var n = V.slides.length, dur = V.dur, idx = Math.min(n - 1, Math.floor(t / dur)), lt = Math.min(dur, t - idx * dur);
    g.globalAlpha = 1; g.fillStyle = "#000"; g.fillRect(0, 0, Wd, Hd);
    function draw(i, p, a) { var im = V.slides[i].cv, sc = Math.max(Wd / im.width, Hd / im.height) * (V.move === "zoom" ? 1 + 0.08 * p : 1), dw = im.width * sc, dh = im.height * sc; g.globalAlpha = a; g.drawImage(im, (Wd - dw) / 2, (Hd - dh) / 2, dw, dh); g.globalAlpha = 1; }
    draw(idx, lt / dur, 1);
    if (V.trans === "fade" && idx < n - 1 && lt > dur - TR) draw(idx + 1, 0, (lt - (dur - TR)) / TR);
    if (V.title && t < 3) { var a = t < 2.4 ? 1 : 1 - (t - 2.4) / 0.6, px = Math.round(Hd * (Wd > Hd ? 0.075 : 0.05)); g.save(); g.globalAlpha = clamp(a, 0, 1); g.font = "800 " + px + 'px Georgia,"Times New Roman",serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = px * 0.14; g.strokeStyle = "rgba(0,0,0,.65)"; g.strokeText(V.title, Wd / 2, Hd * 0.82, Wd * 0.9); g.fillStyle = "#fff"; g.fillText(V.title, Wd / 2, Hd * 0.82, Wd * 0.9); g.restore(); }
  }
  function render() {
    var m = $("#vdMsg"); if (V.running) return; if (V.slides.length < 2) return AT.msg(m, "Servono almeno due foto.", "bad"); if (total() > MAXSEC) return AT.msg(m, "Il video supera i " + MAXSEC + " secondi: riduci le foto o la durata.", "bad");
    if (!W.MediaRecorder || !D.createElement("canvas").captureStream) return AT.msg(m, "Questo browser non può creare video: usa Chrome, Edge o Firefox.", "bad");
    var F = FORMATS[V.fmt], Wd = F[1], Hd = F[2], tot = total(), cvs = D.createElement("canvas"); cvs.width = Wd; cvs.height = Hd; var g = cvs.getContext("2d"), stage = $("#vdStage"); stage.hidden = false; stage.textContent = ""; stage.appendChild(cvs);
    cvs.style.maxHeight = "60vh"; cvs.style.width = "auto"; cvs.style.maxWidth = "100%"; $("#vdRes").hidden = true; if (V.url) { URL.revokeObjectURL(V.url); V.url = null; }
    V.running = true; V.cancel = false; $("#vdGo").disabled = true; $("#vdCancel").hidden = false; $("#vdProg").hidden = false; AT.msg(m, "Creo il video in tempo reale: tieni aperta questa pagina (" + tot + " s).");
    drawFrame(g, cvs, Wd, Hd, 0);
    var ac = null, src = null, tracks = cvs.captureStream(30).getVideoTracks();
    if (V.audio) { try { var AC = W.AudioContext || W.webkitAudioContext; ac = new AC(); var dest = ac.createMediaStreamDestination(), gn = ac.createGain(); src = ac.createBufferSource(); src.buffer = V.audio.buf; src.loop = true; src.connect(gn); gn.connect(dest); var now = ac.currentTime; gn.gain.setValueAtTime(1, now); gn.gain.setValueAtTime(1, now + Math.max(0, tot - 1.5)); gn.gain.linearRampToValueAtTime(0, now + tot); tracks = tracks.concat(dest.stream.getAudioTracks()); } catch (e) { ac = null; src = null; } }
    var mime = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].filter(function (x) { return W.MediaRecorder.isTypeSupported(x); })[0] || "", chunks = [];
    var rec = new W.MediaRecorder(new W.MediaStream(tracks), mime ? { mimeType: mime, videoBitsPerSecond: Wd * Hd >= 900000 ? 3500000 : 2500000, audioBitsPerSecond: 160000 } : undefined);
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = function () { if (ac) try { src.stop(); ac.close(); } catch (e) {} done(); };
    var t0 = performance.now(), fin = false;
    function done() {
      V.running = false; $("#vdGo").disabled = false; $("#vdCancel").hidden = true; $("#vdProg").hidden = true;
      if (V.cancel) { stage.hidden = true; return AT.msg(m, "Annullato.", ""); }
      var type = (rec.mimeType || mime || "video/webm").split(";")[0], blob = new Blob(chunks, { type: type }); if (!blob.size) return AT.msg(m, "Il video è vuoto: riprova.", "bad");
      var p = /webm/.test(type) && W.OVWebm ? W.OVWebm.fix(blob, tot) : Promise.resolve(blob);
      p.then(function (b) { showResult(b, tot, type, cvs); });
    }
    rec.start(500); if (src) src.start();
    (function loop() {
      if (fin) return; var t = (performance.now() - t0) / 1000;
      if (V.cancel || t >= tot) { fin = true; if (rec.state !== "inactive") rec.stop(); return; }
      drawFrame(g, cvs, Wd, Hd, t); $("#vdProg").firstChild.style.width = Math.round(t / tot * 100) + "%"; setTimeout(loop, 16);
    })();
  }
  function showResult(blob, tot, type, cvs) {
    var m = $("#vdMsg"), stage = $("#vdStage"), url = V.url = URL.createObjectURL(blob), ext = /mp4/.test(type) ? "mp4" : "webm";
    stage.textContent = ""; var v = h("video", "", null, { controls: "", playsinline: "", src: url, id: "vdVideo" }); v.style.maxHeight = "60vh"; stage.appendChild(v);
    AT.msg(m, "Video pronto: " + Math.round(tot) + " s · " + AT.fmtSize(blob.size) + " · " + ext.toUpperCase() + (V.audio ? " con musica" : " senza audio") + ".", "ok");
    var r = $("#vdRes"); r.hidden = false; r.textContent = "";
    r.appendChild(AT.btn("Scarica il video", "primary sm", function () { AT.download(blob, "atelier-slideshow-" + AT.stamp() + "." + ext); }, { id: "vdDl" }));
    r.appendChild(AT.btn("Salva la copertina in libreria", "ghost sm", function (e, b) { AT.canvasBlob(V.slides[0].cv, "image/jpeg", 0.9).then(function (j) { return OVLib.put("image", "Copertina " + (V.title || V.slides[0].name), j, { from: "slideshow" }); }).then(function () { AT.msg(m, "Copertina salvata in libreria.", "ok"); if (AT.libRefresh) AT.libRefresh(); }).catch(function (er) { AT.msg(m, er.message, "bad"); }); }));
    window.__vdBlob = blob;
  }
  build();
  // pulsante nell'editor foto
  var dl = $("#phDl"); if (dl) dl.parentNode.appendChild(AT.btn("Aggiungi allo slideshow", "ghost sm", function (e, b) { AT.photoExport(b, { fmt: "jpeg", edge: 1600, q: 0.9 }).then(function (r) { if (r) { addSlide(r.blob, AT.photoState.name); AT.msg($("#phMsg"), "Aggiunta allo slideshow (scheda Slideshow).", "ok"); } }); }));
})(window);
