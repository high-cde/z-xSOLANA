/* ZDESK · Brief IA (sola lettura). © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var BASE = (typeof window.ZDESK_BASE === "string" && window.ZDESK_BASE)
    ? window.ZDESK_BASE
    : (location.pathname.indexOf("/zdesk") === 0 ? "/zdesk" : "");

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c];
    });
  }
  function rome(iso) {
    if (!iso) return "n/d";
    try {
      return new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome" }) + " Europe/Rome";
    } catch (e) {
      return esc(iso);
    }
  }
  function pill(model, backend, degraded) {
    var isT = !model || model === "template" || backend === "template";
    var label = isT ? "template" : String(model);
    var cls = isT ? "tmpl" : "llm";
    if (degraded) cls += " degraded";
    return '<span class="aibrief-pill ' + cls + '">modello: ' + esc(label) + "</span>";
  }
  function paras(text) {
    return String(text || "")
      .split(/\n{2,}/)
      .map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br/>") + "</p>"; })
      .join("");
  }

  function render(el, data, compact) {
    if (!el) return;
    if (!data || !data.text) {
      el.innerHTML = '<p class="hint">Nessun brief disponibile.</p>';
      el.dataset.ready = "1";
      return;
    }
    var model = data.model || "template";
    var backend = data.backend || "template";
    var isT = model === "template" || backend === "template";
    var head = compact
      ? "BRIEF IA // ZDESK"
      : "BRIEF IA // ZDESK · SOLA LETTURA";
    var extra = "";
    if (data.cached) extra += '<span class="aibrief-pill muted">cache</span>';
    if (data.degraded) extra += '<span class="aibrief-pill degraded">degradato</span>';
    if (!data.hasProviderKey) extra += '<span class="aibrief-pill muted">chiave provider assente</span>';
    var sub = compact
      ? '<p class="aibrief-lead">Riepilogo informativo dai dati già in questo pannello. <a href="?tab=aibrief">Apri il brief completo</a>.</p>'
      : "";
    var factsNote = compact ? "" : '<p class="hint">Fonti: /api/domcoin, /api/copy-board, /api/derivati, /api/ecosystem-health. Nessun trade e nessuna chiave da questa pagina.</p>';
    el.innerHTML =
      '<div class="aibrief-band">' +
        '<div class="aibrief-band-row">' +
          "<strong>" + head + "</strong>" +
          '<span class="aibrief-pills">' + pill(model, backend, data.degraded) + extra + "</span>" +
        "</div>" +
        '<div class="aibrief-meta">Aggiornato ' + esc(rome(data.generatedAt)) + (isT ? " · testo determinato, senza modello linguistico" : " · testo generato con IA") + "</div>" +
      "</div>" +
      sub +
      '<div class="aibrief-body glass">' + paras(data.text) + "</div>" +
      '<p class="aibrief-disc">' + esc(data.disclaimer || "Solo informativo. Non è consulenza finanziaria e non è una promessa di rendimento.") + "</p>" +
      factsNote;
    el.dataset.ready = "1";
  }

  function showErr(el, msg) {
    if (!el) return;
    el.innerHTML = '<p class="banner warn">Brief non disponibile: ' + esc(msg) + "</p>";
    el.dataset.ready = "1";
  }

  var inflight = null;
  function load() {
    var full = document.getElementById("aibrief-board");
    var mini = document.getElementById("admin-aibrief");
    if (!full && !mini) return Promise.resolve();
    if (inflight) return inflight;
    if (full && full.dataset.ready !== "1") full.innerHTML = '<p class="hint">caricamento brief…</p>';
    if (mini && mini.dataset.ready !== "1") mini.innerHTML = '<p class="hint">caricamento brief…</p>';
    inflight = fetch(BASE + "/api/ai-brief", { cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (data) {
        if (full) render(full, data, false);
        if (mini) render(mini, data, true);
      })
      .catch(function (e) {
        if (full) showErr(full, e.message || String(e));
        if (mini) showErr(mini, e.message || String(e));
      })
      .then(function () { inflight = null; }, function () { inflight = null; });
    return inflight;
  }

  window.ZAIBRIEF = { load: load };
  if (document.querySelector('.view[data-view="aibrief"].on') || document.querySelector('.view[data-view="admin"].on')) {
    load();
  }
})();
