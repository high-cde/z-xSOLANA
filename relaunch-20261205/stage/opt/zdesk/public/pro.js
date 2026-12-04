/* ZDESK · scheda Pro (overlay). Pulsanti di pagamento da https://x-zdos.it/api/pay/links (interruttore unico "active").
   Il piano gratuito e la sola lettura non cambiano. © 2026 ZDOS1.3 · P.IVA 11040550961 */
(function () {
  "use strict";
  var board = document.getElementById("pro-board");
  if (!board) return;
  var API = "/api/pay/links"; // ZDESK v2: stesso dominio (proxy nginx verso zdos-pay)
  var PLANS = [
    { id: "zdesk_pass7", name: "Pass 7 giorni", price: "4 €", per: "una tantum", note: "Prova il Pro per una settimana. Non si rinnova da solo.", label: "Acquista il pass" },
    { id: "zdesk_mensile", name: "Pro mensile", price: "9 €", per: "al mese", note: "Si rinnova ogni mese, disdici quando vuoi.", label: "Scegli il mensile", hl: true },
    { id: "zdesk_annuale", name: "Pro annuale", price: "79 €", per: "all’anno", note: "Circa il 27% in meno del mensile.", label: "Scegli l’annuale" }
  ];
  var FEATS = [ // [nome, dettaglio, attivo?]
    ["K.I.R.A. senza limite orario", "il piano gratuito ha 10 controlli all’ora", true],
    ["Brief IA su richiesta", "aggiornamento a richiesta, con limite giornaliero", false],
    ["Radar completo", "news e X Trust oltre ai token seguiti", false],
    ["Export CSV di watchlist e K.I.R.A.", "", false]
  ];
  var SALES = [
    ["https://x-zdos.it/servizi/", "Servizi social"],
    ["https://x-zdos.it/xcloud/prezzi/", "xCLOUD"],
    ["https://x-zdos.it/merito/verifica/", "Verifica metodo"],
    ["https://x-zdos.it/legale/termini/", "Termini"],
    ["https://x-zdos.it/legale/privacy/", "Privacy"],
    ["https://x-zdos.it/legale/rimborsi/", "Rimborsi"]
  ];
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var btns = {};
  function isHomeOrAdult(href) {
    var h = (href || "").trim();
    if (/^https?:\/\/(www\.)?x-zdos\.it\/?$/i.test(h)) return true;
    if (/ourvelvet\.online|velvethub|velvet\.x-zdos\.it/i.test(h)) return true;
    return false;
  }
  var mo = null;
  function hideForeign(on) {
    document.querySelectorAll("a[href]").forEach(function (a) {
      if (board.contains(a)) return;
      if (on && isHomeOrAdult(a.getAttribute("href") || a.href || "")) {
        if (!a.getAttribute("data-zpro-hide")) {
          a.setAttribute("data-zpro-hide", "1");
          a.setAttribute("hidden", "hidden");
        }
      } else if (a.getAttribute("data-zpro-hide")) {
        a.removeAttribute("data-zpro-hide");
        a.removeAttribute("hidden");
      }
    });
  }
  function setSalesMode(on) {
    document.documentElement.classList.toggle("zpro-sales", !!on);
    hideForeign(on);
    if (on && !mo) {
      mo = new MutationObserver(function () { hideForeign(true); });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
    } else if (!on && mo) { mo.disconnect(); mo = null; }
  }
  function build() {
    board.textContent = "";
    var bar = el("div", "pro-salesbar");
    var brand = el("a", "pro-salesbrand", "ZDOS1.3 Servizi");
    brand.href = "https://x-zdos.it/servizi/";
    brand.setAttribute("rel", "noopener noreferrer");
    bar.appendChild(brand);
    var nav = el("nav", "pro-salesnav");
    nav.setAttribute("aria-label", "Pagine di vendita");
    SALES.forEach(function (x) { var a = el("a", null, x[1]); a.href = x[0]; a.setAttribute("rel", "noopener noreferrer"); nav.appendChild(a); });
    bar.appendChild(nav);
    board.appendChild(bar);
    var ban = el("div", "banner info"); var s = el("strong", null, "Il piano gratuito resta com’è. "); ban.appendChild(s);
    ban.appendChild(document.createTextNode("Brief IA in sola lettura, pannello pubblico e questa dashboard continuano a funzionare senza pagare. Il Pro è un’aggiunta facoltativa."));
    board.appendChild(ban);
    var grid = el("div", "pro-grid");
    PLANS.forEach(function (p) {
      var c = el("article", "card pro-card" + (p.hl ? " hl" : ""));
      c.appendChild(el("h3", null, p.name));
      var pr = el("div", "pro-price", p.price); pr.appendChild(el("small", null, " " + p.per)); c.appendChild(pr);
      c.appendChild(el("p", "hint", p.note));
      var a = el("a", "button pro-btn", "In arrivo"); a.setAttribute("aria-disabled", "true"); a.setAttribute("role", "button"); a.setAttribute("data-label", p.label);
      btns[p.id] = a; c.appendChild(a); grid.appendChild(c);
    });
    board.appendChild(grid);
    var f = el("div", "card pro-feats"); f.appendChild(el("h3", null, "Cosa include il Pro (accesso anticipato)"));
    var ul = el("ul"); FEATS.forEach(function (x) { var li = el("li"); li.appendChild(el("b", null, x[0])); if (x[1]) li.appendChild(document.createTextNode(" · " + x[1])); li.appendChild(el("span", "pro-soon", x[2] ? " attivo" : " in preparazione")); ul.appendChild(li); });
    f.appendChild(ul);
    f.appendChild(el("p", "hint", "Stato onesto: queste funzioni sono in preparazione e vengono abilitate man mano; il tuo accesso Pro le include tutte quando escono. Il Pro si attiva da solo sul wallet con cui hai fatto l’accesso, appena Stripe conferma il pagamento (di solito pochi secondi)."));
    board.appendChild(f);
    var legal = el("p", "hint pro-legal", "Solo informativo: non è consulenza finanziaria né una promessa di rendimento. Nessun segnale di acquisto o vendita, nessun copy trading. Prezzi IVA inclusa. Pagamento con carta su pagina sicura Stripe; fattura intestata a ZDOS1.3, P.IVA 11040550961. ");
    [["https://x-zdos.it/legale/termini/", "Termini"], ["https://x-zdos.it/legale/privacy/", "Privacy"], ["https://x-zdos.it/legale/rimborsi/", "Rimborsi"]].forEach(function (x, i) {
      if (i) legal.appendChild(document.createTextNode(" · "));
      var a = el("a", null, x[1]); a.href = x[0]; a.setAttribute("rel", "noopener noreferrer"); legal.appendChild(a);
    });
    board.appendChild(legal);
  }
  function setBtn(b, text, href) {
    b.textContent = text;
    if (href) { b.setAttribute("href", href); b.removeAttribute("aria-disabled"); b.setAttribute("rel", "noopener noreferrer"); b.setAttribute("target", "_blank"); }
    else { b.removeAttribute("href"); b.removeAttribute("target"); b.setAttribute("aria-disabled", "true"); }
  }
  function apply(d) {
    PLANS.forEach(function (p) {
      var b = btns[p.id]; if (!b) return;
      if (!d) return setBtn(b, "In arrivo");
      if (!d.active) return setBtn(b, "Pagamenti in attivazione");
      var u = d.links && d.links[p.id];
      if (u && /^https:\/\/buy\.stripe\.com\//.test(u)) { setBtn(b, p.label, u); b.setAttribute("data-plan", p.id); } else setBtn(b, "In arrivo");
    });
  }
  function addFreeLinks() {
    var foot = document.querySelector("footer.foot p");
    if (!foot || foot.getAttribute("data-zpay-links")) return;
    foot.setAttribute("data-zpay-links", "1");
    [["https://x-zdos.it/servizi/", "Servizi"], ["https://x-zdos.it/merito/verifica/", "Verifica metodo"], ["https://x-zdos.it/legale/termini/", "Termini"], ["https://x-zdos.it/legale/privacy/", "Privacy"], ["https://x-zdos.it/legale/rimborsi/", "Rimborsi"]].forEach(function (x) {
      foot.appendChild(document.createTextNode(" · "));
      var a = el("a", null, x[1]); a.href = x[0]; a.target = "_blank"; a.setAttribute("rel", "noopener noreferrer"); foot.appendChild(a);
    });
  }
  addFreeLinks();
  build();
  fetch(API, { cache: "no-store", credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(apply).catch(function () { apply(null); });
  var btn = document.querySelector('#tabs button[data-tab="pro"]');
  function title() { setTimeout(function () { var t = document.getElementById("page-title"); if (t) t.textContent = "Pro"; document.title = "Pro · ZDESK · ZDOS"; }, 0); }
  document.querySelectorAll('#tabs button[data-tab]').forEach(function (b) {
    b.addEventListener("click", function () {
      var on = b.getAttribute("data-tab") === "pro";
      setSalesMode(on);
      if (on) title();
    });
  });
  if (btn) btn.addEventListener("click", title);
  if (window.ZPRO_START === "pro" && btn) { btn.click(); setSalesMode(true); title(); }
})();
