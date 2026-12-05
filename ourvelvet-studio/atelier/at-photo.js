/* Atelier · editor foto: ritaglio, filtri, regolazioni, testo, esportazione e pubblicazione nel profilo. © 2026 ZDOS1.3 · Licenza proprietaria.
   Tutto nel browser: l'immagine non lascia il dispositivo finché non premi «Pubblica». L'esportazione elimina i metadati (EXIF, posizione). */
(function (W) {
  "use strict";
  var AT = W.AT, h = AT.h, $ = AT.$, $$ = AT.$$, clamp = AT.clamp, P = $("#tab-foto"), D = W.document;
  var MAXW = 2400, PREV = 900;
  var ED = { base: null, name: "", rot: 0, fx: false, fy: false, crop: { x: 0, y: 0, w: 1, h: 1 }, ar: 0, adj: null, preset: "orig", texts: [], sel: -1, mode: "crop", rcache: null, rkey: "" };
  function zeroAdj() { return { bri: 0, con: 0, sat: 0, warm: 0, fade: 0, vig: 0, blur: 0, grain: 0 }; }
  ED.adj = zeroAdj();
  var PRESETS = [
    ["orig", "Originale", {}], ["velluto", "Velluto", { con: 12, sat: 15, warm: 25, fade: 8, vig: 25, tint: [22, 0, 18] }], ["notte", "Notte", { bri: -10, con: 20, sat: -10, warm: -35, vig: 35, tint: [0, 6, 24] }],
    ["bn", "B/N", { con: 18, gray: 1, vig: 15 }], ["seppia", "Seppia", { gray: 1, mul: [1.07, 0.74, 0.43], con: 6 }], ["pastello", "Pastello", { bri: 12, con: -18, sat: -12, fade: 20, warm: 8 }],
    ["drama", "Drama", { con: 35, sat: -20, vig: 45, bri: -6 }], ["oro", "Oro", { warm: 45, sat: 10, con: 8, fade: 6, tint: [18, 10, -10] }]
  ];
  var FONTS = { sans: 'Inter,-apple-system,"Segoe UI",system-ui,sans-serif', serif: 'Georgia,"Times New Roman",serif', mono: 'ui-monospace,Menlo,Consolas,monospace', script: '"Brush Script MT","Segoe Script",cursive' };
  var cv, cx, rafP = 0, dragM = null;

  /* ---------- pipeline ---------- */
  function hasImg() { return !!ED.base; }
  function rotated() {
    var key = ED.rot + "|" + ED.fx + "|" + ED.fy; if (ED.rcache && ED.rkey === key) return ED.rcache;
    var b = ED.base, sw = b.width, sh = b.height, swap = ED.rot % 180 !== 0, c = D.createElement("canvas"); c.width = swap ? sh : sw; c.height = swap ? sw : sh;
    var g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.rotate(ED.rot * Math.PI / 180); g.scale(ED.fx ? -1 : 1, ED.fy ? -1 : 1); g.drawImage(b, -sw / 2, -sh / 2);
    ED.rcache = c; ED.rkey = key; return c;
  }
  function boxBlur(d, w, hh, r) {
    r = Math.round(r); if (r < 1) return; var tmp = new Uint8ClampedArray(d.length), p, x, y, c, k;
    function pass(src, dst, n, len, stride, step) { // lungo una direzione
      for (var line = 0; line < n; line++) { var base = line * (stride === 4 ? w * 4 : 4); for (c = 0; c < 3; c++) { var sum = 0, i; for (i = -r; i <= r; i++) { var j = clamp(i, 0, len - 1); sum += src[base + j * step + c]; } for (i = 0; i < len; i++) { dst[base + i * step + c] = sum / (2 * r + 1); var a = clamp(i + r + 1, 0, len - 1), b = clamp(i - r, 0, len - 1); sum += src[base + a * step + c] - src[base + b * step + c]; } } }
    }
    for (var n = 0; n < 2; n++) { pass(d, tmp, hh, w, 4, 4); for (p = 3; p < d.length; p += 4) tmp[p] = d[p]; pass(tmp, d, w, hh, 4, w * 4); }
  }
  function applyFx(g, w, hh) {
    var a = ED.adj, pr = PRESETS.filter(function (x) { return x[0] === ED.preset; })[0][2], bri = a.bri + (pr.bri || 0), con = a.con + (pr.con || 0), sat = a.sat + (pr.sat || 0), warm = a.warm + (pr.warm || 0), fade = a.fade + (pr.fade || 0), vig = a.vig + (pr.vig || 0), blur = a.blur, grain = a.grain;
    if (!bri && !con && !sat && !warm && !fade && !vig && !blur && !grain && !pr.gray && !pr.tint && !pr.mul) return;
    var img = g.getImageData(0, 0, w, hh), d = img.data;
    if (blur) boxBlur(d, w, hh, blur / 100 * Math.min(w, hh) * 0.025);
    var bAdd = bri * 1.2, cf = (259 * (clamp(con, -100, 100) * 2.55 + 255)) / (255 * (259 - clamp(con, -100, 100) * 2.55)), sf = 1 + sat / 100, wr = 1 + warm / 100 * 0.22, wb = 1 - warm / 100 * 0.22, fd = clamp(fade, 0, 100) / 100 * 0.3;
    var tint = pr.tint || [0, 0, 0], mul = pr.mul || [1, 1, 1], cxx = w / 2, cyy = hh / 2, vg = clamp(vig, 0, 100) / 100, gr = grain / 100 * 70, i, x, y, r, gg, b, gy;
    for (y = 0, i = 0; y < hh; y++) {
      for (x = 0; x < w; x++, i += 4) {
        r = d[i]; gg = d[i + 1]; b = d[i + 2];
        if (pr.gray) { gy = 0.299 * r + 0.587 * gg + 0.114 * b; r = gg = b = gy; }
        r = (r + bAdd) * wr; gg = gg + bAdd; b = (b + bAdd) * wb;
        r = cf * (r - 128) + 128; gg = cf * (gg - 128) + 128; b = cf * (b - 128) + 128;
        if (sf !== 1) { gy = 0.299 * r + 0.587 * gg + 0.114 * b; r = gy + (r - gy) * sf; gg = gy + (gg - gy) * sf; b = gy + (b - gy) * sf; }
        if (fd) { r = r * (1 - fd) + 255 * fd * 0.5; gg = gg * (1 - fd) + 255 * fd * 0.5; b = b * (1 - fd) + 255 * fd * 0.5; }
        r = r * mul[0] + tint[0]; gg = gg * mul[1] + tint[1]; b = b * mul[2] + tint[2];
        if (vg) { var dx = (x - cxx) / cxx, dy = (y - cyy) / cyy, dd = Math.sqrt(dx * dx + dy * dy) / 1.4142, f = 1 - vg * Math.pow(dd, 2.2) * 0.95; r *= f; gg *= f; b *= f; }
        if (gr) { var n = (Math.random() - 0.5) * gr; r += n; gg += n; b += n; }
        d[i] = r; d[i + 1] = gg; d[i + 2] = b;
      }
    }
    g.putImageData(img, 0, 0);
  }
  function drawTexts(g, w, hh) {
    ED.texts.forEach(function (t, idx) {
      if (!t.t) return; var px = Math.max(8, t.size / 100 * hh), lines = t.t.split("\n").slice(0, 4);
      g.save(); g.font = (t.bold ? "800 " : "500 ") + px + "px " + FONTS[t.font]; g.textAlign = t.align; g.textBaseline = "middle"; g.globalAlpha = t.op / 100;
      var x = t.x * w + (t.align === "left" ? -0 : 0), lh = px * 1.18, y0 = t.y * hh - (lines.length - 1) * lh / 2;
      lines.forEach(function (ln, i) { var y = y0 + i * lh; if (t.stroke) { g.lineJoin = "round"; g.lineWidth = Math.max(2, px * 0.14); g.strokeStyle = "rgba(0,0,0,.6)"; g.strokeText(ln, x, y, w * 0.94); } g.fillStyle = t.color; g.fillText(ln, x, y, w * 0.94); });
      g.restore();
    });
  }
  function render(canvas, maxEdge, forExport) {
    var R = rotated(), c = ED.crop, sx = c.x * R.width, sy = c.y * R.height, sw = c.w * R.width, sh = c.h * R.height, sc = Math.min(1, maxEdge / Math.max(sw, sh)), ow = Math.max(1, Math.round(sw * sc)), oh = Math.max(1, Math.round(sh * sc));
    canvas.width = ow; canvas.height = oh; var g = canvas.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(R, sx, sy, sw, sh, 0, 0, ow, oh);
    applyFx(g, ow, oh); drawTexts(g, ow, oh); return canvas;
  }

  /* ---------- anteprima ---------- */
  function drawCropView() {
    var R = rotated(), sc = Math.min(1, PREV / Math.max(R.width, R.height)), w = Math.max(1, Math.round(R.width * sc)), hh = Math.max(1, Math.round(R.height * sc)); cv.width = w; cv.height = hh;
    cx.drawImage(R, 0, 0, w, hh); var c = ED.crop, x = c.x * w, y = c.y * hh, cw = c.w * w, ch = c.h * hh;
    cx.fillStyle = "rgba(5,2,12,.62)"; cx.fillRect(0, 0, w, y); cx.fillRect(0, y + ch, w, hh - y - ch); cx.fillRect(0, y, x, ch); cx.fillRect(x + cw, y, w - x - cw, ch);
    cx.strokeStyle = "#fff"; cx.lineWidth = 2; cx.strokeRect(x, y, cw, ch); cx.strokeStyle = "rgba(255,255,255,.35)"; cx.lineWidth = 1; cx.beginPath(); for (var i = 1; i < 3; i++) { cx.moveTo(x + cw * i / 3, y); cx.lineTo(x + cw * i / 3, y + ch); cx.moveTo(x, y + ch * i / 3); cx.lineTo(x + cw, y + ch * i / 3); } cx.stroke();
    cx.fillStyle = "#ff3d7f"; var hs = Math.max(8, w / 70); [[x, y], [x + cw, y], [x, y + ch], [x + cw, y + ch]].forEach(function (p) { cx.fillRect(p[0] - hs, p[1] - hs, hs * 2, hs * 2); });
  }
  function redraw() {
    rafP = 0; if (!hasImg()) return; if (ED.mode === "crop") { drawCropView(); } else { render(cv, PREV); if (ED.mode === "text" && ED.sel >= 0 && ED.texts[ED.sel]) { var t = ED.texts[ED.sel]; cx.save(); cx.strokeStyle = "rgba(94,230,255,.9)"; cx.setLineDash([6, 4]); cx.lineWidth = 1.5; var px = t.size / 100 * cv.height, tw = Math.min(cv.width * 0.94, Math.max(px, cx.measureText(t.t).width) + px * 0.6), nl = Math.min(4, t.t.split("\n").length), th = px * 1.18 * nl + px * 0.3, bx = t.align === "left" ? t.x * cv.width : t.align === "right" ? t.x * cv.width - tw : t.x * cv.width - tw / 2; cx.strokeRect(bx, t.y * cv.height - th / 2, tw, th); cx.restore(); } }
    updInfo();
  }
  function schedule() { if (!rafP) rafP = requestAnimationFrame(redraw); }
  function outSize() { var R = rotated(), c = ED.crop; return { w: Math.round(c.w * R.width), h: Math.round(c.h * R.height) }; }
  function updInfo() { var o = outSize(), i = $("#phInfo"); if (i) i.textContent = ED.name + " · ritaglio " + o.w + "×" + o.h + " px" + (ED.base.width < ED.srcW ? " (lavoro a " + ED.base.width + " px sul lato lungo)" : ""); }

  /* ---------- caricamento ---------- */
  function setImage(im, name) {
    var s = AT.imgSize(im), sc = Math.min(1, MAXW / Math.max(s.w, s.h)), b = D.createElement("canvas"); b.width = Math.max(1, Math.round(s.w * sc)); b.height = Math.max(1, Math.round(s.h * sc)); var g = b.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(im, 0, 0, b.width, b.height);
    if (im.close) try { im.close(); } catch (e) {}
    ED.base = b; ED.srcW = s.w; ED.name = (name || "Foto").slice(0, 60); ED.rot = 0; ED.fx = ED.fy = false; ED.rcache = null; ED.crop = { x: 0, y: 0, w: 1, h: 1 }; ED.ar = 0; ED.adj = zeroAdj(); ED.preset = "orig"; ED.texts = []; ED.sel = -1;
    $(".hint", P).hidden = true; cv.style.display = "block"; syncTools(); drawPresetThumbs(); setMode("crop"); AT.msg($("#phMsg"), ""); $("#phOut").hidden = false;
  }
  function loadBlob(blob, name) {
    if (!/^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(blob.type || "image/jpeg") && blob.type) return AT.msg($("#phMsg"), "Formato non supportato: usa JPG, PNG o WebP.", "bad");
    if (blob.size > 40 * 1024 * 1024) return AT.msg($("#phMsg"), "Immagine troppo grande (massimo 40 MB).", "bad");
    AT.loadImage(blob).then(function (im) { setImage(im, name); }).catch(function () { AT.msg($("#phMsg"), "Immagine non leggibile.", "bad"); });
  }
  AT.openImage = function (blob, name) { AT.showTab("foto"); loadBlob(blob, name); };

  /* ---------- crop: interazione ---------- */
  function toN(e) { var r = cv.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1), r: r }; }
  function hit(n) {
    var c = ED.crop, r = n.r, tol = 20 / r.width, tolY = 20 / r.height, nearX = function (v) { return Math.abs(n.x - v) < tol; }, nearY = function (v) { return Math.abs(n.y - v) < tolY; };
    var L = nearX(c.x), Rr = nearX(c.x + c.w), T = nearY(c.y), B = nearY(c.y + c.h);
    if (L && T) return "tl"; if (Rr && T) return "tr"; if (L && B) return "bl"; if (Rr && B) return "br";
    if (!ED.ar) { if (L && n.y > c.y && n.y < c.y + c.h) return "l"; if (Rr && n.y > c.y && n.y < c.y + c.h) return "r"; if (T && n.x > c.x && n.x < c.x + c.w) return "t"; if (B && n.x > c.x && n.x < c.x + c.w) return "b"; }
    if (n.x > c.x && n.x < c.x + c.w && n.y > c.y && n.y < c.y + c.h) return "move"; return null;
  }
  function pdown(e) {
    if (!hasImg()) return; var n = toN(e);
    if (ED.mode === "crop") { var m = hit(n); if (!m) return; dragM = { m: m, c0: { x: ED.crop.x, y: ED.crop.y, w: ED.crop.w, h: ED.crop.h }, n0: n }; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
    else if (ED.mode === "text" && ED.sel >= 0) { dragM = { m: "text", dx: n.x - ED.texts[ED.sel].x, dy: n.y - ED.texts[ED.sel].y }; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
  }
  function pmove(e) {
    if (!dragM) { if (ED.mode === "crop" && hasImg() && e.pointerType === "mouse") { var m = hit(toN(e)); cv.style.cursor = m === "move" ? "move" : m ? (m === "tl" || m === "br" ? "nwse-resize" : m === "tr" || m === "bl" ? "nesw-resize" : m === "l" || m === "r" ? "ew-resize" : "ns-resize") : "default"; } return; }
    var n = toN(e), c = ED.crop, c0 = dragM.c0, R = rotated(), MIN = 0.05;
    if (dragM.m === "text") { var t = ED.texts[ED.sel]; t.x = clamp(n.x - dragM.dx, 0, 1); t.y = clamp(n.y - dragM.dy, 0, 1); syncText(); schedule(); return; }
    if (dragM.m === "move") { c.x = clamp(c0.x + (n.x - dragM.n0.x), 0, 1 - c0.w); c.y = clamp(c0.y + (n.y - dragM.n0.y), 0, 1 - c0.h); schedule(); return; }
    var m = dragM.m, x1 = c0.x, y1 = c0.y, x2 = c0.x + c0.w, y2 = c0.y + c0.h;
    if (ED.ar && m.length === 2) { // angoli con rapporto bloccato
      var ax = m[1] === "l" ? x2 : x1, ay = m[0] === "t" ? y2 : y1, dx = Math.abs(n.x - ax), dy = Math.abs(n.y - ay), ar = ED.ar * R.height / R.width; // ar in unità normalizzate
      var w = Math.max(dx, dy * ar); w = Math.max(MIN, w); var hh = w / ar; var maxW = m[1] === "l" ? ax : 1 - ax, maxH = m[0] === "t" ? ay : 1 - ay; if (w > maxW) { w = maxW; hh = w / ar; } if (hh > maxH) { hh = maxH; w = hh * ar; }
      x1 = m[1] === "l" ? ax - w : ax; x2 = x1 + w; y1 = m[0] === "t" ? ay - hh : ay; y2 = y1 + hh;
    } else {
      if (m.indexOf("l") >= 0) x1 = clamp(n.x, 0, x2 - MIN); if (m.indexOf("r") >= 0) x2 = clamp(n.x, x1 + MIN, 1); if (m.indexOf("t") >= 0) y1 = clamp(n.y, 0, y2 - MIN); if (m.indexOf("b") >= 0) y2 = clamp(n.y, y1 + MIN, 1);
    }
    c.x = x1; c.y = y1; c.w = x2 - x1; c.h = y2 - y1; schedule();
  }
  function pup() { dragM = null; }
  function setAspect(ar) { // ar = larghezza/altezza in pixel (0 = libero)
    ED.ar = ar; if (!hasImg()) return; if (!ar) { markAr(); schedule(); return; }
    var R = rotated(), rr = R.width / R.height, w, hh; if (ar > rr) { w = 1; hh = rr / ar; } else { hh = 1; w = ar / rr; }
    ED.crop = { x: (1 - w) / 2, y: (1 - hh) / 2, w: w, h: hh }; markAr(); schedule();
  }
  function markAr() { $$("#phAr button").forEach(function (b) { b.classList.toggle("on", +b.dataset.ar === ED.ar); }); }
  function rot(dir) { ED.rot = (ED.rot + (dir > 0 ? 90 : 270)) % 360; ED.crop = { x: 0, y: 0, w: 1, h: 1 }; if (ED.ar) { var a = 1 / ED.ar; setAspect(a); markAr(); } schedule(); }
  function flip(axis) { if (axis === "x") { ED.fx = !ED.fx; ED.crop.x = 1 - ED.crop.x - ED.crop.w; } else { ED.fy = !ED.fy; ED.crop.y = 1 - ED.crop.y - ED.crop.h; } schedule(); }

  /* ---------- interfaccia ---------- */
  var tools = {}, sliders = {};
  function setMode(m) {
    ED.mode = m; $$("#phSub .chip").forEach(function (c) { c.classList.toggle("on", c.dataset.m === m); c.setAttribute("aria-pressed", c.dataset.m === m ? "true" : "false"); });
    for (var k in tools) tools[k].hidden = k !== m; cv.style.touchAction = m === "crop" || (m === "text" && ED.sel >= 0) ? "none" : "auto"; if (m === "text" && ED.sel < 0 && ED.texts.length) selText(0); schedule();
  }
  function build() {
    P.appendChild(h("h2", "at-h", "Editor foto"));
    P.appendChild(h("p", "muted sm", "Carica una tua foto, ritaglia, scegli un filtro, regola la luce e aggiungi un testo. Poi scarica, salva in libreria o pubblica nel tuo profilo. Foto di persone maggiorenni, con il loro consenso."));
    var top = h("div", "at-row"), fi = h("input", "", null, { type: "file", accept: "image/jpeg,image/png,image/webp,image/*", hidden: "", id: "phFile" });
    top.appendChild(AT.btn("Scegli una foto", "primary sm", function () { fi.click(); })); top.appendChild(fi);
    top.appendChild(AT.btn("Dalla libreria", "ghost sm", function () { toggleLib(); }));
    P.appendChild(top); fi.addEventListener("change", function () { var f = fi.files[0]; fi.value = ""; if (f) loadBlob(f, f.name.replace(/\.[^.]+$/, "")); });
    P.appendChild(h("div", "at-grid", null, { id: "phLib", hidden: "" }));
    var st = h("div", "at-stage"); cv = h("canvas", "", null, { id: "phCv", role: "img", "aria-label": "Anteprima della foto" }); cx = cv.getContext("2d"); st.appendChild(cv); st.appendChild(h("p", "hint", "Scegli una foto per cominciare. Resta tutto sul tuo dispositivo.")); P.appendChild(st);
    cv.width = 4; cv.height = 4; cv.style.display = "none";
    cv.addEventListener("pointerdown", pdown); cv.addEventListener("pointermove", pmove); cv.addEventListener("pointerup", pup); cv.addEventListener("pointercancel", pup);
    st.addEventListener("dragover", function (e) { e.preventDefault(); }); st.addEventListener("drop", function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) loadBlob(f, f.name.replace(/\.[^.]+$/, "")); });
    P.appendChild(h("p", "fine", "", { id: "phInfo" }));
    var out = h("div", "", null, { id: "phOut", hidden: "" }); P.appendChild(out);
    var sub = h("div", "at-sub", null, { id: "phSub", role: "group", "aria-label": "Strumenti" });
    [["crop", "Ritaglio"], ["filter", "Filtri"], ["adj", "Regola"], ["text", "Testo"]].forEach(function (x) { var c = h("button", "chip", x[1], { type: "button", "data-m": x[0], "aria-pressed": "false" }); c.addEventListener("click", function () { setMode(x[0]); }); sub.appendChild(c); }); out.appendChild(sub);

    // ritaglio
    var tc = h("div", "at-tool"); tools.crop = tc; var ar = h("div", "at-row", null, { id: "phAr" });
    [["Libero", 0], ["1:1", 1], ["4:5", 0.8], ["3:4", 0.75], ["16:9", 16 / 9], ["9:16", 9 / 16]].forEach(function (x) { var b = AT.btn(x[0], "ghost sm", function () { setAspect(x[1]); }, { "data-ar": x[1] }); ar.appendChild(b); }); tc.appendChild(ar);
    var rr = h("div", "at-row"); rr.appendChild(AT.btn("⟲ Ruota", "ghost sm", function () { rot(-1); })); rr.appendChild(AT.btn("⟳ Ruota", "ghost sm", function () { rot(1); })); rr.appendChild(AT.btn("↔ Specchia", "ghost sm", function () { flip("x"); })); rr.appendChild(AT.btn("↕ Capovolgi", "ghost sm", function () { flip("y"); })); rr.appendChild(AT.btn("Ripristina ritaglio", "ghost sm", function () { ED.crop = { x: 0, y: 0, w: 1, h: 1 }; ED.ar = 0; markAr(); schedule(); })); tc.appendChild(rr);
    tc.appendChild(h("p", "fine", "Trascina gli angoli o i lati del riquadro; trascina dentro per spostarlo.")); out.appendChild(tc);

    // filtri
    var tf = h("div", "at-tool", null, { hidden: "" }); tools.filter = tf; tf.appendChild(h("div", "at-presets", null, { id: "phPre", role: "group", "aria-label": "Filtri" })); out.appendChild(tf);
    // regolazioni
    var ta = h("div", "at-tool", null, { hidden: "" }); tools.adj = ta;
    [["bri", "Luminosità", -100, 100], ["con", "Contrasto", -100, 100], ["sat", "Saturazione", -100, 100], ["warm", "Temperatura", -100, 100], ["fade", "Dissolvenza", 0, 100], ["vig", "Vignettatura", 0, 100], ["blur", "Sfocatura", 0, 100], ["grain", "Grana", 0, 100]].forEach(function (x) { var w = AT.rng(x[1], { min: x[2], max: x[3], val: 0, def: 0, cb: function (v) { ED.adj[x[0]] = v; schedule(); } }); sliders[x[0]] = w; ta.appendChild(w); });
    ta.appendChild(AT.btn("Azzera regolazioni", "ghost sm", function () { ED.adj = zeroAdj(); for (var k in sliders) sliders[k].set(0); schedule(); })); out.appendChild(ta);
    // testo
    var tt = h("div", "at-tool", null, { hidden: "" }); tools.text = tt;
    var tr = h("div", "at-row", null, { id: "phTexts" }); tt.appendChild(tr);
    var add = AT.btn("+ Aggiungi testo", "ghost sm", function () { if (ED.texts.length >= 4) return AT.msg($("#phMsg"), "Massimo 4 testi.", "bad"); ED.texts.push({ t: "Il tuo testo", x: 0.5, y: 0.5, size: 8, color: "#ffffff", font: "serif", bold: true, stroke: true, align: "center", op: 100 }); selText(ED.texts.length - 1); }); tt.appendChild(add);
    var tp = h("div", "at-col", null, { id: "phTP", hidden: "" });
    tp.appendChild(h("label", "at-lbl", "Testo (fino a 4 righe)", { for: "phT" })); var ta2 = h("textarea", "at-ta", null, { id: "phT", rows: "2", maxlength: "120", style: "min-height:60px" }); tp.appendChild(ta2);
    ta2.addEventListener("input", function () { if (ED.sel >= 0) { ED.texts[ED.sel].t = ta2.value; relabel(); schedule(); } });
    var r1 = h("div", "at-row"); var fs = AT.sel([["sans", "Sans"], ["serif", "Serif"], ["mono", "Mono"], ["script", "Corsivo"]], "serif", function (v) { ED.texts[ED.sel].font = v; schedule(); }, "Carattere"); fs.id = "phFont"; r1.appendChild(fs);
    var col = h("input", "", null, { type: "color", id: "phCol", value: "#ffffff", "aria-label": "Colore del testo", style: "width:44px;height:38px;border:0;background:none;padding:0" }); col.addEventListener("input", function () { ED.texts[ED.sel].color = col.value; schedule(); }); r1.appendChild(col);
    [["B", "bold", "Grassetto"], ["Contorno", "stroke", "Contorno scuro"]].forEach(function (x) { var b = AT.btn(x[0], "ghost sm", function () { var t = ED.texts[ED.sel]; t[x[1]] = !t[x[1]]; b.classList.toggle("on", t[x[1]]); schedule(); }, { id: "ph_" + x[1], title: x[2] }); r1.appendChild(b); });
    [["⇤", "left"], ["↔", "center"], ["⇥", "right"]].forEach(function (x) { r1.appendChild(AT.btn(x[0], "ghost sm", function () { ED.texts[ED.sel].align = x[1]; schedule(); }, { "aria-label": "Allinea " + x[1] })); });
    tp.appendChild(r1);
    tp.appendChild(AT.rng("Dimensione", { min: 2, max: 30, val: 8, def: 8, fmt: function (v) { return v + "%"; }, cb: function (v) { ED.texts[ED.sel].size = v; schedule(); } })); sliders.tsize = tp.lastChild;
    tp.appendChild(AT.rng("Opacità", { min: 10, max: 100, val: 100, def: 100, fmt: function (v) { return v + "%"; }, cb: function (v) { ED.texts[ED.sel].op = v; schedule(); } })); sliders.top = tp.lastChild;
    var rm = AT.btn2("Elimina testo", "Confermi?", function () { ED.texts.splice(ED.sel, 1); ED.sel = -1; relabel(); $("#phTP").hidden = true; schedule(); }); tp.appendChild(rm); tt.appendChild(tp);
    tt.appendChild(h("p", "fine", "Trascina il testo sull'anteprima per spostarlo.")); out.appendChild(tt);

    // uscita
    out.appendChild(h("h3", "at-h2", "Esporta"));
    var ex = h("div", "at-row"); var fm = AT.sel([["jpeg", "JPG"], ["webp", "WebP"], ["png", "PNG"]], "jpeg", function () {}, "Formato"); fm.id = "phFmt"; var sz = AT.sel([[1080, "1080 px"], [1600, "1600 px"], [2048, "2048 px"], [2400, "Massima (2400 px)"]], 1600, function () {}, "Lato lungo"); sz.id = "phSize";
    ex.appendChild(fm); ex.appendChild(sz); ex.appendChild(AT.btn("Scarica", "primary sm", function (e, b) { exportImg(b).then(function (r) { if (r) AT.download(r.blob, "atelier-" + AT.slug(ED.name) + "." + r.ext); }); }, { id: "phDl" }));
    ex.appendChild(AT.btn("Salva in libreria", "ghost sm", function (e, b) { exportImg(b).then(function (r) { if (!r) return; return OVLib.put("image", ED.name, r.blob, { w: r.w, h: r.h, from: "atelier" }).then(function () { AT.msg($("#phMsg"), "Salvata nella libreria di questo dispositivo.", "ok"); if (AT.libRefresh) AT.libRefresh(); }).catch(function (er) { AT.msg($("#phMsg"), er.message, "bad"); }); }); }));
    out.appendChild(ex); out.appendChild(h("p", "fine", "L'esportazione toglie i metadati della foto (EXIF, posizione GPS).")); out.appendChild(h("p", "guard", "", { id: "phMsg", role: "status" }));

    // pubblicazione
    out.appendChild(h("h3", "at-h2", "Pubblica nel tuo profilo"));
    out.appendChild(h("p", "muted sm", "La foto diventa un post del tuo profilo creator e passa dalla revisione dello staff, come ogni contenuto. Nessuna pubblicazione automatica: parte solo quando premi il pulsante."));
    out.appendChild(h("label", "at-lbl", "Testo del post (facoltativo)", { for: "phCaption" })); var cap = h("textarea", "at-ta", null, { id: "phCaption", maxlength: "500", rows: "3", placeholder: "Scrivi qualcosa, oppure prepara la didascalia con l'assistente…" }); out.appendChild(cap);
    var cnt = h("div", "at-cnt", "0 / 500"); out.appendChild(cnt); cap.addEventListener("input", function () { cnt.textContent = cap.value.length + " / 500"; });
    out.appendChild(AT.btn("Prepara la didascalia…", "ghost sm", function () { AT.showTab("didascalia"); }));
    var rl = h("label", "at-check"); rl.appendChild(h("input", "", null, { type: "checkbox", id: "phRights" })); rl.appendChild(h("span", "", "Confermo che la foto è mia o che ho i diritti per pubblicarla, che ritrae solo persone maggiorenni che hanno dato il consenso, e accetto le regole 18+ di OurVelvet (safeword ROSSO).")); out.appendChild(rl);
    var go = AT.btn("Pubblica", "primary", function () { publish(go); }, { id: "phGo", disabled: "" }); go.style.marginTop = "10px"; out.appendChild(go);
    out.appendChild(h("p", "guard", "", { id: "phPubMsg", role: "status" })); out.appendChild(h("p", "fine", "", { id: "phPubHint" }));
    $("#phRights").addEventListener("change", updPub); AT.onMe(updPub);
  }
  function updPub() { var go = $("#phGo"); if (!go) return; var ok = hasImg() && AT.canPublish() && $("#phRights").checked; go.disabled = !ok; $("#phPubHint").textContent = !AT.me.addr ? "Accedi con OurVelvet (qui sotto) per pubblicare." : !AT.me.prof ? "Crea prima il tuo profilo creator nella sezione Creator." : !hasImg() ? "Carica una foto." : !$("#phRights").checked ? "Conferma i diritti per attivare «Pubblica»." : ""; }
  function relabel() { var b = $("#phTexts"); b.textContent = ""; ED.texts.forEach(function (t, i) { var c = AT.btn((t.t || "(vuoto)").split("\n")[0].slice(0, 14), "ghost sm" + (i === ED.sel ? " on" : ""), function () { selText(i); }); b.appendChild(c); }); }
  function selText(i) {
    ED.sel = i; relabel(); var t = ED.texts[i], tp = $("#phTP"); tp.hidden = !t; if (!t) return; cv.style.touchAction = "none"; syncText(); schedule();
  }
  function syncText() { var t = ED.texts[ED.sel]; if (!t) return; $("#phT").value = t.t; $("#phFont").value = t.font; $("#phCol").value = t.color; $("#ph_bold").classList.toggle("on", t.bold); $("#ph_stroke").classList.toggle("on", t.stroke); sliders.tsize.set(t.size); sliders.top.set(t.op); }
  function syncTools() { for (var k in sliders) if (ED.adj[k] !== undefined) sliders[k].set(ED.adj[k]); relabel(); $("#phTP").hidden = true; markAr(); $$("#phPre .at-pre").forEach(function (b) { b.classList.toggle("on", b.dataset.p === ED.preset); }); updPub(); }
  function drawPresetThumbs() {
    var box = $("#phPre"); box.textContent = ""; var saved = { rot: ED.rot, crop: ED.crop, adj: ED.adj, preset: ED.preset, texts: ED.texts }, R = rotated();
    PRESETS.forEach(function (p) {
      var b = h("button", "at-pre" + (p[0] === ED.preset ? " on" : ""), null, { type: "button", "data-p": p[0], "aria-label": "Filtro " + p[1] }), c = D.createElement("canvas"); ED.adj = zeroAdj(); ED.preset = p[0]; ED.texts = []; ED.crop = { x: 0, y: 0, w: 1, h: 1 }; render(c, 96); b.appendChild(c); b.appendChild(h("span", "", p[1]));
      b.addEventListener("click", function () { ED.preset = p[0]; $$("#phPre .at-pre").forEach(function (x) { x.classList.toggle("on", x === b); }); schedule(); }); box.appendChild(b);
    });
    ED.adj = saved.adj; ED.preset = saved.preset; ED.texts = saved.texts; ED.crop = saved.crop;
    $$("#phPre canvas").forEach(function (c) { c.style.width = "64px"; c.style.height = "64px"; });
  }

  /* ---------- esportazione e pubblicazione ---------- */
  var busyEx = false;
  function exportImg(btn, opt) {
    if (!hasImg() || busyEx) return Promise.resolve(null); busyEx = true; if (btn) btn.disabled = true;
    var fmt = (opt && opt.fmt) || $("#phFmt").value, edge = (opt && opt.edge) || +$("#phSize").value, q = (opt && opt.q) || 0.9, c = D.createElement("canvas"), type = fmt === "png" ? "image/png" : fmt === "webp" ? "image/webp" : "image/jpeg";
    render(c, edge, true); var ext = fmt === "jpeg" ? "jpg" : fmt;
    if (fmt === "jpeg") { var g = D.createElement("canvas"); g.width = c.width; g.height = c.height; var gx = g.getContext("2d"); gx.fillStyle = "#000"; gx.fillRect(0, 0, g.width, g.height); gx.drawImage(c, 0, 0); c = g; }
    return AT.canvasBlob(c, type, q).then(function (b) { return b ? { blob: b, ext: ext, w: c.width, h: c.height, type: type, canvas: c } : null; }).catch(function () { return null; }).then(function (r) { busyEx = false; if (btn) btn.disabled = false; if (!r) AT.msg($("#phMsg"), "Esportazione non riuscita.", "bad"); return r; });
  }
  function fitUnder(maxBytes) { // JPG/WebP sotto il limite del server
    var fmt = $("#phFmt").value === "png" ? "jpeg" : $("#phFmt").value, edge = +$("#phSize").value, q = 0.9, tries = 0;
    function step() { return exportImg(null, { fmt: fmt, edge: edge, q: q }).then(function (r) { if (!r) return null; if (r.blob.size <= maxBytes || tries >= 6) return r.blob.size <= maxBytes ? r : null; tries++; if (q > 0.6) q -= 0.1; else edge = Math.round(edge * 0.85); return step(); }); }
    return step();
  }
  function publish(go) {
    var m = $("#phPubMsg"); if (go.disabled) return; go.disabled = true; AT.msg(m, "Preparo la foto…");
    fitUnder(4.8 * 1024 * 1024).then(function (r) {
      if (!r) throw new Error("Impossibile portare la foto sotto i 5 MB: scegli una misura più piccola.");
      AT.msg(m, "Carico la foto…"); return AT.api("POST", "/media", undefined, r.blob);
    }).then(function (u) {
      if (!u.ok) throw new Error(u.errore || "Caricamento non riuscito"); var text = $("#phCaption").value.trim().slice(0, 500);
      return AT.api("POST", "/posts", { text: text, media: u.media });
    }).then(function (x) {
      if (!x.ok) throw new Error(x.errore || "Pubblicazione non riuscita");
      AT.msg(m, x.stato === "in_revisione" ? "Inviato! La foto passa dalla revisione dello staff e poi compare nel tuo profilo." : "Pubblicato nel tuo profilo!", "ok"); $("#phRights").checked = false;
    }).catch(function (e) { AT.msg(m, e.message, "bad"); }).then(updPub);
  }
  function toggleLib() {
    var box = $("#phLib"); if (!box.hidden) { box.hidden = true; return; } box.hidden = false; box.textContent = "";
    OVLib.list("image").then(function (a) {
      if (!a.length) { box.appendChild(h("p", "muted sm", "La libreria è vuota: salva qui le foto dall'editor o aggiungile dalla scheda «Bozze e libreria».")); return; }
      a.slice(0, 40).forEach(function (it) { var c = h("div", "at-card"), im = h("img", "", null, { alt: it.name, loading: "lazy", src: URL.createObjectURL(it.blob) }); c.appendChild(im); c.appendChild(h("b", "", it.name)); c.appendChild(AT.btn("Apri", "ghost sm", function () { loadBlob(it.blob, it.name); box.hidden = true; })); box.appendChild(c); });
    }).catch(function (e) { box.appendChild(h("p", "muted sm", e.message || "Libreria non disponibile.")); });
  }
  AT.photoState = ED; AT.photoRender = render; AT.photoExport = exportImg;
  build();
})(window);
