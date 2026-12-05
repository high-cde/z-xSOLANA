/* Velvet Shop · termini: commissione letta dalla configurazione · © 2026 ZDOS1.3 */
(function () { fetch("/api/shop/config", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (c) { if (c && c.ok) document.getElementById("feePct").textContent = String(c.fee_percento).replace(".", ",") + "%"; }).catch(function () {}); })();
