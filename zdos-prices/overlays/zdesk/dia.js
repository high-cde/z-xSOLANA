/* ZDESK · «Fonte 2: DIA» accanto a DexScreener nella scheda K.I.R.A. e nel dettaglio token.
   Sola lettura. Overlay: non tocca i file core né le soglie/verdetti di K.I.R.A. (la divergenza è solo una nota informativa).
   Il browser chiama solo il nostro server (/api/prices/<mint>, cache ~90 s), mai DIA direttamente. © 2026 ZDOS1.3 */
(function () {
  'use strict';
  if (!window.fetch || !window.MutationObserver) return;
  var BASE = (typeof window.ZDESK_BASE === 'string' && window.ZDESK_BASE) ? window.ZDESK_BASE : '';
  var B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  /* Chiavi i18n (italiano predefinito). Elenco nel README: zdesk/app/prices/README.md */
  var S = {
    'dia.fonte1': 'Fonte 1: DexScreener',
    'dia.fonte2': 'Fonte 2: DIA',
    'dia.nd': 'n/d',
    'dia.err': 'non raggiungibile',
    'dia.scarto': 'Scarto tra le fonti',
    'dia.soglia': 'soglia',
    'dia.minfa': 'min fa',
    'dia.dato': 'dato di',
    'dia.obsoleto': 'dato DIA non recente: confronto sospeso',
    'dia.via': 'tramite',
    'dia.info': 'info',
    'dia.divTitolo': 'Divergenza prezzi',
    'dia.divTesto': 'DIA e DexScreener differiscono oltre la soglia. Nota informativa: il verdetto K.I.R.A. non cambia.',
    'dia.nota': 'Prezzi in USD, indicativi, sola lettura. Non è consulenza finanziaria.'
  };
  function tr(k) { try { if (window.ZI18N && typeof window.ZI18N.t === 'function') { var v = window.ZI18N.t(k); if (v && v !== k) return v; } } catch (e) { /* */ } return S[k]; }
  function el(tag, cls, key, text) {
    var e = document.createElement(tag); if (cls) e.className = cls;
    if (key) { e.setAttribute('data-i18n', key); e.textContent = tr(key); } else if (text != null) e.textContent = text;
    return e;
  }
  function px(n) { if (n == null) return null; return '$' + Number(n).toLocaleString(document.documentElement.lang || 'it-IT', { maximumSignificantDigits: 6 }); }
  function pct(n) { return (n > 0 ? '+' : '') + Number(n).toLocaleString(document.documentElement.lang || 'it-IT', { maximumFractionDigits: 2 }) + '%'; }

  (function css() { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/overlays/dia.css'; document.head.appendChild(l); })();

  var cache = {};
  function load(mint) {
    if (cache[mint] && Date.now() - cache[mint].t < 60000) return cache[mint].p;
    var p = fetch(BASE + '/api/prices/' + encodeURIComponent(mint), { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    cache[mint] = { t: Date.now(), p: p }; return p;
  }

  function build(d) {
    var box = el('div', 'dia-box'); box.setAttribute('data-dia', '1');
    var f = (d && d.fonti) || {}, dia = f.dia || { stato: 'errore' }, dx = f.dexscreener || { stato: 'nd' };
    var r1 = el('div', 'dia-row');
    var a = el('span'); a.appendChild(el('b', null, 'dia.fonte1')); a.appendChild(document.createTextNode(' '));
    a.appendChild(dx.stato === 'ok' ? el('span', 'dia-px', null, px(dx.priceUsd)) : el('span', 'dia-nd', 'dia.nd')); r1.appendChild(a);
    var b = el('span'); b.appendChild(el('b', null, 'dia.fonte2')); b.appendChild(document.createTextNode(' '));
    if (dia.stato === 'ok') {
      b.appendChild(el('span', 'dia-px', null, px(dia.priceUsd)));
      if (dia.etaMin != null) { var m = el('span', 'dia-nd', null, ' · '); m.appendChild(el('span', null, 'dia.dato')); m.appendChild(document.createTextNode(' ' + dia.etaMin + ' ')); m.appendChild(el('span', null, 'dia.minfa')); b.appendChild(m); }
    } else if (dia.stato === 'errore') { var e1 = el('span', 'dia-nd', 'dia.err'); b.appendChild(e1); }
    else b.appendChild(el('span', 'dia-nd', 'dia.nd'));
    r1.appendChild(b); box.appendChild(r1);
    var sub = el('p', 'dia-sub');
    if (dia.stato === 'ok' && dia.obsoleto) sub.appendChild(el('span', null, 'dia.obsoleto'));
    else if (d && d.divergenzaPct != null) {
      sub.appendChild(el('span', null, 'dia.scarto')); sub.appendChild(document.createTextNode(' ' + pct(d.divergenzaPct) + ' · '));
      sub.appendChild(el('span', null, 'dia.soglia')); sub.appendChild(document.createTextNode(' ' + d.sogliaPct + '%'));
    }
    if (dia.via) { if (sub.firstChild) sub.appendChild(document.createTextNode(' · ')); sub.appendChild(el('span', null, 'dia.via')); sub.appendChild(document.createTextNode(' ' + dia.via)); }
    if (sub.firstChild) box.appendChild(sub);
    box.appendChild(el('p', 'dia-sub', 'dia.nota'));
    if (d && d.divergenza === true) box.classList.add('dia-div');
    return box;
  }
  function divItem(d) {
    var li = el('li', 'dia-note'); li.setAttribute('data-dia', '1');
    var st = el('span', 'kira-st nd', 'dia.info');
    var tx = el('span'); tx.appendChild(el('b', 'dia-flag', 'dia.divTitolo')); tx.appendChild(document.createTextNode(' · ' + pct(d.divergenzaPct) + ' (')); tx.appendChild(el('span', null, 'dia.soglia')); tx.appendChild(document.createTextNode(' ' + d.sogliaPct + '%). ')); tx.appendChild(el('span', null, 'dia.divTesto'));
    li.appendChild(st); li.appendChild(tx); return li;
  }

  /* --- scheda K.I.R.A. --- */
  var kout = document.getElementById('kira-out');
  function scanKira() {
    if (!kout) return;
    var card = kout.querySelector('.kira-card'); if (!card || card.getAttribute('data-dia-done')) return;
    var code = card.querySelector('code'); var mint = code && code.textContent.trim(); if (!B58.test(mint || '')) return;
    card.setAttribute('data-dia-done', '1');
    load(mint).then(function (d) {
      if (!d || !d.ok || !card.isConnected) return;
      var list = card.querySelector('.kira-list'); if (!list) return;
      list.parentNode.insertBefore(build(d), list);
      if (d.divergenza === true) list.appendChild(divItem(d));
    });
  }
  if (kout) new MutationObserver(scanKira).observe(kout, { childList: true, subtree: true });

  /* --- dettaglio token (drawer) --- */
  var dbody = document.getElementById('d-body');
  function scanDrawer() {
    if (!dbody) return;
    var kv = dbody.querySelector('.kv'); if (!kv || dbody.querySelector('[data-dia]')) return;
    var p = dbody.querySelector('p.muted'); var mint = p && p.textContent.split(' · ')[0].trim(); if (!B58.test(mint || '')) return;
    var key = mint; dbody.setAttribute('data-dia-mint', key);
    load(mint).then(function (d) {
      if (!d || !d.ok || dbody.getAttribute('data-dia-mint') !== key || dbody.querySelector('[data-dia]')) return;
      var k2 = dbody.querySelector('.kv'); if (k2) k2.parentNode.insertBefore(build(d), k2);
    });
  }
  if (dbody) new MutationObserver(scanDrawer).observe(dbody, { childList: true });
})();
