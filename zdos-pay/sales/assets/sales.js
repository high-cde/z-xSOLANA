/* ZDOS1.3 - pulsanti di pagamento. Un solo interruttore: "active" in /etc/zdos-pay/links.json (via /api/pay/links).
   Senza risposta, o con active=false, nessun pulsante porta a un link. */
(function () {
  "use strict";
  var btns = [].slice.call(document.querySelectorAll("[data-pay]"));
  var contact = [].slice.call(document.querySelectorAll("[data-contact]"));
  function setBtn(b, text, href) {
    b.textContent = text;
    if (href) { b.setAttribute("href", href); b.removeAttribute("aria-disabled"); b.setAttribute("rel", "noopener noreferrer"); b.removeAttribute("tabindex"); }
    else { b.removeAttribute("href"); b.setAttribute("aria-disabled", "true"); b.setAttribute("tabindex", "-1"); }
  }
  function apply(d) {
    btns.forEach(function (b) {
      var id = b.getAttribute("data-pay"), label = b.getAttribute("data-label") || "Scegli";
      if (!d) return setBtn(b, "In arrivo");
      if (!d.active) return setBtn(b, "Pagamenti in attivazione");
      var u = d.links && d.links[id];
      if (u && /^https:\/\/buy\.stripe\.com\//.test(u)) setBtn(b, label, u); else setBtn(b, "In arrivo");
    });
    contact.forEach(function (el) {
      if (d && d.contact_email) { var a = document.createElement("a"); a.href = "mailto:" + d.contact_email; a.textContent = d.contact_email; el.textContent = ""; el.appendChild(a); }
      else el.textContent = "contatto: indirizzo email in arrivo";
    });
  }
  btns.forEach(function (b) { setBtn(b, "In arrivo"); });
  fetch("/api/pay/links", { cache: "no-store", credentials: "omit" })
    .then(function (r) { return r.ok ? r.json() : null; }).then(apply).catch(function () { apply(null); });
})();
