(function () {
  "use strict";
  var q = new URLSearchParams(location.search), msg = document.getElementById("msg");
  document.getElementById("back").addEventListener("click", function () { if (history.length > 2) history.go(-2); else if (history.length > 1) history.back(); else window.close(); });
  function set(t, ok) { msg.textContent = t; msg.className = "notice" + (ok ? " ok" : ""); }
  if (q.get("esito") === "annullato") return set("Verifica annullata. Non è stato addebitato nulla e non è cambiato niente.", false);
  var s = q.get("s"); if (!s) return set("Nessuna verifica in corso.", false);
  var n = 0;
  (function poll() {
    fetch("/api/pay/verify/status?s=" + encodeURIComponent(s), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      if (d && d.stato === "verificato") return set("Fatto: metodo di pagamento verificato. Nessun addebito.", true);
      if (++n < 12) setTimeout(poll, 2500); else set("Stripe sta ancora confermando. Ricarica questa pagina tra un minuto: lo stato si aggiorna da solo.", false);
    }).catch(function () { if (++n < 12) setTimeout(poll, 2500); else set("Non riesco a leggere l’esito adesso. Riprova più tardi.", false); });
  })();
})();
