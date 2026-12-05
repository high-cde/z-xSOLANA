/* Velvet Shop · libreria acquisti (accesso con wallet) · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var V = window.VS, el = V.el;
  V.navOn("libreria");
  function start() {
    V.me().then(function (m) {
      if (!m.autenticato) { V.$("#login").hidden = false; V.$("#lib").hidden = true; V.mountFirma(V.$("#firmaBox"), start); return; }
      V.$("#login").hidden = true; V.$("#lib").hidden = false;
      V.$("#who").textContent = m.wallet.slice(0, 4) + "…" + m.wallet.slice(-4);
      V.api("/api/shop/library").then(function (j) {
        var l = V.$("#list"); l.textContent = "";
        (j.acquisti || []).forEach(function (a) {
          var btn = el("button", { type: "button", class: "vs-mini", text: "Scarica" });
          btn.addEventListener("click", function () {
            btn.disabled = true; btn.textContent = "…";
            V.api("/api/shop/download/" + a.ordine, { method: "POST", body: {} }).then(function (d) {
              btn.disabled = false; btn.textContent = "Scarica";
              if (d.ok) location.href = d.url; else V.toast(d.errore || "Download non disponibile");
            });
          });
          l.appendChild(el("div", { class: "vs-item" }, [V.cover({ cover: a.cover, tipo: a.tipo }), el("div", null, [
            el("b", { text: a.titolo }),
            el("small", { text: "@" + a.creator.handle + " · " + (a.importo_cent ? V.eur(a.importo_cent) : "gratis") + " · " + new Date(a.pagato_il).toLocaleDateString("it-IT") }),
            el("small", { text: (a.file || "") + (a.size ? " · " + V.size(a.size) : "") + " · ordine " + a.ordine })]), el("div", { class: "vs-acts" }, [btn])]));
        });
        V.$("#empty").hidden = (j.acquisti || []).length > 0;
      });
    });
  }
  document.addEventListener("zdos-firma-login", start);
  start();
})();
