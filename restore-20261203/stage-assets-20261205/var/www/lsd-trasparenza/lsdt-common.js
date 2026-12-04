/* L$D trasparenza · wallet (Wallet Standard) e utilita comuni. Accetta SOLO A4JY5…G9PJ. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var AUTH = "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ";
  var wallets = [], state = { wallet: null, account: null }, listeners = [];
  function $(id) { return document.getElementById(id); }
  function short(a) { return a ? a.slice(0, 5) + "…" + a.slice(-4) : "—"; }
  function say(el, msg, cls) { if (typeof el === "string") el = $(el); el.textContent = msg; el.className = "fm-status" + (cls ? " " + cls : ""); }
  function n(v, d) { return Number(v).toLocaleString("it-IT", { maximumFractionDigits: d == null ? 2 : d }); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function usable(w) {
    var f = w.features || {};
    return !!f["standard:connect"] && ((w.chains || []).length === 0 || (w.chains || []).some(function (c) { return String(c).indexOf("solana:") === 0; }));
  }
  function register() { for (var i = 0; i < arguments.length; i++) if (arguments[i] && wallets.indexOf(arguments[i]) < 0 && usable(arguments[i])) wallets.push(arguments[i]); render(); }
  var api = Object.freeze({ register: register });
  try { window.addEventListener("wallet-standard:register-wallet", function (ev) { try { ev.detail(api); } catch (e) {} }); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: api })); } catch (e) {}
  function render() {
    var box = $("walletList"); if (!box) return; box.textContent = "";
    if (!wallets.length) { box.textContent = "Nessun wallet compatibile rilevato. Apri questa pagina nel browser di Phantom."; return; }
    wallets.forEach(function (w) { var b = document.createElement("button"); b.type = "button"; b.className = "fm-wbtn"; b.textContent = "Collega " + w.name; b.addEventListener("click", function () { connect(w); }); box.appendChild(b); });
  }
  function connect(w) {
    say("connStatus", "Conferma il collegamento nel wallet…");
    return w.features["standard:connect"].connect().then(function (r) {
      var accs = (r && r.accounts && r.accounts.length ? r.accounts : w.accounts) || [];
      var ok = accs.filter(function (a) { return a.address === AUTH; })[0];
      if (!ok) {
        state.wallet = null; state.account = null;
        var d = w.features["standard:disconnect"]; if (d) { try { d.disconnect(); } catch (e) {} }
        say("connStatus", "Wallet rifiutato: collegato " + short(accs[0] && accs[0].address) + ", serve A4JY5…G9PJ.", "fm-err");
      } else { state.wallet = w; state.account = ok; say("connStatus", "Collegato " + short(AUTH) + " ✓ (indirizzo verificato).", "fm-ok"); }
      listeners.forEach(function (f) { f(); });
    }).catch(function (e) { say("connStatus", "Collegamento non riuscito: " + (e && e.message || e), "fm-err"); });
  }
  function chain() { var c = (state.account.chains || []).filter(function (x) { return String(x).indexOf("mainnet") > -1; })[0]; return c || "solana:mainnet"; }
  function confirm(sig) {
    var tries = 0;
    function poll() {
      return LSDT.rpc("getSignatureStatuses", [[sig], { searchTransactionHistory: true }]).then(function (r) {
        var s = r && r.value && r.value[0];
        if (s && s.err) throw new Error("la transazione è fallita: " + JSON.stringify(s.err));
        if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return true;
        if (++tries > 30) return false;
        return new Promise(function (ok) { setTimeout(ok, 2000); }).then(poll);
      });
    }
    return poll();
  }
  var A = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function b58(u8) { var d = [], s = "", i, j, c; for (i = 0; i < u8.length; i++) { c = u8[i]; for (j = 0; j < d.length; j++) { c += d[j] << 8; d[j] = c % 58; c = (c / 58) | 0; } while (c) { d.push(c % 58); c = (c / 58) | 0; } } for (i = 0; u8[i] === 0 && i < u8.length - 1; i++) s += "1"; for (i = d.length - 1; i >= 0; i--) s += A[d[i]]; return s; }
  window.LSDTUI = { AUTH: AUTH, $: $, short: short, say: say, n: n, esc: esc, state: state, onChange: function (f) { listeners.push(f); }, chain: chain, confirm: confirm, b58: b58, render: render };
  document.addEventListener("DOMContentLoaded", render);
})();
