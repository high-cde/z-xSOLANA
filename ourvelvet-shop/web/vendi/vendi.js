/* Velvet Shop · area creator: apertura negozio, vendita rapida, prodotti, codici, vendite · © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var V = window.VS, el = V.el, $ = V.$, CFG = null, MINE = null, ME = null;
  V.navOn("vendi");
  var STATO = { bozza: "Bozza", in_revisione: "In revisione", approvato: "Pubblicato", rifiutato: "Rifiutato", ritirato: "Ritirato" };

  function show(id) { ["login", "onb", "dash"].forEach(function (k) { $("#" + k).hidden = k !== id; }); }
  function start() {
    Promise.all([V.me(), CFG ? Promise.resolve(CFG) : V.api("/api/shop/config")]).then(function (r) {
      ME = r[0]; CFG = r[1];
      if (!ME.autenticato) { show("login"); V.mountFirma($("#firmaBox"), start); return; }
      if (!ME.creator) {
        show("onb");
        var ul = $("#oRules"); ul.textContent = ""; (CFG.regole || []).forEach(function (t) { ul.appendChild(el("li", { text: t })); });
        if (!$("#oPay").value) $("#oPay").value = ME.wallet;
        return;
      }
      show("dash"); fillHeader(); loadMine();
    });
  }
  function fillHeader() {
    var c = ME.creator;
    $("#dAv").textContent = (c.nome || c.handle).charAt(0).toUpperCase();
    $("#dName").textContent = c.nome + (c.ufficiale ? " · ZDOS1.3" : "");
    var a = $("#dLink"); a.href = "/shop/@" + c.handle; a.textContent = "ourvelvet.online/shop/@" + c.handle;
    $("#dPay").textContent = c.payout_wallet ? "Pagamenti Solana su " + c.payout_wallet.slice(0, 4) + "…" + c.payout_wallet.slice(-4) : "Nessun wallet per i pagamenti";
    $("#rNome").value = c.nome; $("#rBio").value = c.bio || ""; $("#rPay").value = c.payout_wallet || "";
  }
  $("#oHandle").addEventListener("input", function (e) { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""); $("#oPrev").textContent = e.target.value || "handle"; });
  $("#onbForm").addEventListener("submit", function (e) {
    e.preventDefault();
    V.api("/api/shop/creator", { method: "POST", body: { handle: $("#oHandle").value, nome: $("#oNome").value, bio: $("#oBio").value, payout_wallet: $("#oPay").value.trim(), regole: $("#oOk").checked } }).then(function (j) {
      if (!j.ok) return V.toast(j.errore || "Non riuscito");
      V.toast("Negozio aperto"); start();
    });
  });
  $("#prf").addEventListener("submit", function (e) {
    e.preventDefault();
    V.api("/api/shop/creator", { method: "POST", body: { nome: $("#rNome").value, bio: $("#rBio").value, payout_wallet: $("#rPay").value.trim() } }).then(function (j) { V.toast(j.ok ? "Profilo salvato" : j.errore || "Non riuscito"); if (j.ok) start(); });
  });

  // ---- tabs ----
  V.$$(".vs-tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      V.$$(".vs-tabs button").forEach(function (x) { x.classList.toggle("on", x === b); });
      V.$$(".vs-pane").forEach(function (p) { p.hidden = p.id !== "p-" + b.getAttribute("data-p"); });
    });
  });
  function tab(name) { var b = document.querySelector('.vs-tabs button[data-p="' + name + '"]'); if (b) b.click(); }

  // ---- vendita rapida ----
  var drop = $("#drop"), fileIn = $("#pfFile");
  ["dragenter", "dragover"].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
  ["dragleave", "drop"].forEach(function (t) { drop.addEventListener(t, function () { drop.classList.remove("over"); }); });
  drop.addEventListener("drop", function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) { fileIn.files = e.dataTransfer.files; onFile(); } });
  fileIn.addEventListener("change", onFile);
  function step(n) { [1, 2, 3].forEach(function (i) { $("#s" + i).classList.toggle("on", i <= n); }); }
  function onFile() {
    var f = fileIn.files[0]; if (!f) return;
    var max = (CFG && CFG.max_file_mb || 50) * 1048576;
    if (f.size > max) { V.toast("File troppo grande (max " + (CFG.max_file_mb || 50) + " MB)"); fileIn.value = ""; return; }
    $("#dropT").textContent = f.name; $("#dropS").textContent = V.size(f.size) + " · tocca per cambiarlo";
    if (!$("#pfTitolo").value) $("#pfTitolo").value = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 80);
    step(2); $("#pfTitolo").focus();
  }
  function cents(v) { v = String(v || "0").replace(",", ".").trim(); if (v === "") return 0; var n = Math.round(parseFloat(v) * 100); return isFinite(n) ? n : NaN; }
  function bar(p) { $("#bar").hidden = p == null; $("#barI").style.width = Math.round((p || 0) * 100) + "%"; }
  function resetForm() { $("#pf").reset(); $("#pfId").value = ""; $("#dropT").textContent = "Tocca o trascina il file da vendere"; $("#dropS").textContent = "Audio (WAV, MP3…), immagini, PDF, preset o ZIP"; $("#pfReset").classList.add("vs-hide"); step(1); bar(null); }
  $("#pfReset").addEventListener("click", resetForm);
  function save(submit) {
    var id = $("#pfId").value, f = fileIn.files[0], cov = $("#pfCover").files[0];
    var price = cents($("#pfPrezzo").value);
    if (!isFinite(price) || price < 0) return V.toast("Prezzo non valido");
    if (price > 0 && price < 100) return V.toast("Prezzo minimo 1 € (oppure 0 per gratis)");
    if (!id && !f) return V.toast("Scegli prima il file da vendere");
    if (!$("#pfOk").checked) return V.toast("Conferma di avere i diritti sul file");
    var q = $("#pfQta").value.trim();
    var body = { titolo: $("#pfTitolo").value, prezzo_cent: price, pwyw: $("#pfPwyw").checked, quantita: q === "" ? null : Number(q), descrizione: $("#pfDesc").value, tags: $("#pfTags").value };
    var go = $("#pfGo"); go.disabled = true; $("#pfDraft").disabled = true;
    var pid;
    var chain = (id ? V.api("/api/shop/products/" + id, { method: "PATCH", body: body }) : V.api("/api/shop/products", { method: "POST", body: body }))
      .then(function (j) { if (!j.ok) throw new Error(j.errore); pid = j.prodotto.id; $("#pfId").value = pid; if (!f) return; bar(0); return V.upload("/api/shop/products/" + pid + "/file", f, bar).then(function (u) { if (!u.ok) throw new Error(u.errore); }); })
      .then(function () { if (!cov) return; return V.upload("/api/shop/products/" + pid + "/cover", cov).then(function (u) { if (!u.ok) throw new Error(u.errore); }); })
      .then(function () { if (!submit) return { ok: true, bozza: true }; step(3); return V.api("/api/shop/products/" + pid + "/submit", { method: "POST", body: {} }); })
      .then(function (j) { if (!j.ok) throw new Error(j.errore); V.toast(j.bozza ? "Bozza salvata" : "Inviato in revisione: ti avvisiamo qui quando è pubblico"); resetForm(); loadMine(); tab("prodotti"); });
    chain.catch(function (e) { V.toast(e.message || "Non riuscito"); bar(null); }).then(function () { go.disabled = false; $("#pfDraft").disabled = false; });
  }
  $("#pf").addEventListener("submit", function (e) { e.preventDefault(); save(true); });
  $("#pfDraft").addEventListener("click", function () { save(false); });

  function edit(p) {
    tab("nuovo"); $("#pfId").value = p.id; $("#pfTitolo").value = p.titolo; $("#pfPrezzo").value = (p.prezzo_cent / 100).toString().replace(".", ",");
    $("#pfQta").value = p.quantita == null ? "" : p.quantita; $("#pfPwyw").checked = p.pwyw; $("#pfDesc").value = p.descrizione || ""; $("#pfTags").value = (p.tags || []).join(", ");
    $("#dropT").textContent = p.file ? p.file.nome + " (caricato)" : "Tocca o trascina il file"; $("#dropS").textContent = p.file ? "Scegli un file solo se vuoi sostituirlo" : "";
    $("#pfReset").classList.remove("vs-hide"); step(2); window.scrollTo({ top: 0, behavior: "smooth" });
    if (p.stato === "approvato") V.toast("Modificando un prodotto pubblicato torna in revisione");
  }

  // ---- elenco prodotti, codici, vendite ----
  function loadMine() {
    V.api("/api/shop/mine").then(function (j) {
      if (!j.ok) return; MINE = j;
      var l = $("#myList"); l.textContent = "";
      j.prodotti.forEach(function (p) {
        var acts = [el("a", { class: "vs-mini", href: "/shop/p/" + p.id, text: "Vedi" }), el("button", { type: "button", class: "vs-mini", text: "Modifica", onclick: function () { edit(p); } })];
        if (p.stato === "bozza" || p.stato === "rifiutato") acts.push(el("button", { type: "button", class: "vs-mini", text: "Invia", onclick: function () { V.api("/api/shop/products/" + p.id + "/submit", { method: "POST", body: {} }).then(function (r) { V.toast(r.ok ? "Inviato in revisione" : r.errore); loadMine(); }); } }));
        acts.push(el("button", { type: "button", class: "vs-mini red", text: "Ritira", onclick: function () { if (!confirm("Ritirare \"" + p.titolo + "\" dallo Shop? Chi l'ha già comprato lo conserva.")) return; V.api("/api/shop/products/" + p.id + "/ritira", { method: "POST", body: {} }).then(function (r) { V.toast(r.ok ? "Ritirato" : r.errore); loadMine(); }); } }));
        l.appendChild(el("div", { class: "vs-item" }, [V.cover(p), el("div", null, [el("b", { text: p.titolo }),
          el("small", null, [el("span", { class: "vs-pill " + p.stato, text: STATO[p.stato] || p.stato }), " " + V.priceLabel(p) + (p.vendibile || p.prezzo_cent === 0 ? "" : " · presto in vendita")]),
          p.nota_mod ? el("small", { text: "Staff: " + p.nota_mod }) : null]), el("div", { class: "vs-acts" }, acts)]));
      });
      $("#myEmpty").hidden = j.prodotti.length > 0;
      var sel = $("#cProd"); sel.length = 1; j.prodotti.forEach(function (p) { sel.appendChild(el("option", { value: p.id, text: p.titolo })); });
      var cl = $("#cList"); cl.textContent = "";
      j.codici.forEach(function (c) {
        var pn = c.product_id ? (j.prodotti.filter(function (p) { return p.id === c.product_id; })[0] || {}).titolo || "prodotto" : "tutti i prodotti";
        cl.appendChild(el("div", { class: "vs-item" }, [el("div", { class: "vs-cover" }, [el("span", { class: "ico", text: "🏷️" })]), el("div", null, [el("b", { class: "vs-mono", text: c.codice }), el("small", { text: "-" + c.percento + "% · " + pn + " · usato " + c.usi + (c.max_usi ? "/" + c.max_usi : "") + (c.attivo ? "" : " · disattivato") })]),
          el("div", { class: "vs-acts" }, c.attivo ? [el("button", { type: "button", class: "vs-mini red", text: "Disattiva", onclick: function () { V.api("/api/shop/codes/" + c.id, { method: "DELETE" }).then(function () { loadMine(); }); } })] : [])]));
      });
      var tot = { piattaforma: 0, pagato_onchain: 0, in_preparazione: 0 }; (j.totali || []).forEach(function (t) { tot[t.stato] = (tot[t.stato] || 0) + (t.n || 0); });
      var kv = $("#kv"); kv.textContent = "";
      [["Vendite", String(j.vendite.length)], ["Ricevuto on-chain", V.eur(tot.pagato_onchain)], ["Carta (in preparazione)", V.eur(tot.in_preparazione)]].forEach(function (x) { kv.appendChild(el("div", null, [el("b", { text: x[1] }), el("small", { text: x[0] })])); });
      $("#payNote").textContent = (ME.creator.ufficiale ? "Negozio ufficiale ZDOS1.3: le vendite con carta incassano direttamente su ZDOS1.3. " : "Con Solana Pay ricevi i pagamenti direttamente sul tuo wallet, al netto della commissione del " + String(CFG.fee_percento).replace(".", ",") + "% (attivazione in attesa di conferma). Pagamenti con carta ai creator: in preparazione con Stripe Connect. ") + "Niente promesse di guadagno: incassi solo quello che vendi.";
      var sl = $("#sList"); sl.textContent = "";
      j.vendite.forEach(function (s) { sl.appendChild(el("div", { class: "vs-item" }, [el("div", { class: "vs-cover" }, [el("span", { class: "ico", text: s.metodo === "solana" ? "◎" : s.metodo === "stripe" ? "💳" : "🎁" })]), el("div", null, [el("b", { text: s.titolo }), el("small", { text: (s.importo_cent ? V.eur(s.importo_cent) : "gratis") + " · " + new Date(s.pagato_il).toLocaleString("it-IT") + (s.pagamento ? " · " + s.pagamento.replace(/_/g, " ") : "") })]), el("span")])); });
      $("#sEmpty").hidden = j.vendite.length > 0;
    });
  }
  $("#cf").addEventListener("submit", function (e) {
    e.preventDefault();
    V.api("/api/shop/codes", { method: "POST", body: { codice: $("#cCode").value, percento: Number($("#cPct").value), max_usi: $("#cMax").value.trim() === "" ? null : Number($("#cMax").value), product_id: $("#cProd").value || null } }).then(function (j) { V.toast(j.ok ? "Codice creato" : j.errore); if (j.ok) { $("#cf").reset(); loadMine(); } });
  });
  document.addEventListener("zdos-firma-login", start);
  start();
})();
