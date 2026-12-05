/* Velvet Star v2 · OurVelvet / ZDOS1.3. Dati solo dall'API /ai-directory/api (nessun dato di esempio). */
(function () {
  "use strict";
  var API = "/ai-directory/api";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var is18 = function () { try { return localStorage.getItem("ov_age18_v1") === "1" || sessionStorage.getItem("vh_18") === "1"; } catch (e) { return false; } };
  var CATS_DEF = ["Mistress", "Master", "Switch", "Fetish", "Latex", "Cosplay 18+", "Coppia", "LGBTQ+", "Creator AI (dichiarata)", "Voce & ASMR", "Fotografia"];
  var D = { ranking: [], emerging: [] }, CATS = [];

  function api(path, body) {
    return fetch(API + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: "Risposta non valida (" + r.status + ")." }; }); })
      .catch(function () { return { ok: false, error: "Server non raggiungibile. Riprova tra poco." }; });
  }
  function toast(t) { var e = $("vs-toast"); e.textContent = t || "Copiato"; e.classList.add("on"); setTimeout(function () { e.classList.remove("on"); }, 1600); }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).then(function () { toast("Copiato"); }, fallback);
    fallback();
    function fallback() { var t = document.createElement("textarea"); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); toast("Copiato"); } catch (e) { toast("Copia a mano"); } t.remove(); }
  }
  document.addEventListener("click", function (e) { var b = e.target.closest("[data-copy]"); if (b) copy($(b.getAttribute("data-copy")).textContent.trim()); });

  /* ---------- link e canali ---------- */
  function linkLabel(l) {
    if (/^discord:/.test(l)) return "Discord · " + l.slice(8);
    try { var u = new URL(l); var h = u.hostname.replace(/^www\./, ""); var p = u.pathname.replace(/\/+$/, ""); return h + (p && p !== "/" ? p : ""); } catch (e) { return l; }
  }
  function linkHref(l) { return /^discord:/.test(l) ? "" : l; }
  var modeTxt = { umano: "Risponde la creator", ai: "Persona AI dichiarata", ibrido: "Ibrido: AI dichiarata e creator" };

  /* ---------- classifica ---------- */
  function card(s, n) {
    var ini = esc((s.stage_name || "?").trim().charAt(0).toUpperCase());
    var bio = String(s.bio || "");
    return '<article class="star">' + (n ? '<span class="rank">#' + n + '</span>' : "") + '<div class="av">' + ini + '</div><div style="flex:1;min-width:0">' +
      '<div class="nm">' + esc(s.stage_name) + ' ' + (s.verified ? '<span class="chip ok">VERIFICATA</span>' : "") + (s.reply_mode !== "umano" ? ' <span class="chip" style="border-color:#6366f1;color:#c7d2fe">AI dichiarata</span>' : "") + '</div>' +
      '<div class="ct">' + (s.categories || []).map(esc).join(" · ") + '</div>' +
      (bio ? '<p class="bio">' + esc(bio.slice(0, 150)) + (bio.length > 150 ? "…" : "") + '</p>' : "") +
      '<div class="row"><button class="btn sm ghost" data-like="' + esc(s.id) + '">♥ ' + (s.likes | 0) + '</button><button class="btn sm" data-open="' + esc(s.id) + '">Profilo</button></div></div></article>';
  }
  function loadStars() {
    api("/stars").then(function (r) {
      if (!r.ok) { $("vs-rank").innerHTML = '<div class="empty">Classifica non disponibile al momento: ' + esc(r.error) + '</div>'; return; }
      D = r; if (r.categories && r.categories.length) CATS_DEF = r.categories; renderCats();
      $("vs-total").textContent = "Star approvate: " + r.total;
      $("vs-rank").innerHTML = r.ranking.length ? r.ranking.map(function (s, i) { return card(s, i + 1); }).join("") :
        '<div class="empty" style="grid-column:1/-1"><b>Nessuna Velvet Star ancora</b>Le prime arriveranno dalle candidature verificate. Qui non mettiamo profili di esempio.<div class="cta"><a class="btn sm" href="#candidati">Candidati per prima</a></div></div>';
      if (r.emerging && r.emerging.length && r.ranking.length > 3) { $("vs-emerg-wrap").style.display = ""; $("vs-emerg").innerHTML = r.emerging.map(function (s) { return card(s); }).join(""); }
    });
  }
  function openStar(id) {
    var s = (D.ranking || []).filter(function (x) { return x.id === id; })[0]; if (!s) return;
    var links = (s.links || []).map(function (l) { var h = linkHref(l); return h ? '<a href="' + esc(h) + '" target="_blank" rel="noopener nofollow"><span>' + esc(linkLabel(l)) + '</span><span>↗</span></a>' : '<a><span>' + esc(linkLabel(l)) + '</span><span></span></a>'; }).join("");
    $("vs-mbox").innerHTML = '<div class="row" style="justify-content:space-between"><div class="row"><div class="av">' + esc((s.stage_name || "?").charAt(0).toUpperCase()) + '</div><div><div class="nm cz" style="font-size:18px;color:#fff">' + esc(s.stage_name) + '</div><div class="muted small">' + (s.categories || []).map(esc).join(" · ") + '</div></div></div><button class="btn sm ghost" data-close>✕</button></div>' +
      '<div class="row" style="margin:10px 0">' + (s.verified ? '<span class="chip ok">VERIFICATA dallo staff</span>' : '<span class="chip off">Non ancora verificata</span>') + '<span class="chip">' + esc(modeTxt[s.reply_mode] || s.reply_mode) + '</span></div>' +
      (s.bio ? '<p>' + esc(s.bio) + '</p>' : "") + (s.persona && s.reply_mode !== "umano" ? '<p class="muted small">Tono della persona AI: ' + esc(s.persona) + '</p>' : "") +
      '<p class="muted small">Su OurVelvet dal ' + esc(String(s.since || "").slice(0, 10)) + ' · ♥ ' + (s.likes | 0) + ' (' + (s.likes_7d | 0) + ' questa settimana)</p>' +
      '<h3 style="margin-top:12px">Canali ufficiali</h3><div class="links">' + links + '</div>' +
      (s.fan_link ? '<h3 style="margin-top:12px">Sito della creator</h3><p class="muted small">Link in uscita: i contenuti stanno su ' + esc(s.fan_label || "quel sito") + ', non su OurVelvet.</p><div class="links"><a href="' + esc(s.fan_link) + '" target="_blank" rel="noopener nofollow"><span>' + esc(s.fan_label || "Profilo") + '</span><span>↗</span></a></div>' : "") +
      (s.wallet ? '<h3 style="margin-top:12px">Supporto in VELVET</h3><p class="muted small">Invio volontario dal tuo wallet. Nessun rendimento, nessun obbligo. Controlla sempre l\'indirizzo.</p><div class="tok"><code id="vs-mw">' + esc(s.wallet) + '</code></div><div class="row" style="margin-top:6px"><button class="btn sm" data-copy="vs-mw">Copia indirizzo</button></div>' : "") +
      '<div class="row" style="margin-top:14px"><button class="btn" data-like="' + esc(s.id) + '">♥ Mi piace</button><button class="btn ghost" data-close>Chiudi</button></div>';
    $("vs-modal").classList.add("open");
  }
  document.addEventListener("click", function (e) {
    var b;
    if ((b = e.target.closest("[data-open]"))) openStar(b.getAttribute("data-open"));
    if ((b = e.target.closest("[data-like]"))) {
      api("/stars/like", { id: b.getAttribute("data-like"), adult: is18() }).then(function (r) {
        if (!r.ok) return toast(r.error); toast(r.liked ? "Like aggiunto" : "Like tolto"); $("vs-modal").classList.remove("open"); loadStars();
      });
    }
    if (e.target.closest("[data-close]") || e.target === $("vs-modal")) $("vs-modal").classList.remove("open");
  });

  /* ---------- form a step ---------- */
  var step = 0, sets = document.querySelectorAll(".fs"), marks = document.querySelectorAll(".stepper span");
  function show(n) {
    step = n; sets.forEach(function (f, i) { f.classList.toggle("on", i === n); });
    marks.forEach(function (m, i) { m.classList.toggle("on", i === n); m.classList.toggle("done", i < n); });
    var top = $("candidati").getBoundingClientRect().top + scrollY - 60; if (scrollY > top) scrollTo({ top: top, behavior: "smooth" });
  }
  function renderCats() {
    $("vs-cats").innerHTML = CATS_DEF.map(function (c) { return '<button type="button" data-cat="' + esc(c) + '" class="' + (CATS.indexOf(c) >= 0 ? "on" : "") + '">' + esc(c) + '</button>'; }).join("");
  }
  $("vs-cats").addEventListener("click", function (e) {
    var b = e.target.closest("[data-cat]"); if (!b) return; var c = b.getAttribute("data-cat"), i = CATS.indexOf(c);
    if (i >= 0) CATS.splice(i, 1); else if (CATS.length < 4) CATS.push(c); else toast("Massimo 4 categorie");
    renderCats();
  });
  $("vs-bio").addEventListener("input", function () { $("vs-bio-n").textContent = this.value.length + "/400"; });
  $("vs-mode").addEventListener("change", function () { $("f-persona").style.display = this.value === "umano" ? "none" : ""; });

  function setMsg(label, ok, text) {
    label.classList.toggle("bad", ok === false); label.classList.toggle("good", ok === true && !!text);
    var m = label.querySelector(".msg"); if (m) { m.className = "msg " + (ok === false ? "err" : "ok"); m.textContent = text || ""; }
    return ok !== false;
  }
  var RX = {
    x: /^@?([A-Za-z0-9_]{1,15})$/, tg: /^@?([A-Za-z0-9_]{5,32})$/, dc: /^@?([a-z0-9_.]{2,32})$/i
  };
  function stripHost(v, hosts) { v = v.trim(); hosts.forEach(function (h) { v = v.replace(new RegExp("^(https?:\\/\\/)?(www\\.)?" + h.replace(".", "\\.") + "\\/", "i"), ""); }); return v.replace(/\/+$/, "").replace(/\?.*$/, ""); }
  function channels(final) {
    var out = [], ok = true;
    var x = stripHost($("vs-x").value, ["x.com", "twitter.com"]), tg = stripHost($("vs-tg").value, ["t.me", "telegram.me"]), dc = $("vs-dc").value.trim();
    var web = $("vs-web").value.trim(), fan = $("vs-fan").value.trim();
    var L = function (k) { return document.querySelector('[data-ch="' + k + '"]'); };
    if (x) { var m = x.match(RX.x); ok = setMsg(L("x"), !!m, m ? "→ x.com/" + m[1] : "Handle X: lettere, numeri e _ (max 15).") && ok; if (m) out.push("https://x.com/" + m[1]); } else setMsg(L("x"), null, "");
    if (tg) { var t = tg.match(RX.tg); ok = setMsg(L("tg"), !!t, t ? "→ t.me/" + t[1] : "Nome Telegram: 5-32 caratteri, lettere, numeri e _.") && ok; if (t) out.push("https://t.me/" + t[1]); } else setMsg(L("tg"), null, "");
    if (dc) { var d = dc.match(RX.dc); ok = setMsg(L("dc"), !!d, d ? "→ Discord: " + d[1].toLowerCase() : "Nome utente Discord: 2-32 caratteri, lettere minuscole, numeri, _ e punto.") && ok; if (d) out.push("discord:" + d[1].toLowerCase()); } else setMsg(L("dc"), null, "");
    if (web) { var w = /^https:\/\/[^\s/]+\.[^\s]+$/i.test(web) || /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(web); if (w && !/^https:/i.test(web)) web = "https://" + web.replace(/^http:\/\//i, ""); ok = setMsg(L("web"), w, w ? "" : "Inserisci un indirizzo completo, es. https://instagram.com/nome") && ok; if (w) out.push(web); } else setMsg(L("web"), null, "");
    if (fan) { var f = /^https:\/\/(www\.)?(onlyfans|fansly)\.com\/[^\s/?#]+/i.test(fan); ok = setMsg(L("fan"), f, f ? "" : "Solo https://onlyfans.com/nome o https://fansly.com/nome (il tuo profilo, non la home).") && ok; } else setMsg(L("fan"), null, "");
    var e = $("vs-ch-err");
    if (final && ok && !out.length) { e.textContent = "Indica almeno un canale tuo (X, Telegram o un sito): serve per verificare che il profilo sia davvero tuo."; e.style.display = "block"; ok = false; }
    else e.style.display = "none";
    return { ok: ok, links: out };
  }
  ["vs-x", "vs-tg", "vs-dc", "vs-web", "vs-fan"].forEach(function (i) { $(i).addEventListener("blur", function () { channels(false); }); });
  function walletOk() {
    var w = $("vs-wallet").value.trim(), l = $("f-wallet");
    if (!w) return setMsg(l, null, "");
    var ok = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(w);
    return setMsg(l, ok, ok ? "Formato valido." : "Non sembra un indirizzo Solana (32-44 caratteri, senza 0, O, I, l). Puoi lasciarlo vuoto.");
  }
  $("vs-wallet").addEventListener("blur", walletOk);
  function validate(n) {
    if (n === 0) { var nm = $("vs-name").value.trim(); return setMsg($("f-name"), nm.length >= 2, nm.length >= 2 ? "" : "Scrivi il nome d'arte (almeno 2 caratteri)."); }
    if (n === 1) return channels(true).ok;
    return true;
  }
  document.querySelectorAll("[data-next]").forEach(function (b) { b.addEventListener("click", function () { if (validate(step)) show(step + 1); }); });
  document.querySelectorAll("[data-prev]").forEach(function (b) { b.addEventListener("click", function () { show(step - 1); }); });

  var last = null;
  $("vs-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("vs-err"); err.style.display = "none";
    if (!validate(0)) return show(0);
    var ch = channels(true); if (!ch.ok) return show(1);
    if (!walletOk()) return;
    var d = { stage_name: $("vs-name").value.trim(), bio: $("vs-bio").value.trim(), categories: CATS.slice(), reply_mode: $("vs-mode").value,
      persona: $("vs-mode").value === "umano" ? "" : $("vs-persona").value.trim(), links: ch.links, fan_link: $("vs-fan").value.trim(),
      contact: $("vs-contact").value.trim(), wallet: $("vs-wallet").value.trim() };
    var miss = 0; document.querySelectorAll(".vs-ck").forEach(function (c) { d[c.getAttribute("data-k")] = c.checked; if (!c.checked) miss++; });
    if (miss) { err.textContent = "Mancano " + miss + " conferme: sono tutte obbligatorie."; err.style.display = "block"; return; }
    var btn = $("vs-send"); btn.disabled = true; btn.textContent = "Invio…";
    api("/stars/claim", d).then(function (r) {
      btn.disabled = false; btn.textContent = "Invia candidatura";
      if (!r.ok) {
        err.textContent = r.error || "Errore."; err.style.display = "block";
        if (r.field === "stage_name") show(0); else if (r.field === "links") { show(1); var ce = $("vs-ch-err"); ce.textContent = r.error; ce.style.display = "block"; }
        return;
      }
      last = { code: r.verify_code, token: r.delete_token, links: r.links || ch.links, name: d.stage_name };
      try { localStorage.setItem("ov_star_code", r.verify_code); } catch (x) {}
      $("vs-code").textContent = r.verify_code; $("vs-tok").textContent = r.delete_token;
      $("vs-where").innerHTML = last.links.map(function (l) { return "<b>" + esc(linkLabel(l)) + "</b>"; }).join(", ");
      $("vs-form").style.display = "none"; $("vs-result").classList.add("on"); $("vs-status-code").value = r.verify_code;
      $("vs-result").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  $("vs-dl").addEventListener("click", function () {
    if (!last) return;
    var txt = "OurVelvet · Velvet Star · ricevuta candidatura\n\nNome d'arte: " + last.name + "\nCodice di verifica: " + last.code +
      "\nToken di cancellazione: " + last.token + "\nData: " + new Date().toLocaleString("it-IT") +
      "\n\n1) Pubblica il codice nella bio di: " + last.links.map(linkLabel).join(", ") +
      "\n2) Stato: https://velvet.x-zdos.it/velvet-star/#stato\n3) Per cancellare il profilo usa il token nella stessa pagina.\n\nNon condividere il token: chi lo ha può cancellare il profilo.\n";
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" })); a.download = "velvet-star-" + last.code + ".txt"; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });
  $("vs-again").addEventListener("click", function () { if (!confirm("Hai salvato codice e token? Non li vedrai più.")) return; location.hash = "candidati"; location.reload(); });

  /* ---------- stato e cancellazione ---------- */
  var ST = {
    pending: ['warn', 'In attesa di verifica', 'Pubblica il codice nella bio di uno dei canali indicati. Lo staff lo controlla a mano.'],
    approved: ['ok', 'Approvata', 'Il profilo è pubblico nella classifica. Ora puoi togliere il codice dalla bio.'],
    rejected: ['err', 'Non approvata', 'Non siamo riusciti a verificare il profilo. Puoi cancellare la richiesta e inviarne una nuova con un canale dove il codice sia visibile, oppure scrivere allo staff su X @ZDOS_Core.']
  };
  $("vs-status-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var c = $("vs-status-code").value.trim().toUpperCase().replace(/^OV(?!-)/, "OV-"); $("vs-status-code").value = c;
    var out = $("vs-status-out"); out.innerHTML = '<span class="muted">Controllo…</span>';
    api("/stars/status?code=" + encodeURIComponent(c)).then(function (r) {
      if (!r.ok) { out.innerHTML = '<span class="chip err">' + esc(r.error) + '</span>'; return; }
      var s = ST[r.status] || ['off', r.status, ''];
      out.innerHTML = '<div class="row"><span class="chip ' + s[0] + '">' + esc(s[1]) + '</span>' + (r.verified ? '<span class="chip ok">VERIFICATA</span>' : "") + '<span class="muted small">' + esc(r.code) + ' · inviata il ' + esc(r.created) + (r.approved ? ' · approvata il ' + esc(r.approved) : "") + '</span></div><p class="muted" style="margin:8px 0 0">' + esc(s[2]) + '</p>';
    });
  });
  $("vs-del-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = $("vs-del-tok").value.trim(); if (!t) return;
    if (!confirm("Cancellare definitivamente profilo e like? Non si può annullare.")) return;
    api("/stars/delete", { delete_token: t }).then(function (r) {
      $("vs-del-out").innerHTML = r.ok ? '<span class="chip ok">' + esc(r.note) + '</span>' : '<span class="chip err">' + esc(r.error) + '</span>';
      if (r.ok) { $("vs-del-tok").value = ""; loadStars(); }
    });
  });

  try { var sc = localStorage.getItem("ov_star_code"); if (sc) $("vs-status-code").value = sc; } catch (e) {}
  renderCats(); loadStars();
})();
