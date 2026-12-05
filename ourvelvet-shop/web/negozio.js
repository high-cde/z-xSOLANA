/* Velvet Shop · vetrina del creator (/shop/@handle) · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var V = window.VS, el = V.el, box = V.$("#st");
  var m = /^\/shop\/@([A-Za-z0-9_]{3,24})\/?$/.exec(location.pathname);
  if (!m) { box.innerHTML = ""; box.appendChild(el("p", { class: "vs-empty", text: "Negozio non trovato." })); return; }
  V.api("/api/shop/c/" + m[1].toLowerCase()).then(function (j) {
    box.textContent = "";
    if (!j.ok) { box.appendChild(el("p", { class: "vs-empty" }, [j.errore || "Negozio non trovato.", " ", el("a", { href: "/shop/", text: "Torna allo Shop" })])); return; }
    var c = j.creator;
    document.title = c.nome + " (@" + c.handle + ") · Velvet Shop";
    box.appendChild(el("section", { class: "g-card vs-store" }, [
      el("div", { class: "vs-av", text: (c.nome || c.handle).charAt(0).toUpperCase(), "aria-hidden": "true" }),
      el("div", null, [el("p", { class: "g-eye", text: c.ufficiale ? "Negozio ufficiale ZDOS1.3" : "Creator" }), el("h1", { class: "vs-h", text: c.nome }), el("small", { class: "ova-note", text: "@" + c.handle + " · su Velvet Shop dal " + c.dal.split("-").reverse().join("/") })])]));
    if (c.bio) box.appendChild(el("p", { class: "vs-desc", text: c.bio }));
    var g = el("div", { class: "vs-grid" }); j.prodotti.forEach(function (p) { g.appendChild(V.card(p)); });
    box.appendChild(g);
    if (!j.prodotti.length) box.appendChild(el("p", { class: "vs-empty", text: "Nessun prodotto pubblicato per ora." }));
  });
})();
