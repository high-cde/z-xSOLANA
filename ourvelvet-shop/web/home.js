/* Velvet Shop · vetrina · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var V = window.VS, tipo = "", q = "", timer;
  V.navOn("shop");
  V.api("/api/shop/config").then(function (c) {
    if (!c.ok) return;
    V.$("#stCard").textContent = c.stripe === "attivo" ? "ATTIVA (ZDOS1.3)" : "IN ARRIVO";
    V.$("#stSol").textContent = c.solana_pay === "attivo" ? "ATTIVO" : "IN ATTESA DI CONFERMA";
  });
  function load() {
    var qs = []; if (tipo) qs.push("tipo=" + tipo); if (q) qs.push("q=" + encodeURIComponent(q));
    V.api("/api/shop/products" + (qs.length ? "?" + qs.join("&") : "")).then(function (j) {
      var g = V.$("#grid"); g.textContent = "";
      var list = (j && j.prodotti) || [];
      list.forEach(function (p, i) { var c = V.card(p); c.style.animationDelay = Math.min(i, 12) * 40 + "ms"; g.appendChild(c); });
      V.$("#empty").hidden = list.length > 0;
      if (!j.ok) { V.$("#empty").hidden = false; V.$("#empty").textContent = j.errore || "Shop non raggiungibile ora."; }
    });
  }
  V.$$(".vs-chip").forEach(function (b) {
    b.addEventListener("click", function () { V.$$(".vs-chip").forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", "true"); tipo = b.getAttribute("data-t"); load(); });
  });
  V.$("#q").addEventListener("input", function (e) { clearTimeout(timer); timer = setTimeout(function () { q = e.target.value.trim(); load(); }, 250); });
  load();
})();
