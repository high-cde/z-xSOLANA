/* Atelier · assistente per didascalie e hashtag. Funziona con modelli di testo scritti a mano e regole sulle tue parole:
   non è un'AI generativa e non conosce le tendenze del momento. © 2026 ZDOS1.3 · Licenza proprietaria. */
(function (W) {
  "use strict";
  var AT = W.AT, h = AT.h, $ = AT.$, P = $("#tab-didascalia"), D = W.document;
  var OPEN = {
    it: { elegante: ["", "Con calma.", "Una luce soffusa.", "Dettagli che restano."], giocoso: ["Eccoci!", "Ehi, voi!", "Sorpresa!", "Oggi si gioca."], misterioso: ["Non tutto si spiega.", "Dietro le quinte, in penombra.", "Un indizio per voi.", "Silenzio."], diretto: ["Novità.", "Appena pubblicato.", "Da oggi online.", "Ecco."] },
    en: { elegante: ["", "Slowly.", "Soft light.", "Details that linger."], giocoso: ["Here we go!", "Hey you!", "Surprise!", "Playtime."], misterioso: ["Not everything needs explaining.", "Behind the curtain.", "A clue for you.", "Quiet."], diretto: ["New.", "Just posted.", "Live now.", "Here it is."] }
  };
  var BODY = {
    it: { foto: ["{T}: lo scatto di oggi.", "Una foto su {t}, scelta con cura.", "{T}, in un'inquadratura.", "Luce, velluto e {t}."], musica: ["{T}: un nuovo brano, nato in Z-Sound.", "Un mix su {t}: mettete le cuffie.", "Suoni sintetici e {t}, registrati oggi.", "{T}, in formato musica."], video: ["{T}: una breve sequenza per voi.", "Immagini e musica su {t}.", "Un piccolo film su {t}.", "{T}, in movimento."], annuncio: ["Annuncio: {t}.", "Su {t} c'è una novità.", "{T}: ecco i dettagli.", "Segnatevi {t}."], quinte: ["Dietro le quinte di {t}.", "Come nasce {t}: un assaggio.", "Il lavoro dietro {t}.", "Preparativi per {t}."] },
    en: { foto: ["{T}: today's shot.", "A photo about {t}, picked with care.", "{T}, in one frame.", "Light, velvet and {t}."], musica: ["{T}: a new track made in Z-Sound.", "A mix about {t}: headphones on.", "Synthetic sounds and {t}, recorded today.", "{T}, as music."], video: ["{T}: a short sequence for you.", "Images and music about {t}.", "A tiny film about {t}.", "{T}, in motion."], annuncio: ["Announcement: {t}.", "News about {t}.", "{T}: here are the details.", "Save the date: {t}."], quinte: ["Behind the scenes of {t}.", "How {t} comes to life: a taste.", "The work behind {t}.", "Getting ready for {t}."] }
  };
  var CTA = { it: { follow: ["Seguitemi per il prossimo.", "Se vi piace, seguite il profilo."], comment: ["Scrivetemi cosa ne pensate.", "Dite la vostra nei commenti."] }, en: { follow: ["Follow for the next one.", "If you like it, follow the profile."], comment: ["Tell me what you think.", "Share your thoughts below."] } };
  var EMO = { elegante: ["✦", "🖤", "🕯️"], giocoso: ["✨", "😄", "🎶"], misterioso: ["🌙", "🖤", "👁️"], diretto: ["▶️", "📌", "✅"] };
  var TAGS = { foto: ["foto", "scatto", "ourvelvet", "creator", "velvet"], musica: ["musica", "zsound", "beat", "mix", "ourvelvet"], video: ["video", "slideshow", "ourvelvet", "creator", "velvet"], annuncio: ["novita", "annuncio", "ourvelvet", "creator"], quinte: ["dietrolequinte", "backstage", "ourvelvet", "creator"] };
  var TAGS_EN = { foto: ["photo", "shot", "ourvelvet", "creator", "velvet"], musica: ["music", "zsound", "beat", "mix", "ourvelvet"], video: ["video", "slideshow", "ourvelvet", "creator", "velvet"], annuncio: ["news", "announcement", "ourvelvet", "creator"], quinte: ["behindthescenes", "backstage", "ourvelvet", "creator"] };
  var TONE_TAGS = { elegante: ["eleganza", "stile"], giocoso: ["buonumore", "gioco"], misterioso: ["mistero", "penombra"], diretto: [] };
  var STOP = "il lo la i gli le un uno una di a da in con su per tra fra e ed o ma che del della dei delle nel nella con the and for with about of to in on at a an is are".split(" ");
  var MINOR = /\b(minorenn\w*|ragazzin\w*|bambin\w*|bimb\w*|teen\w*|lolit\w*|under ?age|schoolgirl|studentess\w*|liceal\w*|collegial\w*|child\w*|kid\w*|\b(?:1[0-7]|[0-9]) ?(?:anni|years?|yo)\b)/i;
  var st = { variants: [], tags: [], sel: {}, seed: 1 };

  function rnd() { st.seed = (st.seed * 1664525 + 1013904223) % 4294967296; return st.seed / 4294967296; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  function cap1(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function words(t) { return String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(function (w) { return w.length >= 4 && STOP.indexOf(w) < 0; }); }
  function build() {
    P.appendChild(h("h2", "at-h", "Didascalia e hashtag"));
    P.appendChild(h("p", "muted sm", "Scrivi di cosa parla il contenuto: ti propongo tre testi e una lista di hashtag da scegliere. Sono modelli di testo con le tue parole (non un'AI) e non conosco le tendenze del momento: rileggi e adatta sempre."));
    P.appendChild(h("label", "at-lbl", "Di cosa parla? (poche parole)", { for: "cpTema" })); P.appendChild(h("input", "at-in", null, { id: "cpTema", maxlength: "80", placeholder: "es. serata jazz in velluto" }));
    var r = h("div", "at-row");
    var tipo = AT.sel([["foto", "Foto"], ["musica", "Musica"], ["video", "Video"], ["annuncio", "Annuncio"], ["quinte", "Dietro le quinte"]], "foto", function () {}, "Tipo di contenuto"); tipo.id = "cpTipo";
    var tono = AT.sel([["elegante", "Elegante"], ["giocoso", "Giocoso"], ["misterioso", "Misterioso"], ["diretto", "Diretto"]], "elegante", function () {}, "Tono"); tono.id = "cpTono";
    var lang = AT.sel([["it", "Italiano"], ["en", "English"]], "it", function () {}, "Lingua"); lang.id = "cpLang";
    [["Tipo", tipo], ["Tono", tono], ["Lingua", lang]].forEach(function (x) { var l = h("label", "", null); l.style.display = "grid"; l.style.gap = "2px"; l.appendChild(h("span", "at-lbl", x[0])); l.lastChild.style.margin = "0"; l.appendChild(x[1]); r.appendChild(l); }); P.appendChild(r);
    var o = h("div", "at-row");
    [["cpFollow", "Invito a seguire"], ["cpComm", "Invito a commentare"], ["cpEmoji", "Emoji"]].forEach(function (x) { var l = h("label", "at-check"); l.style.margin = "0 12px 0 0"; l.appendChild(h("input", "", null, { type: "checkbox", id: x[0] })); l.appendChild(h("span", "", x[1])); o.appendChild(l); }); P.appendChild(o);
    P.appendChild(AT.btn("Proponi i testi", "primary", gen, { id: "cpGo" })); P.lastChild.style.marginTop = "8px";
    P.appendChild(h("p", "guard", "", { id: "cpMsg", role: "status" }));
    P.appendChild(h("div", "at-caps", null, { id: "cpCaps" }));
    P.appendChild(h("h3", "at-h2", "Hashtag"));
    P.appendChild(h("p", "muted sm", "Tocca per scegliere. Un buon numero è 3–8: troppi hashtag stancano."));
    P.appendChild(h("div", "at-row", null, { id: "cpTags" }));
    var ra = h("div", "at-row"); ra.appendChild(AT.btn("Copia hashtag", "ghost sm", function () { copy(chosen().join(" "), $("#cpMsg")); })); ra.appendChild(AT.btn("Aggiungi al testo del post", "ghost sm", function () { var c = AT.sharedCaption().trim(); AT.setCaption((c ? c + "\n\n" : "") + chosen().join(" ")); AT.msg($("#cpMsg"), "Hashtag aggiunti al testo del post (scheda Foto).", "ok"); })); P.appendChild(ra);
    P.appendChild(h("p", "fine", "", { id: "cpLimits" }));
  }
  function chosen() { return st.tags.filter(function (t) { return st.sel[t]; }).map(function (t) { return "#" + t; }); }
  function copy(txt, msgEl) {
    function fb() { var ta = h("textarea", "", txt); ta.style.cssText = "position:fixed;left:-9999px"; D.body.appendChild(ta); ta.select(); var ok = false; try { ok = D.execCommand("copy"); } catch (e) {} ta.remove(); AT.msg(msgEl, ok ? "Copiato." : "Copia non riuscita: seleziona il testo a mano.", ok ? "ok" : "bad"); }
    if (W.navigator.clipboard && W.isSecureContext) W.navigator.clipboard.writeText(txt).then(function () { AT.msg(msgEl, "Copiato.", "ok"); }, fb); else fb();
  }
  function gen() {
    var tema = $("#cpTema").value.trim().replace(/\s+/g, " "), m = $("#cpMsg"); if (tema.length < 3) return AT.msg(m, "Scrivi almeno due o tre parole sul contenuto.", "bad");
    if (MINOR.test(tema)) { $("#cpCaps").textContent = ""; return AT.msg(m, "Qui si lavora solo con contenuti per adulti: riformula senza riferimenti a minori o a un'età non adulta.", "bad"); }
    var tipo = $("#cpTipo").value, tono = $("#cpTono").value, lang = $("#cpLang").value, T = cap1(tema), t = tema.toLowerCase(); st.seed = (st.seed + Date.now()) % 4294967296;
    var outs = [], tries = 0; while (outs.length < 3 && tries++ < 30) {
      var parts = [], op = pick(OPEN[lang][tono]); if (op) parts.push(op); parts.push(pick(BODY[lang][tipo]).replace(/\{T\}/g, T).replace(/\{t\}/g, t));
      if ($("#cpComm").checked) parts.push(pick(CTA[lang].comment)); if ($("#cpFollow").checked) parts.push(pick(CTA[lang].follow));
      var s = parts.join(" "); if ($("#cpEmoji").checked) s += " " + pick(EMO[tono]); if (outs.indexOf(s) < 0) outs.push(s);
    }
    var box = $("#cpCaps"); box.textContent = ""; outs.forEach(function (s) {
      var c = h("div", "at-cap"); c.appendChild(h("p", "", s)); c.appendChild(h("div", "at-cnt", s.length + " caratteri"));
      var b = h("div", "at-row"); b.appendChild(AT.btn("Usa nel post", "primary sm", function () { AT.setCaption(s); AT.msg(m, "Inserito nel testo del post (scheda Foto).", "ok"); })); b.appendChild(AT.btn("Copia", "ghost sm", function () { copy(s, m); })); c.appendChild(b); box.appendChild(c);
    });
    // hashtag: parole del tema + gruppi del tipo e del tono
    var base = words(tema).slice(0, 4), pool = (lang === "en" ? TAGS_EN : TAGS)[tipo].concat(TONE_TAGS[tono]), all = []; base.concat(pool).forEach(function (w) { if (w && all.indexOf(w) < 0) all.push(w); });
    st.tags = all.slice(0, 12); st.sel = {}; st.tags.slice(0, 5).forEach(function (x) { st.sel[x] = true; }); drawTags(); AT.msg(m, "Fatto: puoi rigenerare per altre varianti.", "ok");
  }
  function drawTags() {
    var b = $("#cpTags"); b.textContent = ""; st.tags.forEach(function (t) { var c = h("button", "at-tag" + (st.sel[t] ? " on" : ""), "#" + t, { type: "button", "aria-pressed": st.sel[t] ? "true" : "false" }); c.addEventListener("click", function () { st.sel[t] = !st.sel[t]; drawTags(); }); b.appendChild(c); });
    var n = chosen().length, ch = chosen().join(" ").length; $("#cpLimits").textContent = n + " hashtag scelti (" + ch + " caratteri). Nel profilo OurVelvet il testo arriva a 500 caratteri; su X a 280.";
  }
  build();
})(window);
