/* ZDOS1.3 Viaggi · invio richieste a /api/viaggi/ (zdos-gateway). Nessun cookie, nessun tracciamento, nessun pagamento. */
(function () {
  "use strict";
  var PRIVACY_V = "2026-12-05";
  function $(s, r) { return (r || document).querySelector(s); }
  function post(path, body) {
    return fetch("/api/viaggi/" + path, { method: "POST", credentials: "omit", headers: { "content-type": "application/json", "x-ov-gateway": "1" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { j._s = r.status; return j; }); });
  }
  function collect(f, kind) {
    var d = { kind: kind, privacy: f.elements.privacy.checked ? PRIVACY_V : null, services: [] };
    [].slice.call(f.elements).forEach(function (e) {
      if (!e.name || e.name === "privacy" || e.type === "submit") return;
      if (e.name === "services") { if (e.checked) d.services.push(e.value); return; }
      if (e.type === "checkbox") { d[e.name] = e.checked; return; }
      d[e.name] = e.value;
    });
    return d;
  }
  function wire(formId, outId, kind) {
    var f = document.getElementById(formId); if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault(); var out = document.getElementById(outId), b = $("button[type=submit]", f); out.className = "out";
      if (!f.checkValidity()) { out.className = "out err"; out.textContent = "Controlla i campi evidenziati: mancano dati obbligatori."; f.reportValidity(); return; }
      b.disabled = true; out.textContent = "Invio…";
      post("richiesta", collect(f, kind)).then(function (j) {
        b.disabled = false;
        if (!j.ok) { out.className = "out err"; out.textContent = j.errore || "Errore, riprova tra poco."; return; }
        out.className = "out ok";
        out.textContent = "Richiesta registrata. Codice: " + j.id + ". Conservalo: serve per cancellare i dati. Non c'è alcun addebito. Un partner abilitato non è ancora convenzionato: ti scriveremo all'email indicata appena la richiesta può essere inoltrata.";
        f.reset();
      }).catch(function () { b.disabled = false; out.className = "out err"; out.textContent = "Rete non raggiungibile, riprova."; });
    });
  }
  wire("bizForm", "bizOut", "business"); wire("leiForm", "leiOut", "leisure");
  var del = document.getElementById("delForm"), link = document.getElementById("delLink");
  if (link) link.addEventListener("click", function (e) { e.preventDefault(); del.hidden = !del.hidden; });
  if (del) del.addEventListener("submit", function (e) {
    e.preventDefault(); var out = document.getElementById("delOut"); out.className = "out";
    post("cancella", { id: del.elements.id.value.trim().toUpperCase(), email: del.elements.email.value.trim() }).then(function (j) {
      out.className = "out " + (j.ok ? "ok" : "err"); out.textContent = j.ok ? "Richiesta cancellata." : (j.errore || "Errore.");
    }).catch(function () { out.className = "out err"; out.textContent = "Rete non raggiungibile."; });
  });
})();

  (function () {
    var a = ["Highkali", 13, "@", "proton", ".", "me"].join("");
    var el = document.getElementById("viaggiMail");
    if (!el) return;
    el.textContent = "";
    var x = document.createElement("a"); x.href = "mailto:" + a; x.textContent = a; el.appendChild(x);
  })();
