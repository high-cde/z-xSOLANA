/* Atelier · nucleo: utilità, schede, sessione e API del profilo creator. © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var D = W.document, GATE_KEY = "ov-studio-18";
  function h(tag, cls, txt, at) { var e = D.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; if (at) for (var k in at) e.setAttribute(k, at[k]); return e; }
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  var AT = W.AT = { h: h, $: $, $$: $$, clamp: clamp, me: { addr: null, prof: null }, hooks: [], tabs: {} };

  AT.btn = function (txt, cls, fn, at) { var b = h("button", "btn " + (cls || "ghost sm"), txt, at || {}); b.type = "button"; if (fn) b.addEventListener("click", function (e) { fn(e, b); }); return b; };
  // conferma in due tempi, senza finestre di dialogo: il primo clic arma il pulsante, il secondo conferma
  AT.btn2 = function (txt, confirmTxt, fn, cls) { var b = AT.btn(txt, cls || "ghost sm"), t; b.addEventListener("click", function () { if (b.dataset.arm) { clearTimeout(t); delete b.dataset.arm; b.textContent = txt; fn(); return; } b.dataset.arm = "1"; b.textContent = confirmTxt; t = setTimeout(function () { delete b.dataset.arm; b.textContent = txt; }, 4000); }); return b; };
  AT.msg = function (el, t, cls) { el.textContent = t || ""; el.className = "guard" + (cls ? " " + cls : ""); };
  AT.fmtSize = function (n) { return n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB"; };
  AT.stamp = function () { var d = new Date(); function p(n) { return (n < 10 ? "0" : "") + n; } return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()); };
  AT.slug = function (s) { return String(s || "file").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "file"; };
  AT.download = function (blob, name) { var a = h("a", "", null, { href: URL.createObjectURL(blob), download: name }); D.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2500); };
  AT.rng = function (label, o) { // slider con etichetta e valore
    var w = h("label", "at-rng"), s = h("span", "", label), i = h("input", "", null, { type: "range", min: o.min, max: o.max, step: o.step || 1, value: o.val }), out = h("output", "", ""); i.setAttribute("aria-label", label);
    function upd() { out.textContent = o.fmt ? o.fmt(+i.value) : i.value; } upd();
    i.addEventListener("input", function () { upd(); o.cb(+i.value, i); }); i.addEventListener("dblclick", function () { i.value = o.def != null ? o.def : o.val; upd(); o.cb(+i.value, i); });
    w.appendChild(s); w.appendChild(i); w.appendChild(out); w.set = function (v) { i.value = v; upd(); }; w.input = i; return w;
  };
  AT.sel = function (opts, val, fn, aria) { var s = h("select", "at-sel sm", null, { "aria-label": aria || "" }); opts.forEach(function (o) { var op = h("option", "", o[1], { value: o[0] }); if (String(o[0]) === String(val)) op.selected = true; s.appendChild(op); }); s.addEventListener("change", function () { fn(s.value); }); return s; };
  AT.canvasBlob = function (cv, type, q) { return new Promise(function (ok) { if (cv.toBlob) cv.toBlob(function (b) { ok(b); }, type, q); else { var u = cv.toDataURL(type, q).split(","), bin = atob(u[1]), a = new Uint8Array(bin.length); for (var i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i); ok(new Blob([a], { type: type })); } }); };
  AT.loadImage = function (blob) { // rispetta l'orientamento EXIF
    if (W.createImageBitmap) return W.createImageBitmap(blob, { imageOrientation: "from-image" }).catch(function () { return viaImg(blob); });
    return viaImg(blob);
    function viaImg(b) { return new Promise(function (ok, ko) { var u = URL.createObjectURL(b), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); ok(im); }; im.onerror = function () { URL.revokeObjectURL(u); ko(new Error("Immagine non leggibile")); }; im.src = u; }); }
  };
  AT.imgSize = function (im) { return { w: im.naturalWidth || im.width, h: im.naturalHeight || im.height }; };

  /* ---------- API del social (stessa sessione firma di Creator e Z-Sound) ---------- */
  AT.api = function (method, path, body, raw) {
    var o = { method: method, credentials: "same-origin", cache: "no-store", headers: { "X-OV-Social": "1" } };
    if (raw) { o.body = raw; o.headers["Content-Type"] = raw.type || "application/octet-stream"; } else if (body !== undefined) { o.body = JSON.stringify(body); o.headers["Content-Type"] = "application/json"; }
    return fetch("/api/social" + path, o).then(function (r) { return r.json().catch(function () { return { ok: false, errore: "Risposta non valida (" + r.status + ")" }; }).then(function (j) { j.__s = r.status; return j; }); });
  };
  AT.onMe = function (fn) { AT.hooks.push(fn); fn(AT.me); };
  function setSession(j) {
    AT.me.addr = j && j.autenticato ? j.address : null; AT.me.prof = j && j.profilo ? j.profilo : null;
    var chip = $("#meChip"); chip.hidden = !AT.me.addr; if (AT.me.addr) chip.textContent = AT.me.prof ? "@" + AT.me.prof.handle : AT.me.addr.slice(0, 4) + "…" + AT.me.addr.slice(-4);
    $("#accesso").hidden = !!AT.me.addr; $("#meNote").textContent = AT.me.addr && !AT.me.prof ? "Hai fatto l'accesso ma non hai ancora un profilo creator. Crealo nella sezione Creator (dichiarazione 18+, termini e consenso)." : "Per pubblicare nel profilo serve la firma OurVelvet con il tuo wallet (nessun costo, nessuna transazione). L'editor, le didascalie, lo slideshow e le bozze funzionano anche senza accesso.";
    AT.hooks.forEach(function (f) { try { f(AT.me); } catch (e) {} });
  }
  AT.refreshMe = function () { return AT.api("GET", "/me").then(setSession).catch(function () { setSession(null); }); };
  AT.canPublish = function () { return !!(AT.me.addr && AT.me.prof); };

  /* ---------- schede ---------- */
  function showTab(t) {
    if (!$("#tab-" + t)) t = "foto"; $$(".at-panel").forEach(function (p) { p.hidden = p.id !== "tab-" + t; });
    $$("#atTabs .chip").forEach(function (c) { var on = c.getAttribute("data-tab") === t; c.classList.toggle("on", on); c.setAttribute("aria-selected", on ? "true" : "false"); });
    if (AT.tabs[t]) AT.tabs[t](); try { history.replaceState(null, "", "#" + t); } catch (e) {}
  }
  AT.showTab = showTab;
  AT.sharedCaption = function () { var t = $("#phCaption"); return t ? t.value : ""; };
  AT.setCaption = function (txt) { var t = $("#phCaption"); if (t) { t.value = txt; t.dispatchEvent(new Event("input")); } };

  function showGate(on) { var g = $("#gate"); g.hidden = !on; D.body.style.overflow = on ? "hidden" : ""; }
  function init() {
    var ok = false; try { ok = W.localStorage.getItem(GATE_KEY) === "1"; } catch (e) {} showGate(!ok);
    $("#gateOk").addEventListener("click", function () { try { W.localStorage.setItem(GATE_KEY, "1"); } catch (e) {} showGate(false); });
    $$("#atTabs .chip").forEach(function (c) { c.addEventListener("click", function () { showTab(c.getAttribute("data-tab")); }); });
    D.addEventListener("atelier-ready", function () { var t = (location.hash || "#foto").slice(1); showTab(["foto", "didascalia", "video", "bozze"].indexOf(t) >= 0 ? t : "foto"); });
    D.addEventListener("zdos-firma-login", function (e) { if (e.detail && e.detail.ok) AT.refreshMe(); });
    AT.refreshMe();
  }
  // i moduli si registrano; quando sono tutti caricati parte l'avvio
  W.addEventListener("load", function () { init(); D.dispatchEvent(new Event("atelier-ready")); });
})(window);
