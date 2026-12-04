/* L$D → fondo merito · UI. Simula prima, firma solo A4JY5, destinazione fissa. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var L = window.LSDT, U = window.LSDTUI, $ = U.$;
  var DEST = L.MERIT.toBase58(), lastSim = null, busy = false;
  function refresh() { $("go").disabled = !(U.state.account && $("chk").checked && lastSim && !busy && lastSim.amountStr === $("amt").value.trim()); }
  U.onChange(refresh); $("chk").addEventListener("change", refresh); $("amt").addEventListener("input", function () { lastSim = null; $("summary").hidden = true; refresh(); });

  function run(forSign) {
    var amt = L.toBase($("amt").value);
    if (!amt) return Promise.reject(new Error("importo non valido"));
    var dst = L.ata(L.MERIT);
    return Promise.all([L.tokenBalance(L.AUTH), L.solBalance(L.AUTH), L.accountExists(dst), L.tokenBalance(L.MERIT), L.rpc("getLatestBlockhash", [{ commitment: "confirmed" }]), L.rentFor(165)]).then(function (r) {
      var bal = r[0], sol = r[1], exists = r[2], fundBal = r[3], bh = r[4].value.blockhash, rent = r[5];
      if (amt > bal) throw new Error("importo superiore al saldo L$D di A4JY5 (" + U.n(L.fromBase(bal), 6) + ")");
      var b = L.buildMeritTransfer(DEST, amt, bh), d = L.describe(b.tx);
      if (d.pagatore !== U.AUTH || d.firmeRichieste !== 1 || d.istruzioni.length !== 2 || d.istruzioni[0].programma !== "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL" || d.istruzioni[1].programma !== "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" || d.istruzioni[1].conti[2] !== dst.toBase58())
        throw new Error("controllo interno fallito: la transazione non corrisponde a quanto previsto");
      $("detail").textContent = JSON.stringify(d, null, 2);
      return L.simulate(b.tx, [L.AUTH, L.ata(L.AUTH), dst]).then(function (sim) {
        if (!sim || !sim.value || sim.value.err) throw new Error("simulazione fallita: " + JSON.stringify(sim && sim.value && sim.value.err) + " " + ((sim && sim.value && sim.value.logs) || []).slice(-3).join(" | "));
        var acc = sim.value.accounts, solAfter = acc[0].lamports, after = Number(acc[1].data.parsed.info.tokenAmount.uiAmountString), fundAfter = Number(acc[2].data.parsed.info.tokenAmount.uiAmountString);
        var before = L.fromBase(bal), sup = L.SUPPLY;
        var s = "SIMULAZIONE RIUSCITA (" + new Date().toLocaleString("it-IT", { timeZone: "Europe/Rome" }) + " ora di Roma)\n" +
          "Da:            A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ\n" +
          "A:             Fondo merito GEntwhyRQASi5n9uWSqYhMRtePGoogDpsbuoZBwCECDd\n" +
          "Conto L$D:     " + dst.toBase58() + (exists ? " (esiste già)" : " (creato ora)") + "\n" +
          "Importo:       " + U.n(L.fromBase(amt), 6) + " L$D = " + U.n(L.fromBase(amt) / sup * 100, 4) + "% della supply\n" +
          "A4JY5 prima:   " + U.n(before, 6) + " L$D (" + U.n(before / sup * 100, 4) + "%)\n" +
          "A4JY5 dopo:    " + U.n(after, 6) + " L$D (" + U.n(after / sup * 100, 4) + "%)\n" +
          "Fondo dopo:    " + U.n(fundAfter, 6) + " L$D (" + U.n(fundAfter / sup * 100, 4) + "%) · prima " + U.n(L.fromBase(fundBal), 6) + "\n" +
          "Costo SOL:     " + U.n((sol - solAfter) / 1e9, 9) + " (rent conto " + (exists ? "0" : U.n(rent / 1e9, 9)) + " + commissione 0,000005)\n" +
          "SOL A4JY5:     " + U.n(sol / 1e9, 9) + " → " + U.n(solAfter / 1e9, 9) + "\n" +
          "Compute units: " + sim.value.unitsConsumed + "\n" +
          "Insider:       invariato (A4JY5 e fondo merito sono entrambi wallet di progetto dichiarati)";
        $("summary").textContent = s; $("summary").hidden = false;
        return { tx: b.tx, amountStr: $("amt").value.trim(), dst: dst };
      });
    });
  }
  $("sim").addEventListener("click", function () {
    U.say("simStatus", "Simulo sulla rete…"); lastSim = null; refresh();
    run().then(function (s) { lastSim = s; U.say("simStatus", "Simulazione riuscita. Controlla il riepilogo.", "fm-ok"); refresh(); })
      .catch(function (e) { U.say("simStatus", "Non simulata: " + (e.message || e), "fm-err"); });
  });
  $("go").addEventListener("click", function () {
    if (busy || !U.state.account || !$("chk").checked || !lastSim) return;
    busy = true; refresh(); U.say("status", "Rifaccio la simulazione con un blockhash nuovo…");
    run().then(function (s) {
      var w = U.state.wallet, f = w.features["solana:signAndSendTransaction"];
      if (!f) throw new Error("il wallet non supporta signAndSendTransaction");
      U.say("status", "Simulazione riuscita. Conferma nel wallet…");
      return f.signAndSendTransaction({ account: U.state.account, transaction: s.tx.serialize(), chain: U.chain() });
    }).then(function (out) {
      var o = Array.isArray(out) ? out[0] : out, sig = U.b58(o.signature);
      $("sig").textContent = sig; $("scan").href = "https://solscan.io/tx/" + sig; $("done").hidden = false;
      U.say("status", "Inviata. Attendo la conferma…", "fm-ok");
      return U.confirm(sig).then(function (ok) {
        U.say("status", ok ? "Transazione confermata." : "Conferma non ancora visibile: controlla su Solscan.", ok ? "fm-ok" : "");
        return L.tokenBalance(L.MERIT).then(function (b) { $("after").textContent = U.n(L.fromBase(b), 6) + " L$D"; });
      });
    }).catch(function (e) { U.say("status", "Non eseguita: " + (e && e.message || e), "fm-err"); })
      .then(function () { busy = false; lastSim = null; refresh(); });
  });
})();
