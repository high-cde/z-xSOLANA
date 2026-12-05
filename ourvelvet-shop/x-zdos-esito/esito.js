/* Pagina neutra di ritorno da Stripe Checkout (Velvet Shop). © 2026 ZDOS1.3 */
(function () {
  var q = new URLSearchParams(location.search), o = q.get("o") || "", e = q.get("esito");
  var m = document.getElementById("msg");
  if (e === "annullato") m.textContent = "Pagamento annullato: nessun addebito.";
  else if (e === "ok") m.textContent = "Pagamento completato. Grazie!";
  if (/^[a-z0-9]{10}$/.test(o)) document.getElementById("ord").textContent = "Numero d'ordine: " + o;
})();
