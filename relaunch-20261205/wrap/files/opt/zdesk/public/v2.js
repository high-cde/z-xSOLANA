/* ZDESK v2 · viste K.I.R.A., Dom-Coin, Brief IA, Pro + accesso wallet. Sola lettura. © 2026 ZDOS1.3 · P.IVA 11040550961 */
(function () {
  'use strict';
  var BASE = (typeof window.ZDESK_BASE === 'string' && window.ZDESK_BASE) ? window.ZDESK_BASE : '';
  var TITLES = { domcoin: 'Dom-Coin L$D', aibrief: 'Brief IA', kira: 'K.I.R.A.', pro: 'Pro', copytrader: 'Copy (simulazione)', radar: 'Radar' };
  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function getJson(u) { return fetch(u, { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { return r.json().then(function (j) { j.__status = r.status; return j; }); }); }
  function rome(iso) { try { return new Date(iso).toLocaleString('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'medium', timeStyle: 'short' }) + ' (ora di Roma)'; } catch (e) { return iso; } }

  function onTab(tab) {
    if (TITLES[tab]) setTimeout(function () { var t = $('#page-title'); if (t) t.textContent = TITLES[tab]; document.title = TITLES[tab] + ' · ZDESK · ZDOS'; }, 0);
    if (tab === 'domcoin' && window.ZLSD) window.ZLSD.load();
    if (tab === 'aibrief' && window.ZAIBRIEF) window.ZAIBRIEF.load();
    if (tab === 'pro') proState();
    if (tab === 'kira') setTimeout(function () { var i = $('#kira-mint'); if (i) i.focus(); }, 50);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#tabs button[data-tab], [data-goto]');
    if (!b) return;
    onTab(b.getAttribute('data-tab') || b.getAttribute('data-goto'));
  });

  /* ---- K.I.R.A. ---- */
  var VCLS = { 'NESSUN RED FLAG': 'v-ok', 'OSSERVARE': 'v-warn', 'EVITARE': 'v-fail' };
  function kiraRender(d) {
    var k = d.kira || { checks: [] }, t = d.token || {};
    var h = '<article class="glass kira-card"><div class="kira-head"><div><b>' + esc(t.symbol || 'token') + '</b> <span class="hint">' + esc(t.name || '') + '</span><br><code>' + esc(d.mint) + '</code></div>' +
      '<span class="kira-verdict ' + (VCLS[k.verdict] || 'v-nd') + '">' + esc(k.verdict || 'N/D') + '</span></div>';
    h += '<p class="hint">Prezzo: ' + (t.priceUsd != null ? '$' + esc(t.priceUsd) : 'n/d') + ' · Liquidità: ' + (t.liqUsd != null ? '$' + Math.round(t.liqUsd).toLocaleString('it-IT') : 'n/d') + ' · DEX: ' + esc(t.dexId || 'n/d') + '</p><ul class="kira-list">';
    (k.checks || []).forEach(function (c) { h += '<li><span class="kira-st ' + esc(c.status) + '">' + esc(c.status === 'nd' ? 'n/d' : c.status) + '</span><span><b>' + esc(c.label) + '</b> · ' + esc(c.detail) + '</span></li>'; });
    h += '</ul><p class="kira-links hint"><a href="' + esc(d.links.solscan) + '" target="_blank" rel="noopener noreferrer">Solscan ↗</a><a href="' + esc(d.links.rugcheck) + '" target="_blank" rel="noopener noreferrer">RugCheck ↗</a><a href="' + esc(d.links.dexscreener) + '" target="_blank" rel="noopener noreferrer">DexScreener ↗</a></p>';
    h += '<p class="hint">Letto ' + esc(rome(d.checkedAt)) + (d.cached ? ' (cache 2 min)' : '') + '. ' + esc(d.nota || '') + '</p></article>';
    return h;
  }
  var kf = $('#kira-form');
  if (kf) kf.addEventListener('submit', function (e) {
    e.preventDefault();
    var m = ($('#kira-mint').value || '').trim(), out = $('#kira-out');
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m)) { out.innerHTML = '<p class="risk-warn">Mint non valido (base58, 32-44 caratteri).</p>'; return; }
    out.innerHTML = '<p class="hint">Controllo in corso…</p>';
    getJson(BASE + '/api/kira/' + encodeURIComponent(m)).then(function (d) {
      if (d.__status !== 200) { out.innerHTML = '<p class="risk-warn">' + esc(d.error || ('HTTP ' + d.__status)) + (d.pro ? ' <a href="?tab=pro">Vedi il Pro</a>' : '') + '</p>'; return; }
      out.innerHTML = kiraRender(d);
      var u = new URL(location.href); u.searchParams.set('k', m); history.replaceState(null, '', u);
    }).catch(function (err) { out.innerHTML = '<p class="risk-danger">K.I.R.A. non disponibile: ' + esc(err.message) + '</p>'; });
  });

  /* ---- Pro + accesso wallet ---- */
  function proState() {
    var st = $('#v2-pro-state'); if (!st) return;
    getJson('/api/pay/pro/status').then(function (d) {
      if (!d.autenticato) { st.textContent = 'Non hai ancora fatto l’accesso. Il Pro si lega al wallet che firma.'; return; }
      st.innerHTML = 'Wallet <code>' + esc(d.wallet.slice(0, 5) + '…' + d.wallet.slice(-4)) + '</code> · ' +
        (d.pro ? '<span class="v2-pro-on">Pro attivo</span> (' + esc(d.piano) + ') fino al ' + esc(rome(d.fino_al)) : 'nessun Pro attivo' + (d.fino_al ? ' (scaduto il ' + esc(rome(d.fino_al)) + ')' : ''));
    }).catch(function () { st.textContent = 'Stato Pro: n/d (servizio pagamenti non raggiungibile).'; });
  }
  var box = document.querySelector('#v2-login .fm-box');
  if (box && window.ZDOSFirma) window.ZDOSFirma.mount(box, function (err) { if (!err) proState(); });
  getJson(BASE + '/api/v2').then(function (d) {
    var ul = $('#v2-pro-feats'); if (!ul || !d.pro) return;
    ul.innerHTML = d.pro.features.map(function (f) { return '<li><b>' + esc(f.label) + '</b>' + (f.free ? ' <span class="hint">· gratis: ' + esc(f.free) + '</span>' : '') + '</li>'; }).join('');
  }).catch(function () {});
  // I pulsanti dei piani passano da /api/pay/pro/checkout: il Payment Link riceve il wallet (client_reference_id).
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.pro-btn[data-plan]');
    if (!a) return;
    e.preventDefault();
    var st = $('#v2-pro-state');
    getJson('/api/pay/pro/checkout?piano=' + encodeURIComponent(a.getAttribute('data-plan'))).then(function (d) {
      if (d.__status === 200 && d.url) { location.href = d.url; return; }
      if (st) st.textContent = d.errore || 'Pagamento non disponibile.';
      var l = $('#v2-login'); if (l) l.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(function () { if (st) st.textContent = 'Pagamento non disponibile: servizio non raggiungibile.'; });
  }, true);

  var start = new URLSearchParams(location.search).get('tab');
  if (start) setTimeout(function () { onTab(start); }, 0);
  var mq = new URLSearchParams(location.search).get('k');
  if (start === 'kira' && mq && kf) { $('#kira-mint').value = mq; setTimeout(function () { kf.requestSubmit ? kf.requestSubmit() : kf.dispatchEvent(new Event('submit')); }, 50); }
})();

/* toast v2: max 1 visibile, chiusura dopo 4 s, tocco per chiudere */
(function () {
  var box = document.getElementById('toasts');
  if (!box || !window.MutationObserver) return;
  new MutationObserver(function () {
    while (box.children.length > 1) box.removeChild(box.firstElementChild);
    var el = box.lastElementChild;
    if (el && !el.dataset.v2) {
      el.dataset.v2 = '1';
      el.addEventListener('click', function () { el.remove(); });
      setTimeout(function () { el.remove(); }, 4000);
    }
  }).observe(box, { childList: true });
})();
