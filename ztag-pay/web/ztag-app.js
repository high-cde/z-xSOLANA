/* ZTag Pay · pagina principale: account e $tag, Invia, Richiedi, Dividi, Storico. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var Z = window.ZTag, T = Z.T, el = Z.el, $ = Z.$;
  var ME = null;

  function status(id, text, cls) { var s = $(id); if (!s) return; s.textContent = text || ""; s.className = "zt-status" + (cls ? " " + cls : ""); }
  function errText(e) { return Z.isReject(e) ? T("ztag.err.rejected", "Operazione annullata nel wallet.") : (e && e.message) || String(e); }

  /* ---------- schede ---------- */
  var TABS = ["invia", "richiedi", "dividi", "storico"];
  function show(name) {
    if (TABS.indexOf(name) < 0) name = "invia";
    TABS.forEach(function (t) {
      var on = t === name;
      $("#t-" + t).setAttribute("aria-selected", on ? "true" : "false");
      $("#" + t).hidden = !on;
    });
  }
  TABS.forEach(function (t) { $("#t-" + t).addEventListener("click", function () { history.replaceState(null, "", "#" + t + (location.hash.indexOf("?") > 0 ? "" : "")); show(t); }); });
  function fromHash() { var h = location.hash.replace(/^#/, "").split("?")[0]; if (TABS.indexOf(h) >= 0) show(h); }
  window.addEventListener("hashchange", fromHash);

  /* ---------- account ---------- */
  function renderAccount() {
    var host = $("#zt-account"); host.textContent = "";
    if (!ME || (!ME.wallet && !ME.x)) {
      Z.loginBox(host, load);
      return;
    }
    var who = el("p", { class: "small" }, [
      ME.wallet ? T("ztag.acc.wallet", "Wallet: ") : null, ME.wallet ? el("code", { text: Z.short(ME.wallet) }) : null,
      ME.wallet && ME.x ? " · " : null, ME.x ? "X @" + ME.x.username : null, " · ",
      el("button", { type: "button", class: "zt-link", text: T("ztag.acc.logout", "Esci"), onclick: function () { Z.logout().then(load); } })
    ]);
    host.appendChild(who);
    if (ME.tag) {
      var t = ME.tag, link = location.origin + "/$" + t.tag;
      var nameIn = el("input", { id: "a-nome", maxlength: "40", value: t.nome || "", placeholder: T("ztag.acc.nameph", "Nome visibile (facoltativo)") });
      host.appendChild(el("div", { class: "zt-me" }, [
        t.avatar ? el("img", { class: "zt-av", src: t.avatar, alt: "", width: "48", height: "48", referrerpolicy: "no-referrer" }) : el("span", { class: "zt-av zt-av0", text: t.tag.slice(0, 1).toUpperCase() }),
        el("div", null, [el("b", { class: "zt-big", text: "$" + t.tag }), el("br"), el("a", { href: "/$" + t.tag, text: link.replace(/^https?:\/\//, "") }), el("br"), el("code", { class: "small", text: t.wallet })])
      ]));
      host.appendChild(el("div", { class: "zt-inline" }, [nameIn, el("button", { type: "button", class: "btn ghost zt-small", text: T("ztag.acc.save", "Salva"), onclick: function () {
        Z.api("/api/tag/profile", { nome: nameIn.value }).then(function (j) { status("#a-st", j.ok ? T("ztag.acc.saved", "Salvato.") : j.errore, j.ok ? "ok" : "err"); if (j.ok) ME.tag = j.tag; });
      } })]));
      host.appendChild(el("div", { class: "zt-row" }, [
        el("button", { type: "button", class: "btn ghost zt-small", text: T("ztag.acc.copy", "Copia link"), onclick: function () { navigator.clipboard && navigator.clipboard.writeText(link).then(function () { status("#a-st", T("ztag.acc.copied", "Link copiato."), "ok"); }); } }),
        el("button", { type: "button", class: "btn ghost zt-small", text: T("ztag.acc.release", "Rilascia $tag"), onclick: release })
      ]));
      if (ME.x && !ME.tag.x && ME.wallet) host.appendChild(el("p", { class: "small", text: T("ztag.acc.xnote", "Il tuo account X non è collegato a questo $tag: per mostrare l'avatar di X, rilascia e ricrea il $tag con entrambi gli accessi attivi.") }));
      host.appendChild(el("p", { id: "a-st", class: "zt-status", role: "status" }));
      return;
    }
    // nessun $tag: crea
    var inp = el("input", { id: "c-tag", maxlength: "21", placeholder: "nome", spellcheck: "false", autocapitalize: "off", "aria-describedby": "c-help" });
    var nm = el("input", { id: "c-nome", maxlength: "40", placeholder: T("ztag.acc.nameph", "Nome visibile (facoltativo)"), value: ME.x ? ME.x.name || "" : "" });
    var help = el("p", { id: "c-help", class: "small", text: T("ztag.claim.rules", "3–20 caratteri: lettere minuscole, numeri e _. Alcuni nomi sono riservati.") });
    var go = el("button", { type: "submit", class: "btn", text: T("ztag.claim.go", "Collega il $tag al wallet") });
    var f = el("form", { id: "f-claim", novalidate: true }, [
      el("label", { for: "c-tag", text: T("ztag.claim.label", "Scegli il tuo $tag") }), el("div", { class: "zt-inline zt-dollar" }, [el("span", { text: "$" }), inp]), help,
      el("label", { for: "c-nome", text: T("ztag.claim.name", "Nome visibile") }), nm,
      go, el("p", { id: "c-st", class: "zt-status", role: "status" }),
      el("p", { class: "small", text: ME.wallet ? T("ztag.claim.notew", "Firmerai un messaggio con il wallet dell'accesso. Non è una transazione.") : T("ztag.claim.notex", "Hai fatto l'accesso con X: ora collega il wallet che riceverà i pagamenti con una firma (non è una transazione).") })
    ]);
    var tmr;
    inp.addEventListener("input", function () {
      clearTimeout(tmr); var v = inp.value.trim().replace(/^\$/, "").toLowerCase();
      if (!v) return status("#c-st", "");
      tmr = setTimeout(function () { Z.api("/api/tag/check?tag=" + encodeURIComponent(v)).then(function (j) { if (j.ok) status("#c-st", j.libero ? T("ztag.claim.free", "Disponibile.") : j.motivo, j.libero ? "ok" : "err"); }); }, 350);
    });
    f.addEventListener("submit", function (e) {
      e.preventDefault(); go.disabled = true;
      var tag = inp.value.trim().replace(/^\$/, "").toLowerCase(), addr;
      Z.connect().then(function (a) {
        addr = a.address;
        if (ME.wallet && ME.wallet !== addr) throw new Error(T("ztag.claim.mismatch", "Il wallet aperto è diverso da quello dell'accesso. Cambia account nel wallet."));
        status("#c-st", T("ztag.claim.signing", "Conferma la firma nel wallet…"));
        return Z.api("/api/tag/claim/start", { tag: tag, wallet: addr });
      }).then(function (j) {
        if (!j.ok) throw new Error(j.errore);
        return Z.signMessage(j.messaggio).then(function (sig) { return Z.api("/api/tag/claim", { messaggio: j.messaggio, firma: sig, nome: nm.value }); });
      }).then(function (j) {
        if (!j.ok) throw new Error(j.errore);
        status("#c-st", T("ztag.claim.done", "Fatto: il tuo $tag è attivo."), "ok"); load();
      }).catch(function (e) { status("#c-st", errText(e), "err"); }).then(function () { go.disabled = false; });
    });
    host.appendChild(f);
  }
  function release() {
    var v = prompt(T("ztag.acc.releaseask", "Per rilasciare il $tag scrivilo qui. Chi lo riprenderà riceverà i pagamenti fatti a quel nome."));
    if (!v) return;
    Z.api("/api/tag/release", { conferma: v }).then(function (j) { if (!j.ok) return status("#a-st", j.errore, "err"); load(); });
  }

  /* ---------- Invia ---------- */
  var target = null, chkT;
  function lookup() {
    var v = $("#s-a").value.trim(); target = null; $("#s-who").textContent = "";
    if (!v) return;
    var p = Z.parseTarget(v);
    if (p.richiesta) { location.href = Z.withNet("/pay/tag/r/" + p.richiesta); return; }
    if (p.importo) $("#s-amt").value = p.importo;
    if (p.token) $("#s-tok").value = p.token;
    clearTimeout(chkT);
    chkT = setTimeout(function () {
      Z.api("/api/tag/resolve?q=" + encodeURIComponent(p.a) + "&cluster=" + Z.cluster).then(function (j) {
        var w = $("#s-who"); w.textContent = "";
        if (!j.ok) { w.className = "small zt-err"; w.textContent = j.errore; return; }
        target = j; w.className = "small";
        w.appendChild(el("span", null, [j.tag ? el("b", { text: "$" + j.tag }) : T("ztag.send.notag", "Indirizzo senza $tag"), j.nome ? " · " + j.nome : "", " · ", el("code", { text: Z.short(j.wallet) }), Z.isKnown(j.wallet) ? " · " + T("ztag.send.known", "già pagato da qui") : " · " + T("ztag.send.new", "nuovo destinatario")]));
      });
    }, 300);
  }
  function eurLive(amtSel, tokSel, outSel) {
    function up() { Z.eurText($(tokSel).value, ($(amtSel).value || "").replace(",", ".")).then(function (t) { $(outSel).textContent = t; }); }
    $(amtSel).addEventListener("input", up); $(tokSel).addEventListener("change", up);
  }
  function initSend() {
    $("#s-a").addEventListener("input", lookup);
    eurLive("#s-amt", "#s-tok", "#s-eur");
    $("#f-invia").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!target) return status("#s-st", T("ztag.send.needto", "Scrivi un $tag o un indirizzo valido."), "err");
      var amt = ($("#s-amt").value || "").trim().replace(",", ".");
      if (!(Number(amt) > 0)) return status("#s-st", T("ztag.send.needamt", "Scrivi un importo."), "err");
      var memo = $("#s-memo").value.trim();
      Z.pay({ a: target.tag ? "$" + target.tag : target.wallet, token: $("#s-tok").value, importo: amt, nome: target.nome, avvisi: target.avvisi, memo: memo }, function (t) { status("#s-st", t); })
        .then(function (r) {
          if (memo) try { localStorage.setItem("ztag_note_" + r.firma, memo); } catch (x) {}
          var s = $("#s-st"); s.className = "zt-status ok"; s.textContent = "";
          s.appendChild(el("span", null, [T("ztag.send.sent", "Inviato. "), el("a", { href: Z.explorer(r.firma), target: "_blank", rel: "noopener", text: T("ztag.send.view", "Vedi la transazione") })]));
        }).catch(function (e) { status("#s-st", e.quiet ? e.message : errText(e), e.quiet ? "" : "err"); });
    });
    // QR con la fotocamera, dove il browser lo supporta
    if ("BarcodeDetector" in window && navigator.mediaDevices) {
      var btn = $("#s-scan"); btn.hidden = false; var stream = null, timer = null;
      var stop = function () { clearInterval(timer); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; $("#s-scanbox").hidden = true; };
      btn.addEventListener("click", function () {
        var det = new window.BarcodeDetector({ formats: ["qr_code"] });
        navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(function (s) {
          stream = s; var v = $("#s-video"); v.srcObject = s; v.play(); $("#s-scanbox").hidden = false;
          timer = setInterval(function () { det.detect(v).then(function (c) { if (c && c[0]) { stop(); $("#s-a").value = c[0].rawValue; lookup(); } }).catch(function () {}); }, 400);
        }).catch(function () { status("#s-st", T("ztag.send.nocam", "Fotocamera non disponibile."), "err"); });
      });
      $("#s-scanstop").addEventListener("click", stop);
    }
    // precompilazione da /pay/tag/#invia?a=$nome&importo=…
    var q = location.hash.split("?")[1];
    if (q) { var p = new URLSearchParams(q); if (p.get("a")) { $("#s-a").value = p.get("a"); lookup(); } if (p.get("importo")) $("#s-amt").value = p.get("importo"); if (p.get("token")) $("#s-tok").value = p.get("token"); }
  }

  /* ---------- Richiedi ---------- */
  var badge = Z.badge;
  function reqBox(r) {
    var link = Z.withNet(r.link);
    return el("div", { class: "zt-reqout" }, [
      el("p", null, [el("b", { text: Z.fmt(r.importo, r.token) }), r.memo ? " · " + r.memo : "", " ", badge(r.stato)]),
      Z.qr(r.link + (Z.cluster === "devnet" ? "?rete=devnet" : "")),
      el("p", { class: "small" }, [el("a", { href: link, text: link.replace(/^https?:\/\//, "") })]),
      el("div", { class: "zt-row" }, [
        el("button", { type: "button", class: "btn ghost zt-small", text: T("ztag.acc.copy", "Copia link"), onclick: function () { navigator.clipboard && navigator.clipboard.writeText(link); } }),
        navigator.share ? el("button", { type: "button", class: "btn ghost zt-small", text: T("ztag.req.share", "Condividi"), onclick: function () { navigator.share({ title: "ZTag Pay", text: (r.memo || "Richiesta di pagamento") + " · " + Z.fmt(r.importo, r.token), url: link }).catch(function () {}); } }) : null
      ])
    ]);
  }
  function initReq() {
    eurLive("#r-amt", "#r-tok", "#r-eur");
    $("#f-req").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!ME || !ME.owner) return status("#r-st", T("ztag.needlogin", "Accedi per vedere le tue richieste."), "err");
      Z.api("/api/tag/requests", { importo: $("#r-amt").value.trim().replace(",", "."), token: $("#r-tok").value, memo: $("#r-memo").value, scadenza_ore: Number($("#r-exp").value), cluster: Z.cluster }).then(function (j) {
        if (!j.ok) return status("#r-st", j.errore, "err");
        status("#r-st", T("ztag.req.created", "Richiesta creata."), "ok");
        var o = $("#r-out"); o.textContent = ""; o.appendChild(reqBox(j.richiesta)); loadMine();
      });
    });
  }
  function loadMine() {
    if (!ME || !ME.owner) return;
    Z.api("/api/tag/my/requests").then(function (j) {
      if (!j.ok) return;
      var l = $("#r-list"); l.textContent = "";
      var rs = j.richieste.filter(function (r) { return r.cluster === Z.cluster; });
      if (!rs.length) l.appendChild(el("p", { class: "small", text: T("ztag.req.none", "Nessuna richiesta.") }));
      rs.forEach(function (r) {
        l.appendChild(el("div", { class: "zt-item" }, [el("a", { href: Z.withNet("/pay/tag/r/" + r.id), text: Z.fmt(r.importo, r.token) + (r.memo ? " · " + r.memo : "") }), " ", badge(r.stato),
          r.stato === "aperta" ? el("button", { type: "button", class: "zt-link", text: T("ztag.req.cancel", "annulla"), onclick: function () { Z.api("/api/tag/requests/" + r.id + "/annulla", {}).then(loadMine); } }) : null]));
      });
      var d = $("#d-list"); d.textContent = "";
      var ds = j.divisioni.filter(function (s) { return s.cluster === Z.cluster; });
      if (!ds.length) d.appendChild(el("p", { class: "small", text: T("ztag.split.none", "Nessuna divisione.") }));
      ds.forEach(function (s) { d.appendChild(el("div", { class: "zt-item" }, [el("a", { href: Z.withNet("/pay/tag/s/" + s.id), text: s.titolo + " · " + Z.fmt(s.totale, s.token) }), " · " + s.pagate + "/" + s.persone + " " + T("ztag.split.paidof", "pagate")])); });
    });
  }

  /* ---------- Dividi ---------- */
  function personRow(tag, amt) {
    var row = el("div", { class: "zt-person" }, [
      el("input", { class: "p-tag", placeholder: "$tag", maxlength: "21", value: tag || "", "aria-label": T("ztag.split.ptag", "$tag della persona"), spellcheck: "false", autocapitalize: "off" }),
      el("input", { class: "p-amt", placeholder: "0,00", inputmode: "decimal", value: amt || "", "aria-label": T("ztag.split.pamt", "Quota") }),
      el("button", { type: "button", class: "zt-link", text: "×", "aria-label": T("ztag.split.remove", "Togli"), onclick: function () { row.remove(); } })
    ]);
    $("#d-people").appendChild(row);
  }
  function initSplit() {
    personRow(); personRow();
    $("#d-add").addEventListener("click", function () { if ($("#d-people").children.length < 20) personRow(); });
    $("#d-equal").addEventListener("click", function () {
      var rows = [].slice.call(document.querySelectorAll(".zt-person")); if (!rows.length) return;
      var tok = $("#d-tok").value, dec = tok === "SOL" ? 9 : 6;
      var tot = Number(($("#d-tot").value || "").replace(",", ".")); if (!(tot > 0)) return status("#d-st", T("ztag.split.needtot", "Scrivi il totale."), "err");
      var n = rows.length + ($("#d-me").checked ? 1 : 0);
      var unit = Math.pow(10, dec), each = Math.ceil(tot * unit / n) / unit;
      rows.forEach(function (r) { r.querySelector(".p-amt").value = String(Number(each.toFixed(dec))); });
      status("#d-st", "");
    });
    $("#f-split").addEventListener("submit", function (e) {
      e.preventDefault();
      if (!ME || !ME.owner) return status("#d-st", T("ztag.needlogin", "Accedi per vedere le tue richieste."), "err");
      var persone = [].slice.call(document.querySelectorAll(".zt-person")).map(function (r) { return { tag: r.querySelector(".p-tag").value.trim(), importo: r.querySelector(".p-amt").value.trim().replace(",", ".") }; }).filter(function (p) { return p.tag; });
      Z.api("/api/tag/splits", { titolo: $("#d-title").value, token: $("#d-tok").value, persone: persone, scadenza_ore: Number($("#d-exp").value), cluster: Z.cluster }).then(function (j) {
        if (!j.ok) return status("#d-st", j.errore, "err");
        location.href = Z.withNet("/pay/tag/s/" + j.id);
      });
    });
  }

  /* ---------- Storico ---------- */
  function initHist() {
    $("#h-load").addEventListener("click", function () {
      var l = $("#h-list"); l.textContent = "";
      if (!ME || !ME.owner) { l.appendChild(el("p", { class: "small", text: T("ztag.needlogin", "Accedi per vedere le tue richieste.") })); return; }
      l.appendChild(el("p", { class: "small", text: T("ztag.loading", "Caricamento…") }));
      Z.api("/api/tag/history?cluster=" + Z.cluster).then(function (j) {
        l.textContent = "";
        if (!j.ok) { l.appendChild(el("p", { class: "small zt-err", text: j.errore })); return; }
        if (!j.movimenti.length) { l.appendChild(el("p", { class: "small", text: T("ztag.hist.none", "Nessun movimento recente.") })); return; }
        j.movimenti.forEach(function (m) {
          var parts = [];
          if (m.segno_usdc) parts.push((m.segno_usdc < 0 ? "−" : "+") + Z.fmt(m.usdc, "USDC"));
          if (m.segno_sol) parts.push((m.segno_sol < 0 ? "−" : "+") + Z.fmt(m.sol, "SOL"));
          if (!parts.length) parts.push(T("ztag.hist.other", "altra operazione"));
          var note = ""; try { note = localStorage.getItem("ztag_note_" + m.firma) || ""; } catch (e) {}
          var noteIn = el("input", { class: "zt-note", maxlength: "80", value: note, placeholder: T("ztag.hist.noteph", "Nota privata (solo qui)"), "aria-label": T("ztag.hist.noteph", "Nota privata (solo qui)") });
          noteIn.addEventListener("change", function () { try { if (noteIn.value) localStorage.setItem("ztag_note_" + m.firma, noteIn.value); else localStorage.removeItem("ztag_note_" + m.firma); } catch (e) {} });
          var dir = (m.segno_usdc || m.segno_sol) < 0 ? T("ztag.hist.to", "a") : T("ztag.hist.from", "da");
          l.appendChild(el("div", { class: "zt-item zt-hist" + (m.ok ? "" : " zt-failed") }, [
            el("b", { class: (m.segno_usdc || m.segno_sol) < 0 ? "zt-out" : "zt-in", text: parts.join(" · ") }),
            m.controparte ? el("span", null, [" " + dir + " ", m.controparte_tag ? el("a", { href: "/$" + m.controparte_tag, text: "$" + m.controparte_tag }) : el("code", { text: Z.short(m.controparte) })]) : null,
            m.ztag ? el("span", { class: "zt-badge", text: "ZTag" }) : null,
            m.richiesta ? el("a", { class: "small", href: Z.withNet(m.richiesta.split ? "/pay/tag/s/" + m.richiesta.split : "/pay/tag/r/" + m.richiesta.id), text: m.richiesta.memo || T("ztag.hist.request", "richiesta") }) : null,
            !m.ok ? el("span", { class: "zt-badge zt-scaduta", text: T("ztag.hist.failed", "fallita") }) : null,
            el("span", { class: "small" }, [m.quando ? new Date(m.quando).toLocaleString() : "", " · ", el("a", { href: Z.explorer(m.firma), target: "_blank", rel: "noopener", text: "Solscan" })]),
            noteIn
          ]));
        });
      });
    });
  }

  function load() {
    return Z.me().then(function (j) { ME = j && j.ok ? j : null; renderAccount(); loadMine(); });
  }
  Z.ready.then(function () { fromHash(); initSend(); initReq(); initSplit(); initHist(); load(); });
  document.addEventListener("zdos-firma-login", load);
})();
