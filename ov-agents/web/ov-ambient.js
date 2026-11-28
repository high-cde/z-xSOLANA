/* OV Ambient · stelle colorate, micro-animazioni tra i personaggi e radio lofi CC0 · © 2026 ZDOS1.3
   Leggero: si ferma quando la scheda è nascosta, rispetta "riduci movimento", nessun popup. */
(function () {
  "use strict";
  if (window.__ovAmbient) return; window.__ovAmbient = 1;
  var P = location.pathname;
  if (/^\/(zdesk|launcher|aesir|ide)(\/|$)/.test(P) || window.top !== window) return;
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var BASE = "/ov-agents/";
  function css() { if (document.getElementById("ovAmbCss")) return; var l = document.createElement("link"); l.id = "ovAmbCss"; l.rel = "stylesheet"; l.href = BASE + "ov-ambient.css?v=2"; document.head.appendChild(l); }

  /* ---------------- stelle ---------------- */
  function stars() {
    if (document.body.hasAttribute("data-no-stars")) return;
    var old = document.getElementById("zdosStarCanvas"); if (old) old.style.display = "none";
    var cv = document.createElement("canvas"); cv.id = "ovStars"; cv.setAttribute("aria-hidden", "true");
    var hs = getComputedStyle(document.documentElement);
    var htmlBg = hs.backgroundImage !== "none" || !/rgba\(0, 0, 0, 0\)|transparent/.test(hs.backgroundColor);
    cv.className = htmlBg ? "ov-front" : "ov-back";
    document.body.insertBefore(cv, document.body.firstChild);
    var cx = cv.getContext("2d"), dpr = Math.min(1.5, window.devicePixelRatio || 1), w, h, S = [], raf = 0, last = 0, sy = 0;
    var COL = [[255, 61, 127], [245, 195, 108], [255, 156, 194], [103, 232, 249], [196, 167, 255], [255, 240, 220]];
    function size() {
      w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.min(170, Math.round(w * h / 7000)); S = [];
      for (var i = 0; i < n; i++) { var z = i % 3; S.push({ x: Math.random() * w, y: Math.random() * h * 1.6, r: (z === 0 ? .35 : z === 1 ? .6 : .9) + Math.random() * .45, z: z, c: COL[Math.floor(Math.random() * COL.length)], p: Math.random() * 6.28, s: .6 + Math.random() * 1.4 }); }
      draw(performance.now());
    }
    function draw(t) {
      cx.clearRect(0, 0, w, h);
      var sc = reduce ? 0 : sy;
      for (var i = 0; i < S.length; i++) {
        var s = S[i], par = [.03, .07, .13][s.z];
        var y = ((s.y - sc * par) % (h * 1.6) + h * 1.6) % (h * 1.6) - h * .3;
        if (y < -4 || y > h + 4) continue;
        var a = reduce ? .55 : .25 + .6 * (.5 + .5 * Math.sin(t / 1000 * s.s + s.p));
        cx.fillStyle = "rgba(" + s.c[0] + "," + s.c[1] + "," + s.c[2] + "," + (a * (s.z === 2 ? .95 : .8)).toFixed(3) + ")";
        cx.beginPath(); cx.arc(s.x + (reduce ? 0 : Math.sin(t / 9000 + s.p) * 2 * (s.z + 1)), y, s.r, 0, 6.283); cx.fill();
        if (s.z === 2 && a > .75) { cx.fillStyle = "rgba(" + s.c.join(",") + ",.12)"; cx.beginPath(); cx.arc(s.x, y, s.r * 3.2, 0, 6.283); cx.fill(); }
      }
    }
    function loop(t) { raf = requestAnimationFrame(loop); if (t - last < 40) return; last = t; draw(t); }
    function start() { if (!raf && !reduce && !document.hidden) raf = requestAnimationFrame(loop); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
    addEventListener("resize", function () { clearTimeout(size._t); size._t = setTimeout(size, 150); });
    addEventListener("scroll", function () { sy = scrollY; if (reduce) return; }, { passive: true });
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
    size(); start();
  }

  /* ---------------- micro-animazioni tra i personaggi ---------------- */
  var FX = ["♥", "✦", "♪", "★", "♥"];
  function floatBetween(host, a, b, glyph) {
    var hr = host.getBoundingClientRect(), ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
    var g = document.createElement("span"); g.className = "ov-fx"; g.textContent = glyph;
    g.style.left = (ar.left - hr.left + ar.width / 2) + "px"; g.style.top = (ar.top - hr.top + ar.height * .25) + "px";
    g.style.setProperty("--dx", (br.left - ar.left) + "px");
    g.style.color = ["#ff6ba9", "#f5c36c", "#67e8f9", "#c4a7ff"][Math.floor(Math.random() * 4)];
    host.appendChild(g); setTimeout(function () { g.remove(); }, 2300);
  }
  function payIdle() {
    var stage = document.querySelector(".toys-stage"); if (!stage) return;
    var cards = [].slice.call(stage.querySelectorAll(".toy-card")); if (cards.length < 2) return;
    if (getComputedStyle(stage).position === "static") stage.style.position = "relative";
    function tick() {
      if (!document.hidden && !document.querySelector(".ova-sheet.up")) {
        var i = Math.floor(Math.random() * cards.length), j = (i + (Math.random() < .5 ? 1 : cards.length - 1)) % cards.length;
        var A = cards[i], B = cards[j], kind = Math.floor(Math.random() * 3);
        A.classList.add(kind === 0 ? "ov-wave" : kind === 1 ? "ov-nod" : "ov-wave");
        B.classList.add(j > i ? "ov-look-l" : "ov-look-r");
        if (kind !== 1) floatBetween(stage, A, B, FX[Math.floor(Math.random() * FX.length)]);
        setTimeout(function () { A.classList.remove("ov-wave", "ov-nod"); B.classList.remove("ov-look-l", "ov-look-r"); if (Math.random() < .5) { B.classList.add("ov-nod"); floatBetween(stage, B, A, "♥"); setTimeout(function () { B.classList.remove("ov-nod"); }, 1200); } }, 1300);
      }
      setTimeout(tick, 8000 + Math.random() * 6000);
    }
    setTimeout(tick, 4000);
  }
  function homeIdle() {
    var duo = document.getElementById("zdosDuo"); if (!duo) return;
    var wrap = duo.parentNode; if (getComputedStyle(wrap).position === "static") wrap.style.position = "relative";
    var L = ["👋", "bip!", "✦", "♪"], R = ["♥", "ciao!", "✦", "♪"];
    function bub(side, txt) {
      var r = duo.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
      var b = document.createElement("span"); b.className = "ov-say"; b.textContent = txt;
      b.style.left = (r.left - wr.left + r.width * (side === "l" ? .31 : .69)) + "px"; b.style.top = (r.top - wr.top + r.height * .16) + "px";
      wrap.appendChild(b); setTimeout(function () { b.remove(); }, 2200);
    }
    function tick() {
      if (!document.hidden && !document.querySelector(".ova-sheet.up") && !document.querySelector("#zdosSplash:not([hidden])")) {
        var first = Math.random() < .5 ? "l" : "r";
        bub(first, (first === "l" ? L : R)[Math.floor(Math.random() * 4)]);
        setTimeout(function () { bub(first === "l" ? "r" : "l", (first === "l" ? R : L)[Math.floor(Math.random() * 4)]); }, 1100);
        var r = duo.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
        for (var k = 0; k < 3; k++) (function (k) { setTimeout(function () { var g = document.createElement("span"); g.className = "ov-fx"; g.textContent = FX[k + 1]; g.style.left = (r.left - wr.left + r.width * (first === "l" ? .38 : .62)) + "px"; g.style.top = (r.top - wr.top + r.height * .4) + "px"; g.style.setProperty("--dx", (first === "l" ? 1 : -1) * r.width * .22 + "px"); g.style.color = ["#ff6ba9", "#f5c36c", "#67e8f9"][k]; wrap.appendChild(g); setTimeout(function () { g.remove(); }, 2300); }, 300 + k * 250); })(k);
      }
      setTimeout(tick, 9000 + Math.random() * 6000);
    }
    setTimeout(tick, 5500);
  }

  /* ---------------- radio lofi (brani CC0, ospitati sul nostro server) ---------------- */
  var KEY = "ov_lofi_v1", tracks = null, au = null, pill, st;
  try { st = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { st = {}; }
  function saveSt() { try { if (au) { st.t = au.currentTime || 0; st.ts = Date.now(); } localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function loadTracks() { return tracks ? Promise.resolve(tracks) : fetch(BASE + "musica/tracks.json", { cache: "force-cache" }).then(function (r) { return r.json(); }).then(function (j) { tracks = j; return j; }); }
  function label(txt, on) { pill.querySelector(".ov-l-t").textContent = txt; pill.classList.toggle("on", !!on); pill.querySelector(".ov-l-b").setAttribute("aria-label", on ? "Metti in pausa la musica lofi" : "Ascolta la musica lofi"); pill.querySelector(".ov-l-i").textContent = on ? "❚❚" : "▶"; }
  function setTrack(i, t) {
    var tr = tracks[(i % tracks.length + tracks.length) % tracks.length]; st.track = (i % tracks.length + tracks.length) % tracks.length;
    au.src = BASE + "musica/" + tr.file; au.dataset.title = tr.title;
    if (t) au.addEventListener("loadedmetadata", function f() { au.removeEventListener("loadedmetadata", f); try { au.currentTime = Math.min(t, (au.duration || 9999) - 1); } catch (e) {} });
    pill.title = "Lofi 24/7 · «" + tr.title + "» di " + tr.artist + " · " + tr.license + " (dominio pubblico)";
  }
  function ensureAudio() {
    if (au) return Promise.resolve();
    return loadTracks().then(function () {
      au = new Audio(); au.preload = "none"; au.volume = typeof st.vol === "number" ? st.vol : .22; au.loop = false;
      au.addEventListener("ended", function () { setTrack((st.track || 0) + 1, 0); au.play().catch(function () {}); });
      var resumeT = st.t || 0; // riprende dal punto salvato nella pagina precedente
      setTrack(st.track || 0, resumeT);
      setInterval(function () { if (au && !au.paused) saveSt(); }, 2000);
      addEventListener("pagehide", saveSt);
    });
  }
  function play(fromUser) {
    return ensureAudio().then(function () { return au.play(); }).then(function () { st.on = true; saveSt(); label(au.dataset.title || "Lofi", true); pill.classList.remove("wait"); })
      .catch(function () { if (!fromUser) { pill.classList.add("wait"); label("Tocca per riprendere", false); armResume(); } });
  }
  function pause() { if (au) au.pause(); st.on = false; saveSt(); label("Lofi", false); }
  function armResume() {
    function go(e) { if (e && e.target && pill.contains(e.target)) return; document.removeEventListener("pointerdown", go, true); document.removeEventListener("keydown", go, true); if (st.on) play(true); }
    document.addEventListener("pointerdown", go, true); document.addEventListener("keydown", go, true);
  }
  function bindOld() {
    // la home di ourvelvet.online ha già un pulsante «Attiva Lo-Fi» (generatore Web Audio): lo colleghiamo alla stessa radio
    var ob = document.getElementById("lofiBtn"); if (!ob) return;
    var os = document.getElementById("lofiState");
    document.addEventListener("click", function (e) { if (e.target === ob || ob.contains(e.target)) { e.stopPropagation(); e.preventDefault(); if (au && !au.paused) pause(); else play(true); } }, true);
    setInterval(function () { var on = au && !au.paused; ob.textContent = on ? "❚❚ Pausa Lo-Fi" : "▶ Attiva Lo-Fi"; if (os) os.textContent = on ? "In onda: «" + (au.dataset.title || "Lofi") + "» · HoliznaCC0 · CC0" : "Radio lofi 24/7 · brani CC0"; }, 1000);
  }
  function lofi() {
    pill = document.createElement("div"); pill.className = "ov-lofi"; pill.setAttribute("role", "group"); pill.setAttribute("aria-label", "Musica lofi");
    pill.innerHTML = '<button type="button" class="ov-l-b"><span class="ov-l-i">▶</span><span class="ov-l-t">Lofi</span></button><button type="button" class="ov-l-n" aria-label="Brano successivo">⏭</button>';
    document.body.appendChild(pill);
    pill.querySelector(".ov-l-b").onclick = function () { if (au && !au.paused) pause(); else play(true); };
    pill.querySelector(".ov-l-n").onclick = function () { ensureAudio().then(function () { setTrack((st.track || 0) + 1, 0); return play(true); }); };
    label("Lofi", false);
    if (st.on) play(false);
  }

  function init() { css(); stars(); payIdle(); homeIdle(); lofi(); bindOld(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
