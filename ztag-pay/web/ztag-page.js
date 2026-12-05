/* ZTag Pay · pagine pubbliche: profilo /$tag, richiesta /pay/tag/r/<id>, divisione /pay/tag/s/<id>. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var Z = window.ZTag, T = Z.T, el = Z.el, $ = Z.$;
  var page = document.body.getAttribute("data-page");
  var box = $("#zt-page");
  function status(text, cls) { var s = $("#p-st"); if (s) { s.textContent = text || ""; s.className = "zt-status" + (cls ? " " + cls : ""); } }
  function errText(e) { return Z.isReject(e) ? T("ztag.err.rejected", "Operazione annullata nel wallet.") : (e && e.message) || String(e); }
  function notFound(msg) { box.textContent = ""; box.appendChild(el("p", { class: "notice", text: msg })); box.appendChild(el("p", null, [el("a", { href: "/pay/tag/", text: T("ztag.back", "Vai a ZTag Pay") })])); }
  function walletHints() {
    if (Z.wallets().length) return null;
    return el("p", { class: "small" }, [T("ztag.page.nowallet", "Nessun wallet in questo browser. "), Z.isMobile ? el("a", { href: Z.phantomBrowse(), text: T("ztag.login.openphantom", "Apri questa pagina in Phantom") }) : T("ztag.page.installwallet", "Installa un wallet Solana (Phantom, Solflare, Backpack) oppure inquadra il QR con il telefono e apri la pagina nel wallet.")]);
  }

  /* ---------- profilo ---------- */
  function profile() {
    var m = /^\/(?:\$|%24|pay\/tag\/u\/)([A-Za-z0-9_]{3,20})\/?$/.exec(location.pathname);
    if (!m) return notFound(T("ztag.page.notag", "Nessun $tag con questo nome."));
    Z.api("/api/tag/u/" + m[1].toLowerCase()).then(function (j) {
      if (!j.ok) return notFound(j.errore || T("ztag.page.notag", "Nessun $tag con questo nome."));
      var t = j.tag; box.textContent = "";
      if (t.stato === "sospeso") return notFound(T("ztag.page.suspended", "Questo $tag è sospeso."));
      document.title = "$" + t.tag + " · ZTag Pay";
      var amt = el("input", { id: "p-amt", inputmode: "decimal", placeholder: "0,00" });
      var tok = el("select", { id: "p-tok" }, [el("option", { value: "USDC", text: "USDC" }), el("option", { value: "SOL", text: "SOL" })]);
      var eur = el("p", { class: "small", id: "p-eur" });
      function up() { Z.eurText(tok.value, (amt.value || "").replace(",", ".")).then(function (s) { eur.textContent = s; }); }
      amt.addEventListener("input", up); tok.addEventListener("change", up);
      var pay = el("button", { class: "btn", type: "submit", text: T("ztag.page.pay", "Paga") });
      var form = el("form", { novalidate: true }, [
        el("div", { class: "zt-grid2" }, [el("div", null, [el("label", { for: "p-amt", text: T("ztag.field.amount", "Importo") }), amt]), el("div", null, [el("label", { for: "p-tok", text: T("ztag.field.token", "Moneta") }), tok])]),
        eur, pay, el("p", { id: "p-st", class: "zt-status", role: "status" }), walletHints()
      ]);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var v = (amt.value || "").trim().replace(",", ".");
        if (!(Number(v) > 0)) return status(T("ztag.send.needamt", "Scrivi un importo."), "err");
        pay.disabled = true;
        Z.api("/api/tag/resolve?q=" + encodeURIComponent("$" + t.tag) + "&cluster=" + Z.cluster).then(function (r) {
          if (!r.ok) throw new Error(r.errore);
          return Z.pay({ a: "$" + t.tag, token: tok.value, importo: v, nome: t.nome, avvisi: r.avvisi }, status);
        }).then(function (r) {
          var s = $("#p-st"); s.className = "zt-status ok"; s.textContent = "";
          s.appendChild(el("span", null, [T("ztag.send.sent", "Inviato. "), el("a", { href: Z.explorer(r.firma), target: "_blank", rel: "noopener", text: T("ztag.send.view", "Vedi la transazione") })]));
        }).catch(function (e) { status(e.quiet ? e.message : errText(e), e.quiet ? "" : "err"); }).then(function () { pay.disabled = false; });
      });
      box.appendChild(el("div", { class: "card zt-card zt-profile" }, [
        t.avatar ? el("img", { class: "zt-av zt-avl", src: t.avatar, alt: "", width: "88", height: "88", referrerpolicy: "no-referrer" }) : el("span", { class: "zt-av zt-avl zt-av0", text: t.tag.slice(0, 1).toUpperCase() }),
        el("h1", { class: "zt-ptag", text: "$" + t.tag }),
        t.nome ? el("p", { class: "zt-pname", text: t.nome }) : null,
        t.x ? el("p", { class: "small" }, [T("ztag.page.xlinked", "Account X collegato: "), el("a", { href: "https://x.com/" + encodeURIComponent(t.x), rel: "noopener nofollow", target: "_blank", text: "@" + t.x })]) : null,
        el("p", { class: "small" }, [T("ztag.page.wallet", "Wallet: "), el("code", { class: "zt-addr", text: t.wallet })]),
        el("p", { class: "small", text: T("ztag.page.since", "$tag attivo dal ") + t.dal + T("ztag.page.proof", " · collegamento firmato dal wallet") }),
        form,
        el("details", { class: "small" }, [el("summary", { text: T("ztag.page.qrshow", "QR di questa pagina") }), Z.qr("https://x-zdos.it/$" + t.tag, 200)]),
        el("details", { class: "small" }, [el("summary", { text: T("ztag.page.proofshow", "Prova firmata del collegamento") }), el("pre", { class: "zt-pre", text: t.prova.messaggio + "\n\nfirma (base64): " + t.prova.firma }), el("p", null, [T("ztag.page.proofcheck", "Puoi verificarla su "), el("a", { href: "/verifica/", text: "x-zdos.it/verifica" })])]),
        el("details", { class: "small" }, [el("summary", { text: T("ztag.page.report", "Segnala questo $tag") }), reportForm(t.tag)])
      ]));
      var q = new URLSearchParams(location.search); if (q.get("importo")) { amt.value = q.get("importo"); up(); }
    });
  }
  function reportForm(tag) {
    var sel = el("select", { id: "rp-m" }, [["truffa", "Truffa"], ["impersonificazione", "Si spaccia per un altro"], ["servizi_sessuali", "Servizi sessuali / escort"], ["contenuti_illeciti", "Attività illegali"], ["altro", "Altro"]].map(function (o) { return el("option", { value: o[0], text: T("ztag.report." + o[0], o[1]) }); }));
    var txt = el("textarea", { id: "rp-d", maxlength: "500", rows: "3" });
    var st = el("p", { class: "zt-status", role: "status" });
    var f = el("form", { novalidate: true }, [el("label", { for: "rp-m", text: T("ztag.report.reason", "Motivo") }), sel, el("label", { for: "rp-d", text: T("ztag.report.details", "Dettagli (facoltativi)") }), txt, el("button", { class: "btn ghost", type: "submit", text: T("ztag.report.send", "Invia segnalazione") }), st]);
    f.addEventListener("submit", function (e) { e.preventDefault(); Z.api("/api/tag/report", { tag: tag, motivo: sel.value, dettagli: txt.value }).then(function (j) { st.textContent = j.ok ? j.messaggio : j.errore; st.className = "zt-status " + (j.ok ? "ok" : "err"); }); });
    return f;
  }

  /* ---------- richiesta ---------- */
  var poll;
  function request() {
    var m = /^\/pay\/tag\/r\/([a-z0-9]{10})\/?$/.exec(location.pathname);
    if (!m) return notFound(T("ztag.page.noreq", "Richiesta non trovata."));
    var id = m[1], first = true;
    function draw(r) {
      box.textContent = "";
      document.title = T("ztag.req.page", "Richiesta di pagamento") + " · ZTag Pay";
      var head = el("div", { class: "card zt-card" }, [
        el("p", { class: "kick", text: r.split ? T("ztag.req.splitpart", "Quota di un conto diviso") : T("ztag.req.page", "Richiesta di pagamento") }),
        el("h1", { class: "zt-ptag" }, [Z.fmt(r.importo, r.token)]),
        el("p", { class: "small", id: "p-eur" }),
        el("p", null, [T("ztag.req.to", "Per "), r.destinatario.tag ? el("a", { href: "/$" + r.destinatario.tag, text: "$" + r.destinatario.tag }) : el("code", { text: Z.short(r.destinatario.wallet) }), r.memo ? " · " + r.memo : "", r.per_tag ? " · " + T("ztag.req.from", "quota di ") + "$" + r.per_tag : ""]),
        el("p", { class: "small" }, [T("ztag.page.wallet", "Wallet: "), el("code", { class: "zt-addr", text: r.destinatario.wallet })]),
        el("p", null, [Z.badge(r.stato), " ", el("span", { class: "small", text: r.stato === "aperta" ? T("ztag.req.until", "scade il ") + new Date(r.scade).toLocaleString() : r.stato === "pagata" && r.pagata ? new Date(r.pagata).toLocaleString() : "" })])
      ]);
      Z.eurText(r.token, r.importo).then(function (s) { var e = head.querySelector("#p-eur"); if (e) e.textContent = s; });
      if (r.stato === "pagata") {
        head.appendChild(el("p", { class: "notice ok" }, [T("ztag.req.paidby", "Pagata"), r.pagante ? [" " + T("ztag.hist.from", "da") + " ", r.pagante_tag ? "$" + r.pagante_tag : Z.short(r.pagante)].join("") : "", ". ", el("a", { href: Z.explorer(r.firma), target: "_blank", rel: "noopener", text: T("ztag.send.view", "Vedi la transazione") })]));
      } else if (r.stato === "aperta") {
        var pay = el("button", { class: "btn", type: "button", text: T("ztag.req.paywallet", "Paga con il wallet di questo browser") });
        pay.addEventListener("click", function () {
          pay.disabled = true;
          Z.api("/api/tag/resolve?q=" + encodeURIComponent(r.destinatario.wallet) + "&cluster=" + Z.cluster).then(function (x) {
            if (!x.ok) throw new Error(x.errore);
            return Z.pay({ richiesta: r.id, avvisi: x.avvisi, memo: r.memo }, status);
          }).then(function () { status(T("ztag.req.waiting", "Inviato. Attendo la conferma sulla blockchain…"), "ok"); check(true); })
            .catch(function (e) { status(e.quiet ? e.message : errText(e), e.quiet ? "" : "err"); }).then(function () { pay.disabled = false; });
        });
        head.appendChild(pay);
        head.appendChild(el("p", { id: "p-st", class: "zt-status", role: "status" }));
        head.appendChild(el("h2", { text: T("ztag.req.phone", "Oppure con il telefono") }));
        head.appendChild(el("p", { class: "small", text: T("ztag.req.phonetext", "Inquadra il QR con l'app del wallet (Solana Pay) oppure apri il link nel wallet. L'importo e il codice di riferimento sono già compilati.") }));
        head.appendChild(Z.qr(r.solana_pay, 240));
        head.appendChild(el("a", { class: "btn ghost", href: r.solana_pay, text: T("ztag.req.openwallet", "Apri nell'app del wallet") }));
        var hint = walletHints(); if (hint) head.appendChild(hint);
      }
      head.appendChild(el("p", { class: "small", text: T("ztag.req.safety", "Controlla sempre $tag e indirizzo completo. ZDOS1.3 non riceve né trattiene nulla: il pagamento va direttamente al destinatario.") }));
      if (r.split) head.appendChild(el("p", null, [el("a", { href: Z.withNet("/pay/tag/s/" + r.split), text: T("ztag.req.seesplit", "Vedi tutta la divisione") })]));
      box.appendChild(head);
    }
    function check(force) {
      Z.api("/api/tag/requests/" + id + (force ? "?verifica=1" : "")).then(function (j) {
        if (!j.ok) { clearInterval(poll); return notFound(j.errore); }
        if (j.richiesta.cluster !== Z.cluster) { location.replace(j.richiesta.cluster === "devnet" ? location.pathname + "?rete=devnet" : location.pathname); return; }
        var st = $("#p-st"), keep = st && st.textContent;
        if (first || j.richiesta.stato !== "aperta") draw(j.richiesta);
        if (keep && j.richiesta.stato === "aperta") status(keep, st.className.indexOf("err") > 0 ? "err" : "ok");
        first = false;
        if (j.richiesta.stato !== "aperta") clearInterval(poll);
      });
    }
    check(false);
    poll = setInterval(function () { if (!document.hidden) check(false); }, 6000);
  }

  /* ---------- divisione ---------- */
  function split() {
    var m = /^\/pay\/tag\/s\/([a-z0-9]{10})\/?$/.exec(location.pathname);
    if (!m) return notFound(T("ztag.page.nosplit", "Divisione non trovata."));
    var id = m[1];
    function load() {
      Z.api("/api/tag/splits/" + id).then(function (j) {
        if (!j.ok) { clearInterval(poll); return notFound(j.errore); }
        var s = j.divisione;
        if (s.cluster !== Z.cluster) { location.replace(s.cluster === "devnet" ? location.pathname + "?rete=devnet" : location.pathname); return; }
        box.textContent = "";
        document.title = s.titolo + " · ZTag Pay";
        var rows = s.quote.map(function (q) {
          return el("tr", null, [
            el("td", null, [q.per_tag ? el("a", { href: "/$" + q.per_tag, text: "$" + q.per_tag }) : "—"]),
            el("td", { text: Z.fmt(q.importo, q.token) }),
            el("td", null, [Z.badge(q.stato)]),
            el("td", null, [q.stato === "aperta" ? el("a", { href: Z.withNet("/pay/tag/r/" + q.id), text: T("ztag.split.paylink", "link di pagamento") }) : q.firma ? el("a", { href: Z.explorer(q.firma), target: "_blank", rel: "noopener", text: "Solscan" }) : ""])
          ]);
        });
        box.appendChild(el("div", { class: "card zt-card" }, [
          el("p", { class: "kick", text: T("ztag.split.page", "Conto diviso") }),
          el("h1", { class: "zt-ptag", text: s.titolo }),
          el("p", null, [T("ztag.split.totalof", "Quote richieste: "), el("b", { text: Z.fmt(s.totale, s.token) }), " · ", T("ztag.req.to", "Per "), s.destinatario.tag ? el("a", { href: "/$" + s.destinatario.tag, text: "$" + s.destinatario.tag }) : el("code", { text: Z.short(s.destinatario.wallet) })]),
          el("p", { class: "zt-progress" }, [el("b", { text: s.pagate + "/" + s.quote.length }), " " + T("ztag.split.paidof", "pagate")]),
          el("div", { class: "tbl" }, [el("table", null, [el("thead", null, [el("tr", null, [el("th", { text: "$tag" }), el("th", { text: T("ztag.split.share", "Quota") }), el("th", { text: T("ztag.split.state", "Stato") }), el("th", { text: "" })])]), el("tbody", null, rows)])]),
          el("p", { class: "small", text: T("ztag.split.live", "Lo stato si aggiorna da solo quando i pagamenti compaiono sulla blockchain. Ogni persona può aprire il suo link di pagamento.") })
        ]));
        if (s.pagate === s.quote.length) clearInterval(poll);
      });
    }
    load();
    poll = setInterval(function () { if (!document.hidden) load(); }, 10000);
  }

  Z.ready.then(function () { if (page === "profilo") profile(); else if (page === "richiesta") request(); else if (page === "divisione") split(); });
})();
