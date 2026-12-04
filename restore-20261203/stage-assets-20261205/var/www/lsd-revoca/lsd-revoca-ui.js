/* L$D · revoca mint authority — interfaccia (Wallet Standard). © 2026 ZDOS1.3
   Rifiuta ogni wallet diverso da A4JY5…. Non firma né invia nulla da sola: serve il clic e la firma nel wallet. */
(function () {
  "use strict";
  var R = window.LSDRevoca, AUTH = R.AUTH;
  var $ = function (id) { return document.getElementById(id); };
  var wallets = [], current = null, account = null, mintState = null, busy = false;
  function short(a) { return a ? a.slice(0, 5) + "…" + a.slice(-4) : "—"; }
  function say(el, msg, cls) { el.textContent = msg; el.className = "fm-status" + (cls ? " " + cls : ""); }
  function link(sig) { return "https://solscan.io/tx/" + sig; }

  /* ---- registro Wallet Standard ---- */
  function usable(w) {
    var f = w.features || {};
    return !!(f["standard:connect"] && f["solana:signAndSendTransaction"]) &&
      ((w.chains || []).length === 0 || (w.chains || []).some(function (c) { return String(c).indexOf("solana:") === 0; }));
  }
  function register() {
    for (var i = 0; i < arguments.length; i++) if (arguments[i] && wallets.indexOf(arguments[i]) < 0 && usable(arguments[i])) wallets.push(arguments[i]);
    renderWallets();
  }
  var api = Object.freeze({ register: register });
  try { window.addEventListener("wallet-standard:register-wallet", function (ev) { try { ev.detail(api); } catch (e) {} }); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: api })); } catch (e) {}

  function renderWallets() {
    var box = $("walletList"); box.textContent = "";
    if (!wallets.length) { box.textContent = "Nessun wallet compatibile rilevato. Apri questa pagina nel browser di Phantom (o di un wallet Solana con Wallet Standard)."; return; }
    wallets.forEach(function (w) {
      var b = document.createElement("button"); b.type = "button"; b.className = "fm-wbtn"; b.textContent = "Collega " + w.name;
      b.addEventListener("click", function () { connect(w); }); box.appendChild(b);
    });
  }

  function refresh() {
    $("go").disabled = !(account && $("chk").checked && !busy && mintState && mintState.mintAuthority === AUTH);
  }

  function loadMint() {
    return R.readMint().then(function (m) {
      mintState = m;
      $("stAuth").innerHTML = m.mintAuthority ? '<b class="rv-bad">ATTIVA</b> · <span class="rv-mono">' + m.mintAuthority + "</span>" : '<b class="rv-ok">REVOCATA (nessuna)</b>';
      $("stSupply").textContent = m.supply.toLocaleString("it-IT") + " L$D";
      if (!m.mintAuthority) say($("status"), "La mint authority risulta già revocata: non c’è niente da firmare.", "rv-ok");
      else if (m.mintAuthority !== AUTH) say($("status"), "Attenzione: la mint authority attuale non è A4JY5…: la pagina non procede.", "fm-err");
      refresh(); return m;
    }).catch(function (e) { $("stAuth").textContent = "n/d (" + e.message + ")"; });
  }

  function connect(w) {
    say($("connStatus"), "Conferma il collegamento nel wallet…");
    return w.features["standard:connect"].connect().then(function (r) {
      var accs = (r && r.accounts && r.accounts.length ? r.accounts : w.accounts) || [];
      var ok = accs.filter(function (a) { return a.address === AUTH; })[0];
      if (!ok) {
        account = null; current = null; refresh();
        var d = w.features["standard:disconnect"]; if (d) { try { d.disconnect(); } catch (e) {} }
        say($("connStatus"), "Wallet rifiutato: collegato " + short(accs[0] && accs[0].address) + ", serve A4JY5…G9PJ. Cambia account in Phantom e riprova.", "fm-err");
        return;
      }
      current = w; account = ok; refresh();
      say($("connStatus"), "Collegato " + short(AUTH) + " ✓ (indirizzo verificato).", "fm-ok");
    }).catch(function (e) { say($("connStatus"), "Collegamento non riuscito: " + (e && e.message || e), "fm-err"); });
  }

  function confirmTx(sig) {
    var tries = 0;
    function poll() {
      return R.rpc("getSignatureStatuses", [[sig], { searchTransactionHistory: true }]).then(function (r) {
        var s = r && r.value && r.value[0];
        if (s && s.err) throw new Error("la transazione è fallita: " + JSON.stringify(s.err));
        if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return true;
        if (++tries > 30) return false;
        return new Promise(function (ok) { setTimeout(ok, 2000); }).then(poll);
      });
    }
    return poll();
  }
  function recheck(n) {
    return R.readMint().then(function (m) {
      if (!m.mintAuthority) { $("after").innerHTML = '<b class="rv-ok">nessuna (null) ✓ revoca confermata</b>'; $("stAuth").innerHTML = '<b class="rv-ok">REVOCATA (nessuna)</b>'; return; }
      if (n < 8) return new Promise(function (ok) { setTimeout(ok, 2500); }).then(function () { return recheck(n + 1); });
      $("after").innerHTML = '<b class="rv-bad">ancora ' + m.mintAuthority + "</b> (la rete potrebbe non aver ancora propagato: controlla su Solscan)";
    }).catch(function (e) { $("after").textContent = "n/d (" + e.message + ")"; });
  }

  function go() {
    if (busy || !account || !current || !$("chk").checked) return;
    busy = true; refresh(); var st = $("status");
    say(st, "Controllo lo stato attuale…");
    R.readMint().then(function (m) {
      mintState = m;
      if (m.mintAuthority !== AUTH) throw new Error(m.mintAuthority ? "la mint authority non è A4JY5…" : "mint authority già revocata");
      return R.rpc("getLatestBlockhash", [{ commitment: "confirmed" }]);
    }).then(function (b) {
      var tx = R.buildTx(b.value.blockhash), d = R.describe(tx);
      if (d.firme !== 1 || d.istruzioni !== 1 || d.programma !== R.TOKEN_PROGRAM || d.conti[0] !== R.MINT || d.conti[1] !== AUTH || d.datiHex !== "060000" || !d.fineMessaggio) throw new Error("controllo interno fallito: la transazione non corrisponde a quanto previsto");
      $("detail").textContent = JSON.stringify(d, null, 2);
      say(st, "Simulo la transazione sulla rete (non viene inviata)…");
      return R.simulate(tx).then(function (sim) {
        if (!sim || !sim.value || sim.value.err) throw new Error("simulazione fallita: " + JSON.stringify(sim && sim.value && sim.value.err));
        say(st, "Simulazione riuscita. Conferma nel wallet (ultima verifica: è irreversibile)…");
        var acc = account, chain = (acc.chains || []).filter(function (c) { return String(c).indexOf("mainnet") > -1; })[0] || "solana:mainnet";
        return current.features["solana:signAndSendTransaction"].signAndSendTransaction({ account: acc, transaction: tx, chain: chain });
      });
    }).then(function (out) {
      var o = Array.isArray(out) ? out[0] : out, sig = R.b58enc(o.signature);
      $("sig").textContent = sig; $("scan").href = link(sig); $("done").hidden = false;
      say(st, "Inviata. Attendo la conferma della rete…", "fm-ok");
      return confirmTx(sig).then(function (ok) {
        say(st, ok ? "Transazione confermata." : "Conferma non ancora visibile: controlla su Solscan.", ok ? "fm-ok" : "");
        return recheck(0);
      });
    }).catch(function (e) {
      say(st, "Non eseguita: " + (e && e.message || e), "fm-err");
    }).then(function () { busy = false; refresh(); });
  }

  $("chk").addEventListener("change", refresh);
  $("go").addEventListener("click", go);
  renderWallets(); loadMint();
})();
