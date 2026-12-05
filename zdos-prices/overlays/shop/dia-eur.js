/* Velvet Shop · «≈ € indicativo» per gli importi in SOL/USDC al checkout.
   SOLO VISUALIZZAZIONE: l'importo addebitato resta quello calcolato dal negozio per il prezzo fissato dal creator.
   Il browser chiama solo il nostro server (/api/prices/eur, cache ~90 s), mai DIA direttamente. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  if (!window.fetch || !window.MutationObserver) return;
  /* Chiavi i18n (italiano predefinito) */
  var S = {
    "shop.eurIndicativo": "indicativo",
    "shop.eurCambio": "Cambio indicativo",
    "shop.eurFonte": "prezzi DIA, cambio BCE",
    "shop.eurAggiornato": "aggiornato alle",
    "shop.eurNd": "cambio non disponibile ora"
  };
  function tr(k) { try { if (window.ZI18N && typeof window.ZI18N.t === "function") { var v = window.ZI18N.t(k); if (v && v !== k) return v; } } catch (e) { /* */ } return S[k]; }
  function sp(cls, key, txt) { var e = document.createElement("span"); if (cls) e.className = cls; if (key) { e.setAttribute("data-i18n", key); e.textContent = tr(key); } else e.textContent = txt; return e; }
  var lang = document.documentElement.lang || "it-IT";
  function eur(n) { return n.toLocaleString(lang, { style: "currency", currency: "EUR", maximumFractionDigits: n < 1 ? 4 : 2 }); }
  var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/shop/dia-eur.css?v=1"; document.head.appendChild(l);

  var data = null, last = null;
  function get() {
    return fetch("/api/prices/eur", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (j) { data = j && j.ok ? j : null; return data; });
  }
  function hhmm(iso) { try { return new Date(iso).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }); } catch (e) { return ""; } }

  /* 1) Cambio indicativo sotto la scelta del metodo di pagamento */
  function rate() {
    var mb = document.getElementById("metBox");
    if (!mb || document.getElementById("vsDiaRate")) return;
    var box = document.createElement("p"); box.className = "vs-dia"; box.id = "vsDiaRate"; box.setAttribute("role", "note");
    mb.appendChild(box);
    get().then(function (d) {
      box.textContent = "";
      if (!d || !d.cambio || d.SOL.eur == null) { box.appendChild(sp("", "shop.eurNd")); return; }
      box.appendChild(sp("", "shop.eurCambio")); box.appendChild(document.createTextNode(": 1 SOL ≈ " + eur(d.SOL.eur) + (d.USDC.eur != null ? " · 1 USDC ≈ " + eur(d.USDC.eur) : "") + " · "));
      box.appendChild(sp("", "shop.eurFonte")); box.appendChild(document.createTextNode(" · ")); box.appendChild(sp("", "shop.eurAggiornato")); box.appendChild(document.createTextNode(" " + hhmm(d.aggiornato)));
    });
  }

  /* 2) Equivalente in euro del totale mostrato dopo la creazione dell'ordine (legge la risposta di checkout, non la modifica) */
  var of = window.fetch;
  window.fetch = function (input) {
    var p = of.apply(this, arguments);
    try {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (url.indexOf("/api/shop/checkout") !== -1) p.then(function (r) { return r.clone().json(); }).then(function (j) { if (j && j.solana) { last = j.solana; setTimeout(amount, 0); } }).catch(function () { /* */ });
    } catch (e) { /* */ }
    return p;
  };
  function amount() {
    var st = document.getElementById("buyStatus"); if (!st || !last) return;
    var b = st.querySelector("p b"); if (!b || st.querySelector(".vs-dia-amt")) return;
    var sol = last; var tok = sol.token; var n = Number(sol.totale) / Math.pow(10, sol.decimali);
    var line = document.createElement("span"); line.className = "vs-dia-amt";
    b.parentNode.appendChild(line);
    (data ? Promise.resolve(data) : get()).then(function (d) {
      var q = d && d[tok]; line.textContent = "";
      if (!q || q.eur == null) { line.appendChild(sp("", "shop.eurNd")); return; }
      line.appendChild(document.createTextNode("≈ " + eur(n * q.eur) + " ")); var em = document.createElement("em"); em.appendChild(document.createTextNode("(")); em.appendChild(sp("", "shop.eurIndicativo")); em.appendChild(document.createTextNode(")")); line.appendChild(em);
    });
  }
  new MutationObserver(function () { rate(); amount(); }).observe(document.getElementById("pd") || document.body, { childList: true, subtree: true });
  rate();
})();
