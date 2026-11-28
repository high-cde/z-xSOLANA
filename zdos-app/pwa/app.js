/* ZDOS app · Dom-Coin ¥L$D · © 2026 ZDOS1.3 (P.IVA 11040550961)
   PWA leggera per Trusted Web Activity. Nessuna chiave privata, nessuna firma, nessun mining sul dispositivo. */
(function () {
  "use strict";
  var VERSION = "1.0.0";
  var LSD_MINT = "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP";
  var RPC = "/rpc";
  var AV = {"zdos": "<svg viewBox=\"0 0 64 64\"><line x1=\"32\" y1=\"4\" x2=\"32\" y2=\"11\" stroke=\"#f5c36c\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><circle cx=\"32\" cy=\"4\" r=\"2.6\" fill=\"#fb7185\"/><rect x=\"13\" y=\"11\" width=\"38\" height=\"27\" rx=\"10\" fill=\"#2a0c1a\" stroke=\"#f5c36c\" stroke-width=\"2.6\"/><rect x=\"18\" y=\"18\" width=\"28\" height=\"11\" rx=\"5.5\" fill=\"#12050c\"/><circle cx=\"26\" cy=\"23.5\" r=\"3\" fill=\"#67e8f9\"/><circle cx=\"38\" cy=\"23.5\" r=\"3\" fill=\"#67e8f9\"/><rect x=\"18\" y=\"40\" width=\"28\" height=\"20\" rx=\"8\" fill=\"#2a0c1a\" stroke=\"#f5c36c\" stroke-width=\"2.4\"/><circle cx=\"32\" cy=\"50\" r=\"6.5\" fill=\"#f5c36c\"/><path d=\"M29 47h6l-6 6h6\" fill=\"none\" stroke=\"#2a0c1a\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>", "ov": "<svg viewBox=\"0 0 64 64\"><defs><radialGradient id=\"ovaOrb\" cx=\".32\" cy=\".28\" r=\".85\"><stop offset=\"0\" stop-color=\"#fb7185\"/><stop offset=\".62\" stop-color=\"#be123c\"/><stop offset=\"1\" stop-color=\"#4c0519\"/></radialGradient></defs><circle cx=\"32\" cy=\"25\" r=\"19\" fill=\"url(#ovaOrb)\" stroke=\"#f5c36c\" stroke-width=\"2\"/><rect x=\"19\" y=\"19\" width=\"26\" height=\"10\" rx=\"5\" fill=\"#1a0610\"/><circle cx=\"26\" cy=\"24\" r=\"2.6\" fill=\"#fda4af\"/><circle cx=\"38\" cy=\"24\" r=\"2.6\" fill=\"#fda4af\"/><circle cx=\"51\" cy=\"12\" r=\"3.2\" fill=\"#fb7185\"/><path d=\"M22 46 Q32 54 42 46 L40 60 H24 Z\" fill=\"#9f1239\" stroke=\"#f5c36c\" stroke-width=\"2\"/><path d=\"M32 50.5c-1.6-1.6-4-.2-2.6 1.8L32 55l2.6-2.7c1.4-2-1-3.4-2.6-1.8z\" fill=\"#f5c36c\"/></svg>", "paddle": "<svg viewBox=\"0 0 64 64\"><rect x=\"27\" y=\"40\" width=\"10\" height=\"19\" rx=\"4\" fill=\"#be123c\" stroke=\"#0f0409\" stroke-width=\"3\"/><rect x=\"17\" y=\"8\" width=\"30\" height=\"35\" rx=\"9\" fill=\"#e11d5a\" stroke=\"#0f0409\" stroke-width=\"3\"/><circle cx=\"27\" cy=\"23\" r=\"2.3\" fill=\"#0f0409\"/><circle cx=\"37\" cy=\"23\" r=\"2.3\" fill=\"#0f0409\"/><path d=\"M27 29 Q32 34 37 29\" fill=\"none\" stroke=\"#0f0409\" stroke-width=\"2.5\" stroke-linecap=\"round\"/><circle cx=\"23\" cy=\"27\" r=\"2.2\" fill=\"#ff9cc2\"/><circle cx=\"41\" cy=\"27\" r=\"2.2\" fill=\"#ff9cc2\"/></svg>", "wand": "<svg viewBox=\"0 0 64 64\"><rect x=\"27\" y=\"29\" width=\"10\" height=\"28\" rx=\"5\" fill=\"#f472b6\" stroke=\"#0f0409\" stroke-width=\"3\"/><circle cx=\"32\" cy=\"20\" r=\"14\" fill=\"#ff9cc2\" stroke=\"#0f0409\" stroke-width=\"3\"/><circle cx=\"27\" cy=\"18\" r=\"2.2\" fill=\"#0f0409\"/><circle cx=\"37\" cy=\"18\" r=\"2.2\" fill=\"#0f0409\"/><path d=\"M28 24 Q32 28 36 24\" fill=\"none\" stroke=\"#0f0409\" stroke-width=\"2.4\" stroke-linecap=\"round\"/><path d=\"M12 14 L8 11 M52 14 L56 11\" stroke=\"#fde047\" stroke-width=\"2.5\" stroke-linecap=\"round\"/></svg>", "whip": "<svg viewBox=\"0 0 64 64\"><rect x=\"13\" y=\"42\" width=\"10\" height=\"16\" rx=\"4\" transform=\"rotate(-25 18 50)\" fill=\"#a855f7\" stroke=\"#0f0409\" stroke-width=\"3\"/><path d=\"M21 43 C28 18, 48 10, 54 22 C58 31, 44 38, 36 31\" fill=\"none\" stroke=\"#e11d5a\" stroke-width=\"4\" stroke-linecap=\"round\"/><circle cx=\"44\" cy=\"21\" r=\"9\" fill=\"#fde047\" stroke=\"#0f0409\" stroke-width=\"2.6\"/><circle cx=\"41\" cy=\"20\" r=\"1.8\" fill=\"#0f0409\"/><circle cx=\"47\" cy=\"20\" r=\"1.8\" fill=\"#0f0409\"/><path d=\"M41 24 Q44 27 47 24\" fill=\"none\" stroke=\"#0f0409\" stroke-width=\"2\" stroke-linecap=\"round\"/></svg>", "cuffs": "<svg viewBox=\"0 0 64 64\"><path d=\"M26 36 L38 30\" stroke=\"#fde047\" stroke-width=\"3.5\" stroke-dasharray=\"3 2\"/><circle cx=\"20\" cy=\"39\" r=\"12\" fill=\"#fb923c\" stroke=\"#0f0409\" stroke-width=\"3\"/><circle cx=\"20\" cy=\"39\" r=\"5\" fill=\"#240c18\" stroke=\"#0f0409\" stroke-width=\"2.5\"/><circle cx=\"44\" cy=\"26\" r=\"12\" fill=\"#a855f7\" stroke=\"#0f0409\" stroke-width=\"3\"/><circle cx=\"44\" cy=\"26\" r=\"5\" fill=\"#240c18\" stroke=\"#0f0409\" stroke-width=\"2.5\"/><circle cx=\"17\" cy=\"32\" r=\"1.5\" fill=\"#0f0409\"/><circle cx=\"23\" cy=\"32\" r=\"1.5\" fill=\"#0f0409\"/><circle cx=\"41\" cy=\"19\" r=\"1.5\" fill=\"#0f0409\"/><circle cx=\"47\" cy=\"19\" r=\"1.5\" fill=\"#0f0409\"/></svg>"};
  var CH = {
    zdos: { name: "Robottino ZDOS", role: "Guida di ZDOS", hi: "Bip! Ti porto dove serve: Pay, gioco, BONK o swap." },
    ov: { name: "Robottino OV", role: "Anima della community", hi: "Ciao! Qui si gioca per i punti merito, non per soldi." },
    paddle: { name: "Mr. Paddle", role: "Guardiano del saldo", hi: "Controllo il tuo saldo in sola lettura: nessuna firma." },
    wand: { name: "Miss Wand", role: "Sentinella della rete", hi: "Tengo d'occhio la rete Solana per te." },
    whip: { name: "Lady Whip", role: "Cassiera del wallet", hi: "Le chiavi restano in Phantom. Sempre." },
    cuffs: { name: "Twin Cuffs", role: "Notaio delle firme", hi: "Noi due ricordiamo: firma solo ciò che capisci." }
  };
  var cfg = { mascotte4: true, pagamentiAttivi: false, play: { abbonamentiDigitaliLink: false, serviziSocialLink: true }, piani: null };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(t) { var el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(function () { el.classList.remove("on"); }, 2600); }
  function fmt(n, d) { return Number(n).toLocaleString("it-IT", { maximumFractionDigits: d == null ? 2 : d }); }
  function short(a) { return a ? a.slice(0, 4) + "…" + a.slice(-4) : ""; }
  function getJSON(url, opt) { return fetch(url, Object.assign({ cache: "no-store" }, opt || {})).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); }

  /* ---------- modalità Play (TWA) ---------- */
  var qs = new URLSearchParams(location.search);
  if (qs.get("src") === "play" || /^android-app:\/\//.test(document.referrer)) { try { localStorage.setItem("zdosMode", "play"); } catch (e) {} }
  var PLAY = false; try { PLAY = localStorage.getItem("zdosMode") === "play"; } catch (e) {}

  /* ---------- base58 ---------- */
  var B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function b58enc(bytes) {
    var digits = [0], i, j, carry;
    for (i = 0; i < bytes.length; i++) { carry = bytes[i]; for (j = 0; j < digits.length; j++) { carry += digits[j] << 8; digits[j] = carry % 58; carry = (carry / 58) | 0; } while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; } }
    var out = ""; for (i = 0; i < bytes.length && bytes[i] === 0; i++) out += "1";
    for (i = digits.length - 1; i >= 0; i--) out += B58[digits[i]]; return out;
  }
  function b58dec(str) {
    var bytes = [0], i, j, carry, v;
    for (i = 0; i < str.length; i++) { v = B58.indexOf(str[i]); if (v < 0) throw new Error("base58"); carry = v; for (j = 0; j < bytes.length; j++) { carry += bytes[j] * 58; bytes[j] = carry & 255; carry >>= 8; } while (carry) { bytes.push(carry & 255); carry >>= 8; } }
    for (i = 0; i < str.length && str[i] === "1"; i++) bytes.push(0);
    return new Uint8Array(bytes.reverse());
  }
  function isAddr(a) { try { return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && b58dec(a).length === 32; } catch (e) { return false; } }

  /* ---------- personaggi ---------- */
  function ids() { return cfg.mascotte4 ? ["zdos", "ov", "paddle", "wand", "whip", "cuffs"] : ["zdos", "ov"]; }
  function renderStage(box, withHint) {
    if (!box) return; box.innerHTML = "";
    ids().forEach(function (id) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ch"; b.dataset.id = id;
      b.innerHTML = '<span class="av">' + AV[id] + "</span><b>" + esc(CH[id].name) + "</b><small>" + esc(CH[id].role) + "</small>";
      b.onclick = function () { wave(b); if (withHint) hint(CH[id].name + ": «" + CH[id].hi + "»"); else toast(CH[id].hi); };
      b.firstChild.style.animationDelay = (Math.random() * 2).toFixed(2) + "s";
      box.appendChild(b);
    });
    if (!cfg.mascotte4) box.style.gridTemplateColumns = "repeat(2,1fr)";
  }
  function wave(el) { el.classList.remove("wave"); void el.offsetWidth; el.classList.add("wave", "glow"); setTimeout(function () { el.classList.remove("glow"); }, 1800); }
  function hint(t) { var h = $("#stageHint"); h.style.opacity = 0; setTimeout(function () { h.textContent = t; h.style.opacity = 1; }, 200); }
  var MEET = ["si salutano", "si danno il cinque", "si fanno l'occhiolino", "si passano una moneta L$D", "brindano ai punti merito"];
  function meetLoop() {
    var els = $$("#stage .ch"); if (els.length < 2 || document.hidden || location.hash.replace("#", "") && location.hash !== "#home") return;
    var a = Math.floor(Math.random() * els.length), b = (a + 1 + Math.floor(Math.random() * (els.length - 1))) % els.length;
    wave(els[a]); setTimeout(function () { wave(els[b]); }, 450);
    hint(CH[els[a].dataset.id].name + " e " + CH[els[b].dataset.id].name + " " + MEET[Math.floor(Math.random() * MEET.length)] + ".");
  }

  /* ---------- stelle ---------- */
  function stars() {
    var c = $("#stars"), x = c.getContext("2d"), S = [], dpr = Math.min(2, window.devicePixelRatio || 1);
    var COL = ["#fde68a", "#ff6ba9", "#22d3ee", "#a855f7", "#fb923c", "#fff5f8", "#86efac"];
    function size() { c.width = innerWidth * dpr; c.height = innerHeight * dpr; S = []; var n = Math.min(140, Math.round(innerWidth * innerHeight / 5200)); for (var i = 0; i < n; i++) S.push({ x: Math.random() * c.width, y: Math.random() * c.height, r: (Math.random() * 0.9 + 0.3) * dpr, c: COL[i % COL.length], p: Math.random() * 6.28, s: 0.4 + Math.random() * 1.2, v: (Math.random() * 0.06 + 0.02) * dpr }); }
    size(); addEventListener("resize", size);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { draw(0); return; }
    function draw(t) { x.clearRect(0, 0, c.width, c.height); for (var i = 0; i < S.length; i++) { var s = S[i]; s.y -= s.v; if (s.y < -2) s.y = c.height + 2; x.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(s.p + t / 1000 * s.s)); x.fillStyle = s.c; x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.283); x.fill(); } }
    var last = 0; (function loop(t) { if (!document.hidden && t - last > 33) { draw(t); last = t; } requestAnimationFrame(loop); })(0);
  }

  /* ---------- router ---------- */
  var loaded = {};
  function route() {
    var v = (location.hash || "#home").slice(1).split("?")[0]; if (!$('[data-view="' + v + '"]')) v = "home";
    $$("[data-view]").forEach(function (s) { s.hidden = s.dataset.view !== v; });
    $$(".tabbar a").forEach(function (a) { a.classList.toggle("on", a.dataset.t === v || (v === "swap" && a.dataset.t === "home") || (v === "info" && a.dataset.t === "home")); });
    scrollTo(0, 0);
    if (!loaded[v] || v === "bonk" || v === "gioco") { loaded[v] = 1; if (LOAD[v]) LOAD[v](); }
  }

  /* ---------- Pay: wallet in sola lettura ---------- */
  var KEY_ADDR = "zdosWallet", KEY_DAPP = "zdosPhantomKp";
  function getAddr() { try { return localStorage.getItem(KEY_ADDR) || ""; } catch (e) { return ""; } }
  function setAddr(a) { try { a ? localStorage.setItem(KEY_ADDR, a) : localStorage.removeItem(KEY_ADDR); } catch (e) {} renderWallet(); }
  function phantomProvider() { var p = window.phantom && window.phantom.solana; return p && p.isPhantom ? p : null; }
  function phantomConnectDeepLink() {
    var kp = nacl.box.keyPair();
    try { localStorage.setItem(KEY_DAPP, JSON.stringify({ s: b58enc(kp.secretKey), t: Date.now() })); } catch (e) {}
    var redirect = location.origin + "/app/?phantom=connect#pay";
    var u = "https://phantom.app/ul/v1/connect?app_url=" + encodeURIComponent(location.origin + "/app/") +
      "&dapp_encryption_public_key=" + b58enc(kp.publicKey) + "&redirect_link=" + encodeURIComponent(redirect) + "&cluster=mainnet-beta";
    location.href = u;
  }
  function handlePhantomReturn() {
    if (qs.get("phantom") !== "connect") return;
    var clean = function () { history.replaceState(null, "", "/app/#pay"); };
    if (qs.get("errorCode")) { toast("Phantom: collegamento annullato"); clean(); return; }
    try {
      var st = JSON.parse(localStorage.getItem(KEY_DAPP) || "null"); localStorage.removeItem(KEY_DAPP);
      if (!st || Date.now() - st.t > 15 * 60 * 1000) throw new Error("sessione scaduta");
      var shared = nacl.box.before(b58dec(qs.get("phantom_encryption_public_key")), b58dec(st.s));
      var plain = nacl.box.open.after(b58dec(qs.get("data")), b58dec(qs.get("nonce")), shared);
      if (!plain) throw new Error("decifratura");
      var j = JSON.parse(new TextDecoder().decode(plain));
      if (!isAddr(j.public_key)) throw new Error("indirizzo");
      setAddr(j.public_key); toast("Wallet collegato in sola lettura");
    } catch (e) { toast("Collegamento non riuscito, riprova"); }
    clean();
  }
  function renderWallet() {
    var box = $("#walletBox"), a = getAddr();
    if (!a) {
      var inPhantom = !!phantomProvider();
      box.innerHTML =
        '<button class="btn pink" id="wConnect">' + (inPhantom ? "Collega Phantom" : "Collega con l'app Phantom") + "</button>" +
        (inPhantom ? "" : '<a class="btn ghost" id="wBrowse" href="https://phantom.app/ul/browse/' + encodeURIComponent(location.origin + "/app/#pay") + "?ref=" + encodeURIComponent(location.origin) + '">Apri questa pagina in Phantom</a>') +
        '<input class="field" id="wAddr" placeholder="…oppure incolla un indirizzo pubblico Solana" autocomplete="off" spellcheck="false">' +
        '<button class="btn ghost" id="wRead">Leggi saldi</button>' +
        '<p class="muted small">Con Phantom condividi solo l\'indirizzo pubblico. Non chiediamo firme, seed o chiavi private.</p>';
      $("#wConnect").onclick = function () {
        var p = phantomProvider();
        if (p) p.connect().then(function (r) { setAddr(r.publicKey.toString()); }).catch(function () { toast("Collegamento annullato"); });
        else phantomConnectDeepLink();
      };
      $("#wRead").onclick = function () { var v = $("#wAddr").value.trim(); if (isAddr(v)) setAddr(v); else toast("Indirizzo non valido"); };
      return;
    }
    box.innerHTML = '<dl class="facts"><dt>Wallet</dt><dd class="mono">' + esc(short(a)) + '</dd><dt>SOL</dt><dd id="bSol">…</dd><dt>¥L$D</dt><dd id="bLsd">…</dd></dl>' +
      '<div class="row"><a class="btn ghost" target="_blank" rel="noopener" href="https://solscan.io/account/' + esc(a) + '">Explorer ↗</a><button class="btn ghost" id="wOff">Scollega</button></div>';
    $("#wOff").onclick = function () { var p = phantomProvider(); if (p && p.disconnect) p.disconnect().catch(function () {}); setAddr(""); };
    rpc("getBalance", [a, { commitment: "confirmed" }]).then(function (r) { $("#bSol").textContent = fmt(r.value / 1e9, 4); }).catch(function () { $("#bSol").textContent = "N/D"; });
    rpc("getTokenAccountsByOwner", [a, { mint: LSD_MINT }, { encoding: "jsonParsed", commitment: "confirmed" }]).then(function (r) {
      var t = 0; (r.value || []).forEach(function (x) { t += Number(x.account.data.parsed.info.tokenAmount.uiAmountString || 0); });
      $("#bLsd").textContent = fmt(t, 2) + (t > 0 ? " · HOLD ✓" : "");
    }).catch(function () { $("#bLsd").textContent = "N/D"; });
  }
  function rpc(method, params) {
    return getJSON(RPC, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params }) })
      .then(function (j) { if (j.error) throw new Error(j.error.message); return j.result; });
  }
  function loadLsd() {
    rpc("getAccountInfo", [LSD_MINT, { encoding: "jsonParsed" }]).then(function (r) {
      var i = r.value.data.parsed.info;
      $("#lsdFacts").innerHTML = "<dt>Rete</dt><dd>Solana</dd><dt>Mint</dt><dd class='mono'>" + short(LSD_MINT) + "</dd><dt>Offerta totale</dt><dd>" + fmt(Number(i.supply) / Math.pow(10, i.decimals), 0) + "</dd><dt>Decimali</dt><dd>" + i.decimals +
        "</dd><dt>Mint authority</dt><dd class='" + (i.mintAuthority ? "warn'>attiva" : "ok'>revocata ✓") + "</dd><dt>Freeze authority</dt><dd class='" + (i.freezeAuthority ? "warn'>attiva" : "ok'>revocata ✓") + "</dd>";
    }).catch(function () { $("#lsdFacts").innerHTML = "<dt>Dati on-chain</dt><dd>non disponibili ora</dd>"; });
  }

  /* ---------- Gioco merito ---------- */
  var lb = null, lbMode = "settimana";
  function drawLb() {
    var rows = lb ? lb[lbMode] : [], ol = $("#lb");
    ol.innerHTML = rows && rows.length ? rows.slice(0, 20).map(function (r) { return "<li><span>" + esc(r.wallet) + "</span><b>" + esc(lbMode === "settimana" ? r.settimana : r.totale) + "</b></li>"; }).join("")
      : "<li class='empty'>Ancora nessuno in classifica: completa una missione sul sito.</li>";
  }
  function loadGame() {
    getJSON("/api/ov-agents/leaderboard").then(function (j) { lb = j; drawLb(); $("#lbNote").textContent = (j.nota || "") + (j.aggiornato ? " Aggiornata " + j.aggiornato + "." : ""); })
      .catch(function () { $("#lb").innerHTML = "<li class='empty'>Il gioco merito sarà presto disponibile qui. Intanto puoi giocare sul sito.</li>"; });
  }

  /* ---------- Cassa BONK (sola lettura) ---------- */
  function loadBonk() {
    var w = cfg.bonkWallet || "6C61wDacAtx3QHQYVw17fnm5GEaEAnc1XienNJKn2bsD";
    $("#bonkLink").href = "https://unmineable.com/coins/BONK/address/" + w;
    getJSON("https://api.unmineable.com/v4/address/" + w + "?coin=BONK").then(function (j) {
      var d = j.data || {}; var bal = Number(d.balance || 0), thr = Number(d.payment_threshold || 0);
      $("#bonkFacts").innerHTML = "<dt>Cassa comune</dt><dd>" + fmt(bal, 2) + " BONK</dd><dt>Soglia di pagamento</dt><dd>" + fmt(thr, 0) + " BONK</dd><dt>Avanzamento</dt><dd>" + (thr ? fmt(Math.min(100, bal / thr * 100), 1) + "%" : "N/D") +
        "</dd><dt>Stato</dt><dd class='" + (d.enabled ? "ok'>attiva" : "warn'>in pausa") + "</dd><dt>Indirizzo</dt><dd class='mono'>" + short(w) + "</dd>";
      $("#bonkNote").textContent = "Fonte: API pubblica unMineable, letta ora (" + new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }) + ", ora di Roma). I numeri non sono una promessa di guadagno.";
    }).catch(function () { $("#bonkFacts").innerHTML = "<dt>Dati</dt><dd>non disponibili ora</dd>"; });
  }

  /* ---------- Piani ---------- */
  var DEF_PIANI = {
    social: { titolo: "Servizi social (persone vere)", url: "https://x-zdos.it/servizi/", desc: "Gestione profili, contenuti, grafiche e report, fatti dal team ZDOS1.3 fuori dall'app. Niente follower o like comprati.",
      voci: [["Audit social", "149 €"], ["Gestione Base", "290 €/mese"], ["Gestione Plus", "590 €/mese"], ["Gestione Pro", "990 €/mese"], ["10 grafiche", "120 €"]] },
    zdesk: { titolo: "ZDESK Pro", url: "https://zdesk.x-zdos.it/?tab=pro", desc: "Brief IA e radar completi su ZDESK.", voci: [["7 giorni", "4 €"], ["Mensile", "9 €/mese"], ["Annuale", "79 €/anno"]] },
    xcloud: { titolo: "xCLOUD per aziende", url: "https://x-zdos.it/xcloud/prezzi/", desc: "Spazio e strumenti cloud per aziende.", voci: [["Starter (prova 14 gg)", "12 €/mese"], ["Pro", "33 €/mese"], ["Business", "79 €/mese"]] }
  };
  function planCard(p, mode) {
    var h = '<div class="card plan"><h2>' + esc(p.titolo) + "</h2><p class='muted small'>" + esc(p.desc) + "</p>";
    if (mode !== "noprice") h += "<ul class='plist'>" + p.voci.map(function (v) { return "<li><span>" + esc(v[0]) + "</span><b>" + esc(v[1]) + "</b></li>"; }).join("") + "</ul>";
    if (mode === "link") {
      h += '<a class="btn gold" target="_blank" rel="noopener" href="' + esc(p.url) + '">' + (cfg.pagamentiAttivi ? "Scegli sul sito ↗" : "Vedi sul sito ↗") + "</a>";
      h += "<p class='note'>" + (cfg.pagamentiAttivi ? "Il pagamento avviene sul sito con Stripe (carta, Google Pay dove disponibile)." : "Pagamenti in attivazione: per ora puoi solo consultare il listino.") + "</p>";
    } else if (mode === "noprice") {
      h += "<p class='note'>Abbonamento digitale: in questa app non si acquista. Se hai già un piano attivo lo trovi nel tuo account.</p>";
    }
    return h + "</div>";
  }
  function renderPlans() {
    var P = Object.assign({}, DEF_PIANI, cfg.piani || {}), out = "";
    out += planCard(P.social, PLAY && !cfg.play.serviziSocialLink ? "noprice" : "link");
    out += planCard(P.zdesk, PLAY && !cfg.play.abbonamentiDigitaliLink ? "noprice" : "link");
    out += planCard(P.xcloud, PLAY && !cfg.play.abbonamentiDigitaliLink ? "noprice" : "link");
    $("#plans").innerHTML = out;
  }

  var LOAD = { pay: function () { renderWallet(); loadLsd(); }, gioco: loadGame, bonk: loadBonk, piani: renderPlans };

  function boot() {
    $("#modePill").textContent = PLAY ? "APP" : "FREE";
    $("#ver").textContent = "Versione " + VERSION + (PLAY ? " · app Android" : " · web");
    renderStage($("#stage"), true); renderStage($("#stage2"), false);
    $$(".seg button").forEach(function (b) { b.onclick = function () { lbMode = b.dataset.lb; $$(".seg button").forEach(function (x) { x.classList.toggle("on", x === b); }); drawLb(); }; });
    handlePhantomReturn();
    addEventListener("hashchange", route); route();
    setInterval(meetLoop, 5200);
    stars();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" }).catch(function () {});
  }
  getJSON("/app/config.json").then(function (c) { cfg = Object.assign(cfg, c || {}); cfg.play = Object.assign({ abbonamentiDigitaliLink: false, serviziSocialLink: true }, (c && c.play) || {}); }).catch(function () {}).then(boot);
})();
