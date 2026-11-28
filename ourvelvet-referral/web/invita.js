/* Card invito OurVelvet · gli SVG dei 4 personaggi sono gli stessi di ov-agents.js. © 2026 ZDOS1.3 */
(function () {
  "use strict";
  var SVG = {
    paddle: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="27" y="40" width="10" height="19" rx="4" fill="#be123c" stroke="#0f0409" stroke-width="3"/><rect x="17" y="8" width="30" height="35" rx="9" fill="#e11d5a" stroke="#0f0409" stroke-width="3"/><circle cx="27" cy="23" r="2.3" fill="#0f0409"/><circle cx="37" cy="23" r="2.3" fill="#0f0409"/><path d="M27 29 Q32 34 37 29" fill="none" stroke="#0f0409" stroke-width="2.5" stroke-linecap="round"/><circle cx="23" cy="27" r="2.2" fill="#ff9cc2"/><circle cx="41" cy="27" r="2.2" fill="#ff9cc2"/></svg>',
    wand: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="27" y="29" width="10" height="28" rx="5" fill="#f472b6" stroke="#0f0409" stroke-width="3"/><circle cx="32" cy="20" r="14" fill="#ff9cc2" stroke="#0f0409" stroke-width="3"/><circle cx="27" cy="18" r="2.2" fill="#0f0409"/><circle cx="37" cy="18" r="2.2" fill="#0f0409"/><path d="M28 24 Q32 28 36 24" fill="none" stroke="#0f0409" stroke-width="2.4" stroke-linecap="round"/><path d="M12 14 L8 11 M52 14 L56 11" stroke="#fde047" stroke-width="2.5" stroke-linecap="round"/></svg>',
    whip: '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="13" y="42" width="10" height="16" rx="4" transform="rotate(-25 18 50)" fill="#a855f7" stroke="#0f0409" stroke-width="3"/><path d="M21 43 C28 18, 48 10, 54 22 C58 31, 44 38, 36 31" fill="none" stroke="#e11d5a" stroke-width="4" stroke-linecap="round"/><circle cx="44" cy="21" r="9" fill="#fde047" stroke="#0f0409" stroke-width="2.6"/><circle cx="41" cy="20" r="1.8" fill="#0f0409"/><circle cx="47" cy="20" r="1.8" fill="#0f0409"/><path d="M41 24 Q44 27 47 24" fill="none" stroke="#0f0409" stroke-width="2" stroke-linecap="round"/></svg>',
    cuffs: '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M26 36 L38 30" stroke="#fde047" stroke-width="3.5" stroke-dasharray="3 2"/><circle cx="20" cy="39" r="12" fill="#fb923c" stroke="#0f0409" stroke-width="3"/><circle cx="20" cy="39" r="5" fill="#240c18" stroke="#0f0409" stroke-width="2.5"/><circle cx="44" cy="26" r="12" fill="#a855f7" stroke="#0f0409" stroke-width="3"/><circle cx="44" cy="26" r="5" fill="#240c18" stroke="#0f0409" stroke-width="2.5"/><circle cx="17" cy="32" r="1.5" fill="#0f0409"/><circle cx="23" cy="32" r="1.5" fill="#0f0409"/><circle cx="41" cy="19" r="1.5" fill="#0f0409"/><circle cx="47" cy="19" r="1.5" fill="#0f0409"/></svg>'
  };
  var NAMES = { paddle: "Mr. Paddle", wand: "Miss Wand", whip: "Lady Whip", cuffs: "Twin Cuffs" };
  var API = "/api/ov-referral/";
  var me = null, link = "";

  function $(id) { return document.getElementById(id); }
  function json(url, opts) {
    opts = opts || {};
    opts.credentials = "same-origin";
    opts.headers = opts.headers || {};
    return fetch(url, opts).then(function (r) { return r.json().catch(function () { return { ok: false, errore: "risposta non valida" }; }); });
  }
  function refFromUrl() {
    try { return (new URLSearchParams(location.search).get("ref") || "").trim().toUpperCase(); } catch (e) { return ""; }
  }
  function savePending(code) {
    try { if (code) localStorage.setItem("ov_ref", code); } catch (e) {}
  }
  function pending() {
    var u = refFromUrl();
    if (u) { savePending(u); return u; }
    try { return (localStorage.getItem("ov_ref") || "").trim().toUpperCase(); } catch (e) { return ""; }
  }
  function clearPending() { try { localStorage.removeItem("ov_ref"); } catch (e) {} }

  function banner(msg, cls) {
    var b = $("banner");
    if (!msg) { b.hidden = true; b.textContent = ""; return; }
    b.hidden = false;
    b.className = "inv-banner" + (cls ? " " + cls : "");
    b.textContent = msg;
  }

  function mountChars() {
    ["paddle", "wand", "whip", "cuffs"].forEach(function (id) {
      var el = $("ch-" + id);
      el.innerHTML = SVG[id] + "<b>" + NAMES[id] + "</b>";
    });
  }

  function showLogged(j) {
    me = j;
    link = j.link || ("https://ourvelvet.online/invita/?ref=" + j.codice);
    var code = $("code");
    code.textContent = j.codice;
    code.className = "inv-code";
    $("codeNote").textContent = "Condividi questo codice o il link. Punti merito, non token.";
    $("acts").hidden = false;
    $("loginBox").hidden = true;
    $("outBox").hidden = false;
    $("statsCard").hidden = false;
    $("kInv").textContent = j.invitati;
    $("kPts").textContent = j.punti;
    $("kToday").textContent = (j.oggi && j.oggi.invitati != null ? j.oggi.invitati : 0) + " / 10";
    var ul = $("recent");
    ul.textContent = "";
    (j.recenti || []).forEach(function (r) {
      var li = document.createElement("li");
      li.innerHTML = "<span>" + r.wallet + "</span><b>+" + r.pts + " pts</b>";
      ul.appendChild(li);
    });
    var qr = $("qr");
    qr.hidden = false;
    qr.innerHTML = "";
    var img = document.createElement("img");
    img.alt = "QR del link invito " + j.codice;
    img.src = API + "qr?code=" + encodeURIComponent(j.codice);
    qr.appendChild(img);
  }

  function showGuest() {
    me = null; link = "";
    $("code").textContent = "VELVET-••••";
    $("code").className = "inv-code ph";
    $("codeNote").textContent = "Accedi con la firma del wallet per vedere il tuo codice. La firma non muove fondi.";
    $("acts").hidden = true;
    $("qr").hidden = true;
    $("qr").textContent = "";
    $("loginBox").hidden = false;
    $("outBox").hidden = true;
    $("statsCard").hidden = true;
  }

  function applyRef(code) {
    if (!code) return Promise.resolve();
    return json(API + "claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code }) })
      .then(function (j) {
        if (j.ok) {
          clearPending();
          banner("Invito " + code + " associato. Chi ti ha invitato riceve 4 punti merito (non token).", "ok");
          if (j.codice || me) loadMe();
        } else if (j.codice === "auto") {
          clearPending();
          banner("Questo è il tuo codice: usalo per invitare altre persone, non te stesso.", "ko");
        } else if (j.codice === "già" || /già/.test(j.errore || "")) {
          clearPending();
          banner(j.errore || "Questo wallet ha già usato un codice.", "ko");
        } else if (j.codice === "login") {
          banner("Hai un invito " + code + ". Accedi con la firma del wallet per associarlo (una volta sola).", "");
        } else {
          banner(j.errore || "Invito non applicato.", "ko");
        }
      });
  }

  function loadMe() {
    return json(API + "me").then(function (j) {
      if (j && j.accesso && j.codice) showLogged(j);
      else showGuest();
      return j;
    }).catch(function () { showGuest(); return null; });
  }

  function copy(text, btn, ok) {
    function done() { if (btn) { var o = btn.textContent; btn.textContent = ok || "Copiato"; setTimeout(function () { btn.textContent = o; }, 1400); } }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(done).catch(function () { window.prompt("Copia:", text); });
    }
    window.prompt("Copia:", text);
  }

  function ready() {
    mountChars();
    var stage = document.querySelector(".inv-stage");
    if (stage) stage.removeAttribute("aria-hidden");
    document.querySelectorAll(".inv-char").forEach(function (el) { el.setAttribute("aria-hidden", "true"); });

    var pend = pending();
    if (pend) banner("Hai un invito " + pend + ". Accedi con la firma del wallet per associarlo (una volta sola).", "");

    loadMe().then(function (j) {
      if (j && j.accesso && pend) return applyRef(pend);
    });

    document.addEventListener("zdos-firma-login", function (ev) {
      if (ev.detail && ev.detail.error) return;
      loadMe().then(function (j) {
        if (j && j.accesso) applyRef(pending());
      });
    });

    $("bCopy").addEventListener("click", function () { if (me && me.codice) copy(me.codice, $("bCopy")); });
    $("bLink").addEventListener("click", function () { if (link) copy(link, $("bLink"), "Link copiato"); });
    $("bShare").addEventListener("click", function () {
      if (!link) return;
      var data = { title: "OurVelvet · il mio invito", text: "Entra su OurVelvet con il mio codice " + (me && me.codice) + ". Punti merito, non token.", url: link };
      if (navigator.share) navigator.share(data).catch(function () { copy(link, $("bShare")); });
      else copy(link, $("bShare"), "Link copiato");
    });
    $("bOut").addEventListener("click", function () {
      fetch("/api/firma/logout", { method: "POST", credentials: "same-origin" }).finally(function () { showGuest(); banner(""); });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
