/* Atelier · bozze e libreria locale (IndexedDB). Niente parte verso il server e niente viene pubblicato da solo:
   la data è un promemoria, che puoi anche esportare nel calendario (.ics). © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var AT = W.AT, h = AT.h, $ = AT.$, P = $("#tab-bozze"), D = W.document;
  var L = { kind: "all", urls: [] };

  function build() {
    P.appendChild(h("h2", "at-h", "Bozze e libreria"));
    P.appendChild(h("p", "muted sm", "Tutto è salvato solo su questo dispositivo, nel browser: se cancelli i dati del sito o cambi dispositivo non lo ritrovi. Qui la data è un promemoria: nulla viene pubblicato in automatico."));
    P.appendChild(h("h3", "at-h2", "Nuova bozza"));
    P.appendChild(h("label", "at-lbl", "Testo del post", { for: "bzText" })); var t = h("textarea", "at-in", null, { id: "bzText", rows: "4", maxlength: "500", placeholder: "Scrivi qui il testo, oppure creane uno nella scheda Didascalia." }); P.appendChild(t);
    P.appendChild(h("div", "at-cnt", "0 / 500", { id: "bzCnt" })); t.addEventListener("input", function () { $("#bzCnt").textContent = t.value.length + " / 500"; });
    var r = h("div", "at-row"); var l = h("label", "", null); l.style.cssText = "display:grid;gap:2px"; l.appendChild(h("span", "at-lbl", "Promemoria per il (facoltativo)")); l.lastChild.style.margin = "0"; l.appendChild(h("input", "at-in", null, { type: "datetime-local", id: "bzWhen" })); r.appendChild(l); P.appendChild(r);
    var c = h("label", "at-check"); c.appendChild(h("input", "", null, { type: "checkbox", id: "bzImg" })); c.appendChild(h("span", "", "Allega la foto aperta nell'editor (scheda Foto)")); P.appendChild(c);
    var b = h("div", "at-row"); b.appendChild(AT.btn("Salva la bozza", "primary sm", saveDraft, { id: "bzSave" })); b.appendChild(AT.btn("Prendi il testo dalla scheda Foto", "ghost sm", function () { t.value = AT.sharedCaption(); t.dispatchEvent(new Event("input")); })); P.appendChild(b);
    P.appendChild(h("p", "guard", "", { id: "bzMsg", role: "status" }));
    P.appendChild(h("h3", "at-h2", "Bozze salvate")); P.appendChild(h("div", "at-slides", null, { id: "bzList" }));
    P.appendChild(h("h3", "at-h2", "Libreria"));
    var f = h("div", "at-row"); [["all", "Tutto"], ["audio", "Audio"], ["image", "Immagini"]].forEach(function (k) { var x = h("button", "chip" + (k[0] === "all" ? " on" : ""), k[1], { type: "button", "data-k": k[0] }); x.addEventListener("click", function () { L.kind = k[0]; Array.prototype.forEach.call(f.children, function (y) { y.classList.toggle("on", y === x); }); drawLib(); }); f.appendChild(x); }); P.appendChild(f);
    P.appendChild(h("div", "at-grid", null, { id: "bzLib" })); P.appendChild(h("p", "fine", "", { id: "bzUse" }));
    P.appendChild(h("p", "fine", "Le tracce audio arrivano da Z-Sound (scheda Clip → «Salva in libreria»). Le immagini dall'editor foto."));
  }
  function icsEsc(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function ics(it) {
    var w = it.meta.when; if (!w) return null; var d = w.replace(/[-:]/g, "").replace("T", "T"); if (d.length === 13) d += "00"; var n = new Date(), p = function (x) { return (x < 10 ? "0" : "") + x; };
    var st = n.getUTCFullYear() + p(n.getUTCMonth() + 1) + p(n.getUTCDate()) + "T" + p(n.getUTCHours()) + p(n.getUTCMinutes()) + p(n.getUTCSeconds()) + "Z";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OurVelvet//Atelier//IT", "BEGIN:VEVENT", "UID:atelier-" + it.id + "-" + it.at + "@ourvelvet.online", "DTSTAMP:" + st, "DTSTART:" + d, "DURATION:PT15M", "SUMMARY:" + icsEsc("Pubblicare su OurVelvet"), "DESCRIPTION:" + icsEsc(it.meta.text || ""), "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Promemoria", "TRIGGER:-PT15M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n") + "\r\n";
  }
  function saveDraft() {
    var m = $("#bzMsg"), text = $("#bzText").value.trim(), when = $("#bzWhen").value, wantImg = $("#bzImg").checked; if (!text && !wantImg) return AT.msg(m, "Scrivi un testo o allega una foto.", "bad");
    var p = Promise.resolve(null); if (wantImg) { if (!AT.photoState || !AT.photoState.base) return AT.msg(m, "Nessuna foto aperta nell'editor.", "bad"); p = AT.photoExport(null, { fmt: "jpeg", edge: 1600, q: 0.88 }).then(function (r) { return r && r.blob; }); }
    p.then(function (blob) { return OVLib.put("draft", (text || "Bozza con foto").slice(0, 40), blob, { text: text, when: when || "" }); }).then(function () { AT.msg(m, "Bozza salvata.", "ok"); $("#bzText").value = ""; $("#bzCnt").textContent = "0 / 500"; $("#bzWhen").value = ""; $("#bzImg").checked = false; refresh(); }).catch(function (e) { AT.msg(m, e.message || "Salvataggio non riuscito.", "bad"); });
  }
  function fmtWhen(w) { if (!w) return "senza data"; var d = new Date(w); return isNaN(d) ? w : d.toLocaleString("it-IT", { dateStyle: "medium", timeStyle: "short" }); }
  function drawDrafts(a) {
    var b = $("#bzList"); b.textContent = ""; if (!a.length) { b.appendChild(h("p", "muted sm", "Nessuna bozza.")); return; }
    a.forEach(function (it) {
      var late = it.meta.when && new Date(it.meta.when) < new Date(), c = h("div", "at-cap"); c.appendChild(h("p", "", it.meta.text || "(solo foto)"));
      c.appendChild(h("div", "at-cnt", (late ? "Promemoria scaduto · " : "Promemoria: ") + fmtWhen(it.meta.when) + (it.blob ? " · con foto" : "")));
      var r = h("div", "at-row");
      r.appendChild(AT.btn("Usa nel post", "primary sm", function () { if (it.blob) AT.openImage(it.blob, "bozza"); else AT.showTab("foto"); setTimeout(function () { AT.setCaption(it.meta.text || ""); }, 60); }));
      if (it.meta.when) r.appendChild(AT.btn("Calendario (.ics)", "ghost sm", function () { var s = ics(it); if (s) AT.download(new Blob([s], { type: "text/calendar" }), "promemoria-" + it.id + ".ics"); }));
      r.appendChild(AT.btn2("Elimina", "Conferma", function () { OVLib.del(it.id).then(refresh); })); c.appendChild(r); b.appendChild(c);
    });
  }
  var cache = [];
  function drawLib() {
    var g = $("#bzLib"); L.urls.forEach(function (u) { URL.revokeObjectURL(u); }); L.urls = []; g.textContent = "";
    var a = cache.filter(function (x) { return L.kind === "all" ? x.kind !== "draft" : x.kind === L.kind; }); if (!a.length) { g.appendChild(h("p", "muted sm", "Nessun elemento.")); return; }
    a.forEach(function (it) {
      var c = h("div", "at-card"), u = URL.createObjectURL(it.blob); L.urls.push(u);
      if (it.kind === "image") c.appendChild(h("img", "", null, { src: u, alt: it.name, loading: "lazy" })); else c.appendChild(h("audio", "", null, { src: u, controls: "", preload: "none" }));
      c.appendChild(h("b", "", it.name)); c.appendChild(h("small", "", (it.kind === "image" ? "Foto" : "Audio") + " · " + AT.fmtSize(it.size || 0) + (it.meta && it.meta.dur ? " · " + Math.round(it.meta.dur) + " s" : "")));
      var r = h("div", "at-row"); r.style.margin = "0";
      if (it.kind === "image") r.appendChild(AT.btn("Modifica", "ghost sm", function () { AT.openImage(it.blob, it.name); }));
      r.appendChild(AT.btn("Scarica", "ghost sm", function () { var ext = (it.blob.type.split("/")[1] || "bin").replace("jpeg", "jpg").replace("mpeg", "mp3").replace("x-wav", "wav"); AT.download(it.blob, AT.slug(it.name) + "." + ext); }));
      r.appendChild(AT.btn2("Elimina", "Conferma", function () { OVLib.del(it.id).then(refresh); })); c.appendChild(r); g.appendChild(c);
    });
  }
  function refresh() {
    return Promise.all([OVLib.list("draft"), OVLib.list("audio"), OVLib.list("image"), OVLib.usage()]).then(function (v) {
      drawDrafts(v[0]); cache = v[1].concat(v[2]).sort(function (x, y) { return y.at - x.at; }); drawLib(); $("#bzUse").textContent = (function (n) { return n + (n === 1 ? " elemento" : " elementi"); })(v[0].length + cache.length) + " · " + AT.fmtSize(v[3]) + " usati su questo dispositivo.";
    }).catch(function (e) { $("#bzList").textContent = ""; $("#bzList").appendChild(h("p", "muted sm", e.message || "Libreria non disponibile (navigazione privata?).")); });
  }
  AT.libRefresh = refresh; AT.tabs.bozze = refresh; build();
})(window);
