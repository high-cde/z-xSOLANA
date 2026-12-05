// Testi della pagina in inglese se il browser non è in italiano (chiavi data-i18n). Nessun tracciamento.
(function () {
  var saved = null; try { saved = localStorage.getItem("xc.lang"); } catch (e) {}
  var l = saved || ((navigator.language || "it").slice(0, 2).toLowerCase() === "it" ? "it" : "en");
  if (l === "it") return;
  fetch("/xcloud/landing-en.json?v=1").then(function (r) { return r.json(); }).then(function (d) {
    document.documentElement.lang = "en";
    document.querySelectorAll("[data-i18n]").forEach(function (el) { var v = d[el.getAttribute("data-i18n")]; if (v) el.textContent = v; });
    if (d["l.title"]) document.title = d["l.title"];
  }).catch(function () {});
})();
