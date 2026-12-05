/* Velvet Shop · scheda prodotto e acquisto · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var V = window.VS, el = V.el, box = V.$("#pd");
  var m = /^\/shop\/p\/([a-z0-9]{10})\/?$/.exec(location.pathname);
  var P = null, ME = null, poll = null;
  if (!m) { box.textContent = ""; box.appendChild(el("p", { class: "vs-empty", text: "Prodotto non trovato." })); return; }
  var id = m[1];

  function status(msg, kind) { var s = V.$("#buyStatus"); s.hidden = !msg; s.className = "vs-status" + (kind ? " " + kind : ""); s.textContent = ""; if (typeof msg === "string") s.textContent = msg; else if (msg) s.appendChild(msg); }
  function opt(value, title, sub, enabled, checked) {
    var i = el("input", { type: "radio", name: "met", value: value, disabled: !enabled, checked: enabled && checked });
    return el("label", { class: "vs-opt" + (enabled ? "" : " off") }, [i, el("span", null, [title, el("small", { text: sub })])]);
  }
  function amount() {
    if (!P.pwyw) return P.prezzo_cent;
    var v = String(V.$("#amt").value || "").replace(",", ".");
    var n = Math.round(parseFloat(v) * 100);
    return isFinite(n) ? n : NaN;
  }
  function refreshForm() {
    var a = amount(), paid = a > 0;
    V.$("#metBox").hidden = !paid; V.$("#recBox").hidden = !paid;
    V.$("#buy").textContent = paid ? "Acquista" + (isFinite(a) ? " · " + V.eur(a) : "") : "Aggiungi alla libreria · gratis";
  }

  function render(j) {
    P = j.prodotto; var c = j.creator;
    document.title = P.titolo + " · Velvet Shop";
    box.textContent = "";
    var cv = V.cover(P);
    if (P.demo) cv.appendChild(el("span", { class: "vs-badge", text: "Demo ZDOS1.3" }));
    var tags = el("div", { class: "vs-tags" }, P.tags.map(function (t) { return el("span", { class: "vs-tag", text: "#" + t }); }));
    var info = el("div", null, [
      el("p", { class: "g-eye", text: (V.TIPO[P.tipo] || "File") + (P.file && P.file.ext.toUpperCase() !== (V.TIPO[P.tipo] || "").toUpperCase() ? " · " + P.file.ext.toUpperCase() : "") + (P.file && P.file.size ? " · " + V.size(P.file.size) : "") }),
      el("h1", { text: P.titolo }),
      el("p", null, ["di ", el("a", { href: "/shop/@" + c.handle, text: c.nome + " (@" + c.handle + ")" }), c.ufficiale ? " · negozio ufficiale" : ""]),
      el("p", { class: "vs-price", text: V.priceLabel(P) + (P.rimasti != null ? " · ne restano " + P.rimasti : "") }),
      tags,
      P.descrizione ? el("p", { class: "vs-desc", text: P.descrizione }) : null,
    ]);
    box.appendChild(el("div", { class: "vs-pd" }, [cv, info]));
    if (j.anteprima) box.appendChild(el("p", { class: "vs-status", text: "Anteprima: il prodotto non è ancora pubblico (stato: " + P.stato.replace("_", " ") + ")." }));

    var buy = el("section", { class: "g-card", id: "buyCard" });
    buy.appendChild(el("h2", { text: P.vendibile ? "Acquista" : "Presto in vendita" }));
    if (!P.vendibile) {
      buy.appendChild(el("p", { class: "ova-note", text: P.metodi.solana_in_attesa ? "I pagamenti per questo creator si attivano con Solana Pay (in attesa di conferma) o con la carta tramite Stripe Connect (in preparazione). Torna presto." : "Non ancora acquistabile." }));
      box.appendChild(buy); return;
    }
    if (P.esaurito) { buy.appendChild(el("p", { class: "ova-note", text: "Esaurito." })); box.appendChild(buy); return; }
    if (P.pwyw) {
      buy.appendChild(el("label", { class: "vs-lab", for: "amt", text: "Quanto vuoi pagare (€, minimo " + V.eur(P.prezzo_cent) + ")" }));
      var amt = el("input", { class: "vs-in", id: "amt", inputmode: "decimal", value: (P.prezzo_cent / 100).toFixed(2).replace(".", ",") });
      amt.addEventListener("input", refreshForm); buy.appendChild(amt);
    }
    if (P.prezzo_cent > 0 && !P.pwyw) {
      buy.appendChild(el("label", { class: "vs-lab", for: "code", text: "Codice sconto (facoltativo)" }));
      buy.appendChild(el("input", { class: "vs-in", id: "code", maxlength: "20", autocomplete: "off" }));
    }
    var mb = el("div", { class: "vs-pay", id: "metBox" }, [
      opt("stripe", "💳 Carta (Stripe)", P.metodi.stripe ? "Pagamento sicuro su Stripe, si apre in una nuova scheda" : "Non disponibile per questo creator (Stripe Connect in preparazione)", P.metodi.stripe, true),
      opt("solana-USDC", "◎ Solana Pay · USDC", P.metodi.solana ? "Paghi direttamente il wallet del creator" : "In attesa di conferma", P.metodi.solana, !P.metodi.stripe),
      opt("solana-SOL", "◎ Solana Pay · SOL", P.metodi.solana ? "Paghi direttamente il wallet del creator" : "In attesa di conferma", P.metodi.solana, false),
    ]);
    buy.appendChild(mb);
    buy.appendChild(el("label", { class: "vs-check" }, [el("input", { type: "checkbox", id: "c18" }), el("span", { text: "Ho 18 anni o più." })]));
    buy.appendChild(el("label", { class: "vs-check", id: "recBox" }, [el("input", { type: "checkbox", id: "cRec" }), el("span", null, ["Chiedo la consegna immediata del contenuto digitale e prendo atto che, con l'inizio del download, perdo il diritto di recesso. ", el("a", { href: "/shop/termini/#rimborsi", text: "Garanzie e rimborsi" })])]));
    buy.appendChild(el("div", { id: "loginBox", hidden: true }, [el("p", { class: "ova-note", text: "Per comprare accedi con il wallet: firma, non transazione. I file finiscono nella tua libreria." }), el("div", { id: "firmaBox" })]));
    var b = el("button", { class: "vs-btn vs-wide", id: "buy", type: "button", text: "Acquista" });
    b.addEventListener("click", go); buy.appendChild(b);
    buy.appendChild(el("div", { class: "vs-status", id: "buyStatus", role: "status", "aria-live": "polite", hidden: true }));
    box.appendChild(buy);
    refreshForm();
  }

  function go() {
    if (!ME || !ME.autenticato) { V.$("#loginBox").hidden = false; V.mountFirma(V.$("#firmaBox"), function () { V.me().then(function (m) { ME = m; V.$("#loginBox").hidden = true; V.toast("Accesso fatto: ora puoi acquistare"); }); }); return; }
    if (!V.$("#c18").checked) return status("Conferma di avere 18 anni o più.", "err");
    var a = amount();
    if (P.pwyw && (!isFinite(a) || a < P.prezzo_cent)) return status("Importo non valido: il minimo è " + V.eur(P.prezzo_cent) + ".", "err");
    var paid = a > 0, met = "gratis", token;
    if (paid) {
      var r = document.querySelector("input[name=met]:checked");
      if (!r) return status("Scegli come pagare.", "err");
      if (!V.$("#cRec").checked) return status("Per i contenuti digitali serve il consenso alla consegna immediata.", "err");
      met = r.value.indexOf("solana") === 0 ? "solana" : "stripe"; token = r.value.split("-")[1];
    }
    var win = null;
    if (met === "stripe") { try { win = window.open("", "_blank"); } catch (e) { win = null; } }
    var b = V.$("#buy"); b.disabled = true;
    status("Preparo l'ordine…");
    var code = V.$("#code") ? V.$("#code").value.trim() : "";
    V.api("/api/shop/checkout", { method: "POST", body: { product_id: P.id, importo_cent: P.pwyw ? a : undefined, codice: code || undefined, metodo: met, token: token, maggiorenne: true, rinuncia_recesso: paid ? true : undefined } }).then(function (j) {
      b.disabled = false;
      if (!j.ok) { if (win) win.close(); return status(j.errore || "Ordine non riuscito.", "err"); }
      if (j.gia_acquistato || j.stato === "pagato") { if (win) win.close(); return done(); }
      if (j.url) {
        if (win) { win.location.href = j.url; status("Pagamento aperto in una nuova scheda. Quando hai finito torna qui: il file si sblocca da solo."); }
        else { var a2 = el("a", { class: "vs-btn", href: j.url, target: "_blank", rel: "noopener", text: "Apri il pagamento con carta" }); status(el("div", null, [el("p", { text: "Tocca per aprire il pagamento in una nuova scheda, poi torna qui." }), a2])); }
        watch(j.ordine);
      } else if (j.solana) {
        var s = j.solana, amtTxt = (Number(s.totale) / Math.pow(10, s.decimali)).toLocaleString("it-IT", { maximumFractionDigits: s.decimali }) + " " + s.token;
        status(el("div", null, [el("p", null, ["Totale: ", el("b", { text: amtTxt }), " (valido 30 minuti). Una sola transazione paga il creator e la commissione ZDOS1.3."]),
          el("img", { class: "vs-qr", src: s.qr, alt: "QR Solana Pay", width: "240", height: "240" }),
          el("a", { class: "vs-btn vs-wide", href: s.link, text: "Apri nel wallet (Phantom, Solflare…)" }),
          el("p", { class: "ova-note", text: "Il file si sblocca appena la transazione è confermata sulla blockchain." })]));
        watch(j.ordine);
      }
    });
  }
  function done() {
    clearInterval(poll);
    status(el("div", null, [el("p", null, [el("b", { text: "Fatto: il file è nella tua libreria." })]), el("a", { class: "vs-btn", href: "/shop/libreria/", text: "Apri la libreria" })]), "ok");
  }
  function watch(oid) {
    clearInterval(poll); var t0 = Date.now();
    poll = setInterval(function () {
      if (document.hidden) return;
      if (Date.now() - t0 > 40 * 60000) { clearInterval(poll); return status("Ordine scaduto senza pagamento. Puoi riprovare.", "err"); }
      V.api("/api/shop/order/" + oid).then(function (j) { if (j.ok && j.ordine.stato === "pagato") done(); else if (j.ok && (j.ordine.stato === "scaduto" || j.ordine.stato === "annullato")) { clearInterval(poll); status("Ordine " + j.ordine.stato + ". Puoi riprovare.", "err"); } });
    }, 4000);
  }

  Promise.all([V.api("/api/shop/p/" + id), V.me()]).then(function (r) {
    ME = r[1];
    if (!r[0].ok) { box.textContent = ""; box.appendChild(el("p", { class: "vs-empty" }, [r[0].errore || "Prodotto non trovato.", " ", el("a", { href: "/shop/", text: "Torna allo Shop" })])); return; }
    render(r[0]);
  });
  document.addEventListener("zdos-firma-login", function () { V.me().then(function (m) { ME = m; }); });
})();
