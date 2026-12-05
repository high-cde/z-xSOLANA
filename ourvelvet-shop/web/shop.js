/* Velvet Shop · funzioni comuni (nessuna dipendenza esterna) · © 2026 ZDOS1.3 · P.IVA 11040550961 */
(function () {
  "use strict";
  var ICON = { audio: "🎧", immagine: "🖼️", pdf: "📄", preset: "🎛️", zip: "🗂️", altro: "✨" };
  var TIPO = { audio: "Audio", immagine: "Immagini", pdf: "PDF", preset: "Preset", zip: "ZIP", altro: "Altro" };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (attrs[k] == null || attrs[k] === false) continue; if (k === "text") e.textContent = attrs[k]; else if (k === "class") e.className = attrs[k]; else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k] === true ? "" : attrs[k]); }
    (kids || []).forEach(function (c) { if (c == null) return; e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", credentials: "same-origin", cache: "no-store", headers: {} };
    if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers["Content-Type"] = "application/json"; }
    return fetch(path, init).then(function (r) {
      return r.json().catch(function () { return { ok: false, errore: "risposta non valida (" + r.status + ")" }; }).then(function (j) { j.__status = r.status; return j; });
    }, function () { return { ok: false, errore: "rete non raggiungibile, riprova" }; });
  }
  function upload(path, file, onProgress) {
    return new Promise(function (ok) {
      var x = new XMLHttpRequest();
      x.open("PUT", path); x.withCredentials = true;
      x.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
      x.setRequestHeader("Content-Type", "application/octet-stream");
      if (x.upload && onProgress) x.upload.onprogress = function (e) { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      x.onload = function () { var j; try { j = JSON.parse(x.responseText); } catch (e) { j = { ok: false, errore: "caricamento non riuscito (" + x.status + ")" }; } ok(j); };
      x.onerror = function () { ok({ ok: false, errore: "rete interrotta durante il caricamento" }); };
      x.send(file);
    });
  }
  function eur(c) { return (c / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" }); }
  function priceLabel(p) {
    if (p.prezzo_cent === 0 && !p.pwyw) return "Gratis";
    if (p.pwyw) return p.prezzo_cent === 0 ? "Gratis o quanto vuoi" : "Da " + eur(p.prezzo_cent) + " · prezzo libero";
    return eur(p.prezzo_cent);
  }
  function size(n) { if (!n) return ""; return n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
  function cover(p, cls) {
    var c = el("div", { class: "vs-cover" + (cls ? " " + cls : "") });
    if (p.cover) { var img = el("img", { src: p.cover, alt: "", loading: "lazy", decoding: "async" }); img.onerror = function () { img.remove(); c.appendChild(el("span", { class: "ico", text: ICON[p.tipo] || ICON.altro })); }; c.appendChild(img); }
    else c.appendChild(el("span", { class: "ico", text: ICON[p.tipo] || ICON.altro, "aria-hidden": "true" }));
    return c;
  }
  function card(p) {
    var cv = cover(p);
    if (p.demo) cv.appendChild(el("span", { class: "vs-badge", text: "Demo ZDOS1.3" }));
    else if (p.creator && p.creator.ufficiale) cv.appendChild(el("span", { class: "vs-badge", text: "ZDOS1.3" }));
    if (p.esaurito) cv.appendChild(el("span", { class: "vs-badge r", text: "Esaurito" }));
    else if (p.rimasti != null) cv.appendChild(el("span", { class: "vs-badge r", text: "Ne restano " + p.rimasti }));
    var price = p.vendibile ? el("span", { class: "vs-price", text: priceLabel(p) }) : el("span", { class: "vs-price soon", text: "Presto in vendita · " + priceLabel(p) });
    return el("a", { class: "vs-card", href: "/shop/p/" + p.id }, [cv, el("div", { class: "vs-meta" }, [el("b", { text: p.titolo }), el("small", { text: "@" + p.creator.handle + " · " + (TIPO[p.tipo] || "File") }), price])]);
  }
  var toastT;
  function toast(msg) {
    var t = $("#vsToast"); if (!t) { t = el("div", { class: "vs-toast", id: "vsToast", role: "status", "aria-live": "polite" }); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("up"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("up"); }, 3200);
  }
  // Accesso con firma wallet (Sign-In With Solana, nessuna transazione): componente condiviso di OurVelvet.
  var firmaLoad = null;
  function mountFirma(box, cb) {
    box.textContent = "";
    if (!firmaLoad) firmaLoad = fetch("/api/firma/health", { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return new Promise(function (ok, ko) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/firma/firma.css"; document.head.appendChild(l);
      var s = document.createElement("script"); s.src = "/firma/firma.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); });
    firmaLoad.then(function () {
      var slot = el("div", { "data-firma-box": "" }, [
        el("button", { type: "button", class: "btn", "data-zdos-firma": "", text: "Accedi con OurVelvet" }),
        el("div", { "data-firma-wallets": "" }),
        el("p", { class: "fm-status", "data-firma-status": "", role: "status", "aria-live": "polite" })
      ]);
      box.appendChild(slot);
      window.ZDOSFirma.mount(slot, function (err) { if (!err && cb) cb(); });
    })
      .catch(function () { box.appendChild(el("p", { class: "ova-note", text: "L'accesso con firma non è disponibile ora." })); });
  }
  function me() { return api("/api/shop/me"); }
  function navOn(key) { $$(".vs-nav a").forEach(function (a) { if (a.getAttribute("data-k") === key) { a.classList.add("on"); a.setAttribute("aria-current", "page"); } }); }
  window.VS = { $: $, $$: $$, el: el, api: api, upload: upload, eur: eur, priceLabel: priceLabel, size: size, cover: cover, card: card, toast: toast, mountFirma: mountFirma, me: me, navOn: navOn, ICON: ICON, TIPO: TIPO };
})();
