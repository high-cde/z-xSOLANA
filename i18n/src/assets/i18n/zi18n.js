/* ZDOS1.3 · zi18n v1 — traduzione automatica dell'interfaccia (IT sorgente; EN ES FR DE).
   Self-hosted, nessuna chiamata a terzi, compatibile con CSP script-src 'self'.
   Uso: <script src="/assets/i18n/zi18n.js?v=1" data-dict="common,home" data-menu="#sel"></script> nel <head>.
   Lingua: ?lang=xx > scelta salvata (localStorage zdos_lang) > navigator.languages > en (it per chi ha l'italiano). */
(function () {
  'use strict';
  if (window.ZI18N && window.ZI18N.v) return;
  var LANGS = ['it', 'en', 'es', 'fr', 'de'];
  var KEY = 'zdos_lang';
  var D = document, H = D.documentElement;
  var me = D.currentScript || (function () { var s = D.getElementsByTagName('script'); return s[s.length - 1]; })();
  var src = (me && me.src) || '/assets/i18n/zi18n.js';
  var base = src.replace(/zi18n\.js.*$/, '');
  var qv = (src.match(/[?&]v=([^&]+)/) || [])[1] || '1';
  var dicts = ((me && me.getAttribute('data-dict')) || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  var menuSel = (me && me.getAttribute('data-menu')) || '';
  var menuPos = (me && me.getAttribute('data-menu-pos')) || 'append';
  var legal = !!(me && me.hasAttribute('data-legal'));
  var collect = /[?&]i18n=collect/.test(location.search) || !!window.__ZI18N_COLLECT;

  function store(l) { try { localStorage.setItem(KEY, l); } catch (e) {} }
  function pick() {
    var q = null;
    try { q = (new URLSearchParams(location.search).get('lang') || '').toLowerCase(); } catch (e) {}
    if (q && LANGS.indexOf(q) >= 0) { store(q); return q; }
    try { var s = localStorage.getItem(KEY); if (s && LANGS.indexOf(s) >= 0) return s; } catch (e) {}
    var nl = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'it'];
    for (var i = 0; i < nl.length; i++) {
      var c = String(nl[i] || '').slice(0, 2).toLowerCase();
      if (LANGS.indexOf(c) >= 0) return c;
    }
    return 'en';
  }
  var lang = pick();
  var li = LANGS.indexOf(lang) - 1; // indice negli array [en, es, fr, de]
  H.setAttribute('lang', lang);
  H.setAttribute('data-lang', lang);

  // Date, ore e numeri: dove la pagina chiede "it-IT" esplicitamente, usa la lingua scelta (solo se non italiano)
  if (lang !== 'it') (function () {
    var LOC = { en: 'en-GB', es: 'es-ES', fr: 'fr-FR', de: 'de-DE' }[lang], IT = /^it(-|$)/i;
    function fix(l) {
      if (typeof l === 'string' && IT.test(l)) return LOC;
      if (Array.isArray(l) && l.length && typeof l[0] === 'string' && IT.test(l[0])) return [LOC].concat(l.slice(1));
      return l;
    }
    try {
      ['DateTimeFormat', 'NumberFormat', 'RelativeTimeFormat', 'ListFormat', 'PluralRules'].forEach(function (n) {
        var O = Intl[n]; if (!O) return;
        var W = function (l, o) { return new O(fix(l), o); };
        W.prototype = O.prototype; W.supportedLocalesOf = O.supportedLocalesOf ? O.supportedLocalesOf.bind(O) : undefined;
        Intl[n] = W;
      });
      [[Date.prototype, ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']], [Number.prototype, ['toLocaleString']]].forEach(function (p) {
        p[1].forEach(function (m) { var f = p[0][m]; p[0][m] = function (l, o) { return f.call(this, fix(l), o); }; });
      });
    } catch (e) {}
  })();

  var MAP = Object.create(null), KEYS = Object.create(null), RX = [], misses = collect ? {} : null;
  var Z = window.ZI18N = {
    v: 1, lang: lang, langs: LANGS, misses: misses,
    add: function (m) { for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k)) MAP[norm(k)] = m[k]; },
    rx: function (list) { for (var i = 0; i < list.length; i++) RX.push([new RegExp(list[i][0], list[i][2] || ''), list[i][1]]); },
    keys: function (m) { for (var k in m) if (Object.prototype.hasOwnProperty.call(m, k)) KEYS[k] = m[k]; },
    /* t(chiave o testo italiano): traduzione nella lingua attiva; se manca restituisce l'argomento invariato */
    t: function (s) { if (s == null) return s; var a = KEYS[s]; if (a) { var x = pickArr(a); return x == null ? s : x; } var r = tr(s); return r == null ? s : r; },
    set: setLang
  };

  function norm(s) { return String(s).replace(/[\s\u00a0]+/g, ' ').trim(); }
  var EDGE = /^((?:[\s\u00a0\u2190-\u2bff\u2700-\u27bf\ufe0f\u200d•·*#|>«»"“”'‘’\-–—✦]|[\ud800-\udbff][\udc00-\udfff])*)([\s\S]*?)([\s\u00a0•·→↗←↓↑›»”"’':;.,!?…*\-–—|✦]*)$/;
  function pickArr(a) { return a && a[li] != null && a[li] !== '' ? a[li] : null; }
  function tr(s) {
    if (li < 0) return null;
    var k = norm(s); if (!k) return null;
    var r = pickArr(MAP[k]); if (r != null) return r;
    var m = EDGE.exec(k);
    if (m && m[2] && (m[1] || m[3])) {
      r = pickArr(MAP[m[2]]);
      if (r != null) return m[1] + r + m[3];
    }
    for (var i = 0; i < RX.length; i++) {
      var x = RX[i];
      if (x[0].test(k)) { var t = pickArr(x[1]); if (t != null) return k.replace(x[0], t); }
    }
    return null;
  }
  var inMixed = new WeakSet();
  function miss(k, kind) {
    if (!misses || !/[A-Za-zÀ-ÿ]{2}/.test(k)) return;
    kind = kind || 't';
    if (kind === 'f' && misses[k] && misses[k] !== 'f') return;
    misses[k] = kind;
  }

  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1, TEMPLATE: 1, SVG: 1, svg: 1, KBD: 1, SAMP: 1, IFRAME: 1, CANVAS: 1 };
  var INLINE = { A: 1, B: 1, STRONG: 1, EM: 1, I: 1, U: 1, SMALL: 1, SPAN: 1, ABBR: 1, MARK: 1, CODE: 1, Q: 1, S: 1, SUB: 1, SUP: 1, TIME: 1, BR: 1, KBD: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'data-tip', 'aria-description'];
  var mine = new WeakMap(), doneMixed = new WeakSet();

  function skipEl(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (SKIP[e.nodeName] || e.hasAttribute('data-i18n-skip') || e.getAttribute('translate') === 'no' ||
          (e.classList && e.classList.contains('notranslate')) || e.isContentEditable && e.getAttribute('contenteditable') != null) return true;
    }
    return false;
  }
  function hasLetters(v) { return /[A-Za-zÀ-ÿ]/.test(v); }

  function doText(n) {
    var v = n.nodeValue;
    if (!v || !hasLetters(v) || mine.get(n) === v) return;
    var r = tr(v);
    if (r == null) { if (misses) { var pp = n.parentNode; miss(norm(v), pp && (inMixed.has(pp) || (pp.parentNode && inMixed.has(pp.parentNode))) ? 'f' : 't'); } return; }
    var lead = (v.match(/^[\s\u00a0]*/) || [''])[0], tail = (v.match(/[\s\u00a0]*$/) || [''])[0];
    var nv = lead + r + tail;
    mine.set(n, nv);
    if (nv !== v) n.nodeValue = nv;
  }
  function doAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i], v = el.getAttribute(a);
      if (!v || !hasLetters(v)) continue;
      var mk = '@' + a; var prev = el.__zi18n && el.__zi18n[mk];
      if (prev === v) continue;
      var r = tr(v);
      if (r == null) { miss(norm(v), 'a'); continue; }
      (el.__zi18n || (el.__zi18n = {}))[mk] = r;
      if (r !== v) el.setAttribute(a, r);
    }
    if (el.nodeName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type) && el.value && hasLetters(el.value)) {
      var rv = tr(el.value); if (rv != null && rv !== el.value) el.value = rv; else if (rv == null) miss(norm(el.value), 'a');
    }
  }
  // Elementi "misti" (testo + inline semplici): chiave con segnaposto <0>..</0>, <br>
  function mixedKey(el) {
    var cn = el.childNodes, hasT = false, hasE = false, out = '', idx = 0;
    if (!cn.length) return null;
    for (var i = 0; i < cn.length; i++) {
      var c = cn[i];
      if (c.nodeType === 3) { if (hasLetters(c.nodeValue)) hasT = true; out += c.nodeValue; }
      else if (c.nodeType === 1) {
        if (!INLINE[c.nodeName]) return null;
        if (c.nodeName === 'BR') { out += '<br>'; continue; }
        for (var j = 0; j < c.childNodes.length; j++) if (c.childNodes[j].nodeType !== 3) return null;
        if (c.hasAttribute('data-i18n-skip')) return null;
        hasE = true; out += '<' + idx + '>' + c.textContent + '</' + idx + '>'; idx++;
      } else if (c.nodeType !== 8) return null;
    }
    return hasT && hasE ? norm(out) : null;
  }
  function applyMixed(el, t) {
    var kids = [], cn = el.childNodes;
    for (var i = 0; i < cn.length; i++) if (cn[i].nodeType === 1 && cn[i].nodeName !== 'BR') kids.push(cn[i]);
    var lead = /^\s/.test(el.firstChild && el.firstChild.nodeValue || '') ? ' ' : '';
    var frag = D.createDocumentFragment(), re = /<(\d+)>([\s\S]*?)<\/\1>|<br>/g, last = 0, m;
    if (lead) frag.appendChild(D.createTextNode(lead));
    while ((m = re.exec(t))) {
      if (m.index > last) frag.appendChild(D.createTextNode(t.slice(last, m.index)));
      if (m[0] === '<br>') frag.appendChild(D.createElement('br'));
      else { var k = kids[+m[1]]; if (k) { if (m[2] !== '' || k.textContent === '') { k.textContent = m[2]; } doAttrs(k); if (k.firstChild && k.firstChild.nodeType === 3) mine.set(k.firstChild, k.firstChild.nodeValue); frag.appendChild(k); } }
      last = re.lastIndex;
    }
    if (last < t.length) frag.appendChild(D.createTextNode(t.slice(last)));
    for (var j = 0; j < frag.childNodes.length; j++) if (frag.childNodes[j].nodeType === 3) mine.set(frag.childNodes[j], frag.childNodes[j].nodeValue);
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(frag);
    doneMixed.add(el);
  }
  function walk(root) {
    if (li < 0 || !root) return;
    if (root.nodeType === 3) { if (root.parentNode && !skipEl(root.parentNode)) doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1 && root.nodeName === 'TEXTAREA') { doAttrs(root); return; }
    if (root.nodeType === 1 && skipEl(root)) return;
    var stack = [root];
    while (stack.length) {
      var el = stack.pop();
      if (el.nodeType === 1) {
        if (el.nodeName === 'TEXTAREA') { doAttrs(el); continue; }
        if (SKIP[el.nodeName] || el.hasAttribute('data-i18n-skip') || el.getAttribute('translate') === 'no' || (el.classList && el.classList.contains('notranslate'))) continue;
        doAttrs(el);
        var dk = el.getAttribute('data-i18n');
        if (dk && KEYS[dk] && !el.children.length) { var kv = pickArr(KEYS[dk]); if (kv != null) { if (el.textContent !== kv) el.textContent = kv; if (el.firstChild) mine.set(el.firstChild, kv); } continue; }
        if (!doneMixed.has(el)) {
          var mk = mixedKey(el);
          if (mk) {
            var t = tr(mk);
            if (t != null) { applyMixed(el, t); continue; }
            miss(mk, 'm'); if (misses) inMixed.add(el);
          }
        }
      }
      var cn = el.childNodes;
      for (var i = cn.length - 1; i >= 0; i--) {
        var c = cn[i];
        if (c.nodeType === 3) doText(c); else if (c.nodeType === 1) stack.push(c);
      }
    }
  }
  function doHead() {
    if (li < 0) return;
    var t = D.querySelector('title');
    if (t && t.textContent) { var r = tr(t.textContent); if (r != null) { if (D.title !== r) D.title = r; } else miss(norm(t.textContent), 'title'); }
    var ms = D.querySelectorAll('meta[name="description"],meta[property="og:title"],meta[property="og:description"],meta[name="twitter:title"],meta[name="twitter:description"]');
    for (var i = 0; i < ms.length; i++) { var c = ms[i].getAttribute('content'); if (!c) continue; var x = tr(c); if (x != null) ms[i].setAttribute('content', x); }
    var ol = D.querySelector('meta[property="og:locale"]');
    if (ol) ol.setAttribute('content', { en: 'en_US', es: 'es_ES', fr: 'fr_FR', de: 'de_DE' }[lang]);
  }

  // Selettore lingua (nel menu esistente; nessun popup)
  var LABEL = { it: 'Lingua', en: 'Language', es: 'Idioma', fr: 'Langue', de: 'Sprache' };
  var placed = false;
  function setLang(l) {
    if (LANGS.indexOf(l) < 0) return;
    store(l);
    var u = new URL(location.href);
    if (u.searchParams.has('lang')) { u.searchParams.delete('lang'); }
    if (u.searchParams.has('i18n') && !collect) u.searchParams.delete('i18n');
    if (u.href === location.href) location.reload(); else location.replace(u.href);
  }
  function buildSwitch() {
    var w = D.createElement('div');
    w.className = 'zi18n-sw';
    w.setAttribute('data-i18n-skip', '');
    w.setAttribute('role', 'group');
    w.setAttribute('aria-label', LABEL[lang] + ' · Language');
    var lb = D.createElement('span'); lb.className = 'zi18n-lb'; lb.textContent = LABEL[lang]; w.appendChild(lb);
    for (var i = 0; i < LANGS.length; i++) {
      if (i) { var s = D.createElement('span'); s.className = 'zi18n-dot'; s.setAttribute('aria-hidden', 'true'); s.textContent = '·'; w.appendChild(s); }
      var a = D.createElement('a'), l = LANGS[i];
      a.href = '?lang=' + l; a.hreflang = l; a.lang = l; a.textContent = l.toUpperCase();
      if (l === lang) { a.setAttribute('aria-current', 'true'); a.className = 'on'; }
      a.addEventListener('click', (function (l) { return function (e) { e.preventDefault(); e.stopPropagation(); setLang(l); }; })(l));
      w.appendChild(a);
    }
    return w;
  }
  function place() {
    if (placed || !menuSel) return;
    var sels = menuSel.split('|');
    for (var i = 0; i < sels.length; i++) {
      var t = null; try { t = D.querySelector(sels[i]); } catch (e) {}
      if (!t) continue;
      var sw = buildSwitch(), pos = (menuPos.split('|')[i] || menuPos.split('|')[0] || 'append');
      if (pos === 'prepend') t.insertBefore(sw, t.firstChild);
      else if (pos === 'before') t.parentNode.insertBefore(sw, t);
      else if (pos === 'after') t.parentNode.insertBefore(sw, t.nextSibling);
      else t.appendChild(sw);
      placed = true; return;
    }
  }

  // Nota sulle pagine legali: la versione italiana prevale
  var LEGAL = {
    en: ['Courtesy translation: the Italian version prevails.', 'Read in Italian'],
    es: ['Traducción de cortesía: prevalece la versión italiana.', 'Leer en italiano'],
    fr: ['Traduction de courtoisie : la version italienne prévaut.', 'Lire en italien'],
    de: ['Unverbindliche Übersetzung: Maßgeblich ist die italienische Fassung.', 'Auf Italienisch lesen']
  };
  function legalNote() {
    if (!legal || li < 0 || D.querySelector('.zi18n-legal')) return;
    var h = D.querySelector('main h1') || D.querySelector('h1');
    var p = D.createElement('p'); p.className = 'zi18n-legal'; p.setAttribute('data-i18n-skip', ''); p.setAttribute('role', 'note');
    p.appendChild(D.createTextNode(LEGAL[lang][0] + ' '));
    var a = D.createElement('a'); a.href = '?lang=it'; a.lang = 'it'; a.textContent = LEGAL[lang][1];
    a.addEventListener('click', function (e) { e.preventDefault(); setLang('it'); });
    p.appendChild(a);
    if (h && h.parentNode) h.parentNode.insertBefore(p, h.nextSibling);
    else if (D.body) D.body.insertBefore(p, D.body.firstChild);
  }

  // Caricamento CSS e dizionari (stessa origine)
  function addCss() {
    var l = D.createElement('link'); l.rel = 'stylesheet'; l.href = base + 'zi18n.css?v=' + qv;
    (D.head || H).appendChild(l);
  }
  addCss();
  var pending = 0, domReady = D.readyState !== 'loading', revealed = false, started = false;
  if (li >= 0 && dicts.length) {
    H.style.visibility = 'hidden';
    setTimeout(reveal, 2500);
    dicts.forEach(function (n) {
      pending++;
      var s = D.createElement('script');
      s.src = base + 'd/' + n + '.js?v=' + qv;
      s.async = false;
      s.onload = s.onerror = function () { pending--; maybeStart(); };
      (D.head || H).appendChild(s);
    });
  }
  function reveal() { if (revealed) return; revealed = true; H.style.visibility = ''; }
  function maybeStart() {
    if (started || pending > 0 || !domReady) return;
    started = true;
    place();
    if (li >= 0) { doHead(); walk(D.body); legalNote(); observe(); }
    reveal();
  }
  function observe() {
    var mo = new MutationObserver(function (list) {
      if (!placed) place();
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'childList') {
          if (m.target.nodeType === 1 && !doneMixed.has(m.target) && mixedKey(m.target)) { walk(m.target); continue; }
          for (var j = 0; j < m.addedNodes.length; j++) { var n = m.addedNodes[j]; if (n.nodeType === 1 || n.nodeType === 3) walk(n); }
        } else if (m.type === 'characterData') {
          var p = m.target.parentNode; if (p && !skipEl(p)) doText(m.target);
        } else if (m.type === 'attributes') {
          if (m.target.nodeName === 'TEXTAREA' || !skipEl(m.target)) doAttrs(m.target);
        }
      }
      if (D.title && !/^\s*$/.test(D.title)) { var r = tr(D.title); if (r != null && r !== D.title) D.title = r; }
    });
    mo.observe(D.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['value']) });
  }
  function onReady() {
    domReady = true;
    if (li < 0 || !dicts.length) { started = true; place(); if (!placed && menuSel) new MutationObserver(function (l, o) { place(); if (placed) o.disconnect(); }).observe(D.documentElement, { childList: true, subtree: true }); return; }
    maybeStart();
  }
  if (domReady) onReady(); else D.addEventListener('DOMContentLoaded', onReady);

  // Finestre native (alert/confirm/prompt) e notifiche di sistema: stesso dizionario
  try {
    ['alert', 'confirm', 'prompt'].forEach(function (n) {
      var f = window[n]; if (typeof f !== 'function') return;
      window[n] = function (m) { var a = Array.prototype.slice.call(arguments); if (typeof a[0] === 'string') a[0] = Z.t(a[0]); return f.apply(window, a); };
    });
    if (window.ServiceWorkerRegistration && ServiceWorkerRegistration.prototype.showNotification) {
      var sn = ServiceWorkerRegistration.prototype.showNotification;
      ServiceWorkerRegistration.prototype.showNotification = function (t, o) {
        if (o && typeof o.body === 'string') { o = Object.assign({}, o); o.body = Z.t(o.body); }
        return sn.call(this, t, o);
      };
    }
  } catch (e) {}
})();
