/* Velvet Ciclo · interfaccia. Vanilla JS, nessuna rete, nessun tracker. © ZDOS1.3 · MIT */
(function () {
  'use strict';
  var E = self.CicloEngine, DB = self.CicloDB, C = self.CicloCrypto;
  var $ = function (s) { return document.querySelector(s); };
  var main = $('#main');
  var S = { days: new Map(), settings: E.cleanSettings({}), an: null, onboarded: false, lock: null, today: E.todayS(), cal: null, view: null, locked: false };
  var SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- utilità DOM ---------- */
  function h(tag, props) {
    var el = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    apply(el, props, kids); return el;
  }
  function sv(tag, props) {
    var el = document.createElementNS(SVGNS, tag), kids = Array.prototype.slice.call(arguments, 2);
    apply(el, props, kids); return el;
  }
  function apply(el, props, kids) {
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k]; if (v === null || v === undefined || v === false) return;
      if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.setAttribute('class', v);
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.forEach(function add(c) {
      if (Array.isArray(c)) return c.forEach(add);
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  var toastT;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3800); }
  function dateOf(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
  var fDay = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long' });
  var fDayS = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
  var fLong = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  var fMonth = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
  function dl(s) { return fDay.format(dateOf(s)); }
  function dls(s) { return fDayS.format(dateOf(s)); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  /* ---------- dati ---------- */
  function recompute() {
    S.today = E.todayS();
    var pd = []; S.days.forEach(function (d) { if (d.period) pd.push(d.date); });
    S.an = E.analyze(pd, S.settings, S.today);
  }
  async function loadAll() {
    var rows = await DB.allDays(), st = await DB.getMeta('settings');
    S.days = new Map(); rows.forEach(function (r) { var d = E.cleanDay(r); if (d) S.days.set(d.date, d); });
    S.settings = E.cleanSettings(st); S.onboarded = !!(await DB.getMeta('onboarded'));
    S.lock = (await DB.getMeta('lock')) || null;
    recompute();
  }
  function isEmpty(d) { return !d.period && !d.flow && !d.symptoms.length && !d.moods.length && !d.note; }
  function getDay(date) { return S.days.get(date) || { date: date, period: false, flow: 0, symptoms: [], moods: [], note: '' }; }
  async function saveDay(d) {
    d = E.cleanDay(d);
    if (isEmpty(d)) { S.days.delete(d.date); await DB.delDay(d.date); } else { S.days.set(d.date, d); await DB.putDay(d); }
    recompute();
    if (S.view && S.view.refresh) S.view.refresh();
    syncReminders();
  }
  async function saveSettings() { S.settings = E.cleanSettings(S.settings); await DB.setMeta('settings', S.settings); recompute(); syncReminders(); }

  /* ---------- routing ---------- */
  var ROUTES = { oggi: vOggi, calendario: vCalendario, dati: vDati, altro: vAltro, impostazioni: vImpostazioni, sicurezza: vSicurezza, privacy: vPrivacy, salute: vSalute, extra: vExtra, info: vInfo };
  var TABOF = { impostazioni: 'altro', sicurezza: 'altro', privacy: 'altro', salute: 'altro', extra: 'altro', info: 'altro' };
  function route() {
    if (S.locked) return;
    var r = (location.hash.replace(/^#\/?/, '') || 'oggi').split('?')[0];
    if (!ROUTES[r]) r = 'oggi';
    S.today = E.todayS();
    $('#tabs').hidden = !S.onboarded; $('#lockNow').hidden = !(S.onboarded && S.lock);
    if (!S.onboarded) { S.view = null; return vOnboarding(); }
    Array.prototype.forEach.call(document.querySelectorAll('#tabs a'), function (a) {
      if (a.dataset.r === (TABOF[r] || r)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    clear(main); S.view = null;
    var v = ROUTES[r](); main.appendChild(v.el || v); S.view = v.refresh ? v : null;
    document.title = 'Velvet Ciclo · ' + r.charAt(0).toUpperCase() + r.slice(1);
    window.scrollTo(0, 0);
  }
  function back(to, label) { return h('p', null, h('a', { href: '#/' + to }, '← ' + (label || 'Indietro'))); }

  /* ---------- editor del giorno ---------- */
  var FLOW_LABELS = ['Nessuno', 'Leggero', 'Medio', 'Abbondante'];
  function chipSet(items, selected, cls, onToggle) {
    var box = h('div', { class: 'chips', role: 'group' });
    items.forEach(function (it) {
      var b = h('button', { type: 'button', class: 'chip ' + cls, 'aria-pressed': selected(it) ? 'true' : 'false', text: it, onclick: function () { onToggle(it); b.setAttribute('aria-pressed', selected(it) ? 'true' : 'false'); } });
      box.appendChild(b);
    });
    return box;
  }
  function sw(label, on, fn) {
    var b = h('button', { type: 'button', class: 'sw', role: 'switch', 'aria-checked': on ? 'true' : 'false' }, h('span', { text: label }), h('i'));
    b.addEventListener('click', function () { var n = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', n ? 'true' : 'false'); fn(n); });
    return b;
  }
  function dayEditor(date) {
    var d = getDay(date), wrap = h('div'), t;
    function commit() { return saveDay(d); }
    var swPeriod = sw('Giorno di mestruazioni', d.period, function (v) { d.period = v; if (!v) { d.flow = 0; flowBox.replaceWith((flowBox = mkFlow())); } commit(); });
    function mkFlow() {
      var box = h('div', { class: 'chips', role: 'group', 'aria-label': 'Flusso' });
      FLOW_LABELS.forEach(function (l, i) {
        box.appendChild(h('button', { type: 'button', class: 'chip f', 'aria-pressed': d.flow === i ? 'true' : 'false', text: l, onclick: function () {
          d.flow = i; if (i > 0 && !d.period) { d.period = true; swPeriod.setAttribute('aria-checked', 'true'); }
          Array.prototype.forEach.call(box.children, function (c, j) { c.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); commit(); } }));
      });
      return box;
    }
    var flowBox = mkFlow();
    function toggler(key) { return function (v) { var i = d[key].indexOf(v); if (i >= 0) d[key].splice(i, 1); else d[key].push(v); commit(); }; }
    var note = h('textarea', { maxlength: '600', rows: '3', placeholder: 'Note solo per te (restano sul dispositivo)', 'aria-label': 'Note' }); note.value = d.note;
    note.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { d.note = note.value; commit(); }, 500); });
    note.addEventListener('blur', function () { clearTimeout(t); if (d.note !== note.value) { d.note = note.value; commit(); } });
    wrap.append(swPeriod, h('h3', { text: 'Flusso' }), flowBox,
      h('h3', { text: 'Sintomi' }), chipSet(E.SYMPTOMS, function (x) { return d.symptoms.indexOf(x) >= 0; }, 's', toggler('symptoms')),
      h('h3', { text: 'Umore' }), chipSet(E.MOODS, function (x) { return d.moods.indexOf(x) >= 0; }, 'm', toggler('moods')),
      h('h3', { text: 'Note' }), note);
    return wrap;
  }

  /* ---------- Oggi ---------- */
  function ring(an) {
    var R = 52, Cc = 2 * Math.PI * R, L = an.cycleLen, svg = sv('svg', { class: 'ring', viewBox: '0 0 128 128', role: 'img', 'aria-label': an.cycleDay ? 'Giorno ' + an.cycleDay + ' del ciclo' : 'Ciclo' });
    function arc(a, b, col, w) { return sv('circle', { cx: 64, cy: 64, r: R, fill: 'none', stroke: col, 'stroke-width': w, 'stroke-dasharray': ((b - a) * Cc).toFixed(2) + ' ' + Cc.toFixed(2), 'stroke-dashoffset': (-a * Cc).toFixed(2), transform: 'rotate(-90 64 64)' }); }
    svg.appendChild(sv('circle', { cx: 64, cy: 64, r: R, fill: 'none', stroke: 'rgba(127,127,127,.25)', 'stroke-width': 10 }));
    if (an.last) {
      var P = Math.min(an.periodLen, L), ov = L - an.luteal;
      svg.appendChild(arc(0, P / L, 'var(--per)', 10));
      svg.appendChild(arc(Math.max(0, (ov - 5) / L), Math.min(1, (ov + 1) / L), 'var(--teal)', 10));
      var pos = Math.min(Math.max((an.cycleDay - 0.5) / L, 0), 1), ang = pos * 2 * Math.PI - Math.PI / 2;
      svg.appendChild(sv('circle', { cx: 64 + R * Math.cos(ang), cy: 64 + R * Math.sin(ang), r: 7, fill: 'var(--gold)', stroke: 'var(--bg)', 'stroke-width': 2 }));
      svg.appendChild(sv('text', { x: 64, y: 58, 'font-size': 12, style: 'fill:var(--muted)' }, 'giorno'));
      svg.appendChild(sv('text', { x: 64, y: 84, 'font-size': 28, 'font-weight': 700, 'font-family': 'Georgia,serif' }, String(an.cycleDay)));
    }
    return svg;
  }
  var PHASE = {
    mestruazioni: 'Mestruazioni', ritardo: 'Oltre la data stimata', fertile: 'Finestra fertile (stima)', ovulazione: 'Ovulazione stimata oggi',
    follicolare: 'Prima dell’ovulazione (stima)', luteale: 'Dopo l’ovulazione (stima)'
  };
  function heroContent(an) {
    var box = h('div');
    if (!an.last) {
      box.append(h('h1', { text: 'Segna il primo giorno' }), h('p', { class: 'muted', text: 'Appena segni l’inizio delle mestruazioni compaiono le previsioni.' }));
      return box;
    }
    if (an.late > 45) {
      box.append(h('h1', { text: 'Dati da aggiornare' }), h('p', { class: 'muted', text: 'L’ultimo inizio registrato è del ' + dl(an.last.start) + '. Segna le ultime mestruazioni per avere stime aggiornate.' }));
      return box;
    }
    var title = PHASE[an.phase] + (an.phase === 'mestruazioni' ? ' · giorno ' + an.periodDay : '');
    if (an.phase === 'ritardo') title = plural(an.late, 'giorno', 'giorni') + ' oltre la data stimata';
    box.appendChild(h('h1', { text: title }));
    box.appendChild(h('p', { text: 'Giorno ' + an.cycleDay + ' del ciclo' }));
    if (an.ongoing || an.phase !== 'ritardo') {
      var c = an.current, until = an.daysToNext;
      if (!an.ongoing) {
        box.appendChild(h('p', null, 'Prossime mestruazioni: ', h('b', { text: until === 0 ? 'oggi (stima)' : 'tra ' + plural(until, 'giorno', 'giorni') }), ' ', h('span', { class: 'tag est', text: 'stima' })));
        box.appendChild(h('p', { class: 'note', text: 'Intorno al ' + dl(c.nextStart) + (an.spread ? ' (tra il ' + dls(c.nextEarliest) + ' e il ' + dls(c.nextLatest) + ')' : '') }));
      } else {
        box.appendChild(h('p', { class: 'note', text: 'Prossimo ciclo stimato dal ' + dl(c.nextStart) + ' · ' + an.cycleLen + ' giorni di media.' }));
      }
    }
    return box;
  }
  function vOggi() {
    var el = h('div'), hero = h('div', { class: 'card hero' }), heroTxt = h('div'), msgs = h('div'), btnBox = h('div');
    function refresh() {
      var an = S.an; clear(hero); clear(heroTxt); clear(msgs); clear(btnBox);
      hero.append(ring(an), heroTxt); heroTxt.appendChild(heroContent(an));
      if (an.late > 0 && an.late <= 45) msgs.appendChild(h('div', { class: 'alert', text: 'I cicli possono variare di qualche giorno per molte ragioni. Se il ritardo ti preoccupa o hai dubbi, parlane con un medico o un consultorio.' }));
      var due = E.dueReminders(an, S.settings.remind, S.today);
      due.forEach(function (r) { msgs.appendChild(h('div', { class: 'alert', text: 'Promemoria: ' + r.text })); });
      var d = getDay(S.today);
      btnBox.appendChild(h('button', { type: 'button', class: 'btn block ' + (d.period ? '' : 'pri'), 'aria-pressed': d.period ? 'true' : 'false', text: d.period ? 'Oggi segnato come giorno di mestruazioni · tocca per togliere' : 'Oggi ho le mestruazioni',
        onclick: function () { var x = getDay(S.today); x.period = !x.period; if (!x.period) x.flow = 0; saveDay(x).then(function () { rebuildEditor(); }); } }));
    }
    var ed = h('div', { class: 'card' }), edWrap = h('div');
    function rebuildEditor() { clear(edWrap); edWrap.appendChild(dayEditor(S.today)); }
    ed.append(h('h2', { text: 'Come stai oggi?' }), h('p', { class: 'note', text: fLong.format(dateOf(S.today)) }), edWrap);
    rebuildEditor();
    el.append(hero, msgs, btnBox, ed,
      h('div', { class: 'card' }, h('details', null, h('summary', { text: 'Come vengono calcolate le stime' }),
        h('p', { class: 'note', text: 'Metodo del calendario: la durata del ciclo è la media degli ultimi cicli registrati (fino a 6; con meno di 3 cicli si usa anche il valore che hai indicato all’inizio). L’ovulazione è stimata 14 giorni prima del ciclo successivo e la finestra fertile va da 5 giorni prima a 1 giorno dopo. Stress, malattie, allattamento, contraccettivi ormonali, età e molto altro cambiano i tempi: nessun calcolo è sicuro.' }),
        h('p', { class: 'note' }, h('b', { text: 'Non è un metodo contraccettivo e non è un dispositivo medico. ' }), 'Per consigli di salute rivolgiti a un medico o a un consultorio.'))));
    refresh();
    return { el: el, refresh: refresh };
  }

  /* ---------- Calendario ---------- */
  function vCalendario() {
    var t = dateOf(S.today); if (!S.cal) S.cal = { y: t.getFullYear(), m: t.getMonth() };
    var el = h('div'), head = h('div', { class: 'cal-head' }), grid = h('div', { class: 'cal', role: 'grid' });
    function shift(n) { S.cal.m += n; if (S.cal.m < 0) { S.cal.m = 11; S.cal.y--; } if (S.cal.m > 11) { S.cal.m = 0; S.cal.y++; } refresh(); }
    function refresh() {
      clear(head); clear(grid);
      var y = S.cal.y, m = S.cal.m, first = new Date(y, m, 1), nd = new Date(y, m + 1, 0).getDate(), off = (first.getDay() + 6) % 7;
      head.append(h('button', { type: 'button', 'aria-label': 'Mese precedente', text: '‹', onclick: function () { shift(-1); } }), h('h2', { text: fMonth.format(first) }), h('button', { type: 'button', 'aria-label': 'Mese successivo', text: '›', onclick: function () { shift(1); } }));
      ['L', 'M', 'M', 'G', 'V', 'S', 'D'].forEach(function (w) { grid.appendChild(h('div', { class: 'wd', 'aria-hidden': 'true', text: w })); });
      for (var i = 0; i < off; i++) grid.appendChild(h('div', { class: 'cell blank' }));
      var pad = function (n) { return (n < 10 ? '0' : '') + n; };
      var ds0 = y + '-' + pad(m + 1) + '-01', ds1 = y + '-' + pad(m + 1) + '-' + pad(nd), mk = E.markers(S.an, ds0, ds1);
      for (var d = 1; d <= nd; d++) {
        var ds = y + '-' + pad(m + 1) + '-' + pad(d), day = S.days.get(ds), mm = mk[ds] || {}, cls = ['cell'], lab = [fDay.format(new Date(y, m, d))];
        if (day && day.period) { cls.push('per'); lab.push('mestruazioni'); }
        else if (mm.predPeriod) { cls.push('pred'); lab.push('mestruazioni previste (stima)'); }
        if (mm.fertile) { cls.push('fer'); lab.push('finestra fertile (stima)'); }
        if (mm.ovulation) { cls.push('ovu'); lab.push('ovulazione stimata'); }
        if (day && (day.symptoms.length || day.moods.length || day.note || day.flow)) { cls.push('logged'); lab.push('con annotazioni'); }
        if (ds === S.today) { cls.push('today'); lab.push('oggi'); }
        (function (ds) { grid.appendChild(h('button', { type: 'button', class: cls.join(' '), 'aria-label': lab.join(', '), text: String(d), onclick: function () { openSheet(ds); } })); })(ds);
      }
    }
    el.append(head, grid,
      h('div', { class: 'legend' }, h('span', null, h('i', { class: 'l1' }), 'mestruazioni'), h('span', null, h('i', { class: 'l2' }), 'previste (stima)'), h('span', null, h('i', { class: 'l3' }), 'finestra fertile (stima)'), h('span', null, h('i', { class: 'l4' }), 'ovulazione (stima)')),
      h('p', { class: 'note', text: 'Tocca un giorno per segnare mestruazioni, sintomi, umore e note. Le previsioni sono stime col metodo del calendario: non sono un metodo contraccettivo.' }));
    refresh();
    return { el: el, refresh: refresh };
  }
  function openSheet(date) {
    var dlg = $('#sheet'); clear(dlg);
    var P = S.an.periodLen;
    dlg.append(
      h('div', { class: 'dh' }, h('h2', { id: 'sheetTitle', text: fLong.format(dateOf(date)) }), h('button', { type: 'button', 'aria-label': 'Chiudi', text: '✕', onclick: function () { dlg.close(); } })),
      dayEditor(date),
      h('button', { type: 'button', class: 'btn block', style: 'margin-top:14px', text: 'Segna ' + plural(P, 'giorno', 'giorni') + ' di mestruazioni da qui', onclick: async function () {
        for (var i = 0; i < P; i++) { var ds = E.toS(E.toN(date) + i), x = getDay(ds); x.period = true; await saveDay(x); }
        dlg.close(); toast('Segnati ' + plural(P, 'giorno', 'giorni') + ' dal ' + dl(date) + '.');
      } }));
    if (!dlg.open) dlg.showModal();
  }
  $('#sheet').addEventListener('click', function (e) { if (e.target === this) this.close(); });

  /* ---------- Dati ---------- */
  function lineChart(vals, avg, unit) {
    var W = 320, Hh = 150, pl = 30, pr = 10, pt = 14, pb = 22, n = vals.length;
    var lo = Math.min.apply(null, vals.concat([avg])) - 3, hi = Math.max.apply(null, vals.concat([avg])) + 3;
    var X = function (i) { return n === 1 ? W / 2 : pl + i * (W - pl - pr) / (n - 1); };
    var Y = function (v) { return pt + (hi - v) * (Hh - pt - pb) / (hi - lo); };
    var svg = sv('svg', { class: 'chart', viewBox: '0 0 ' + W + ' ' + Hh, role: 'img', 'aria-label': 'Durata dei cicli: ' + vals.join(', ') + ' giorni' });
    [Math.ceil(lo), Math.round((lo + hi) / 2), Math.floor(hi)].forEach(function (v) {
      svg.appendChild(sv('line', { x1: pl, x2: W - pr, y1: Y(v), y2: Y(v), stroke: 'rgba(127,127,127,.25)', 'stroke-width': 1 }));
      svg.appendChild(sv('text', { x: pl - 5, y: Y(v) + 3, 'text-anchor': 'end' }, String(v)));
    });
    svg.appendChild(sv('line', { x1: pl, x2: W - pr, y1: Y(avg), y2: Y(avg), stroke: 'var(--gold)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }));
    svg.appendChild(sv('text', { x: W - pr, y: Y(avg) - 4, 'text-anchor': 'end', style: 'fill:var(--gold)' }, 'media ' + avg.toFixed(1)));
    if (n > 1) svg.appendChild(sv('polyline', { points: vals.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' '), fill: 'none', stroke: 'var(--rose)', 'stroke-width': 2 }));
    vals.forEach(function (v, i) {
      svg.appendChild(sv('circle', { cx: X(i), cy: Y(v), r: 4, fill: 'var(--rose)' }));
      if (n <= 12) svg.appendChild(sv('text', { x: X(i), y: Y(v) - 8, 'text-anchor': 'middle', style: 'fill:var(--text)' }, String(v)));
    });
    return svg;
  }
  function vDati() {
    var el = h('div'), an = S.an;
    var cyc = an.cycles, validC = cyc.filter(function (c) { return c.valid; });
    var reg = an.sd === null ? 'servono almeno 3 cicli' : (an.sd <= 2 ? 'poca variazione' : an.sd <= 4 ? 'variazione moderata' : 'variazione ampia');
    el.append(h('h1', { text: 'I tuoi dati' }));
    el.append(h('div', { class: 'card' }, h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', { text: an.last ? an.avgCycle.toFixed(1) : '–' }), h('span', { text: 'giorni di ciclo, media' })),
      h('div', { class: 'stat' }, h('b', { text: an.last ? an.avgPeriod.toFixed(1) : '–' }), h('span', { text: 'giorni di mestruazioni, media' })),
      h('div', { class: 'stat' }, h('b', { text: an.minCycle !== null ? an.minCycle + '–' + an.maxCycle : '–' }), h('span', { text: 'ciclo più corto e più lungo' })),
      h('div', { class: 'stat' }, h('b', { text: an.sd === null ? '–' : '±' + an.sd.toFixed(1) }), h('span', { text: reg })))));
    el.appendChild(h('p', { class: 'note', text: 'La media considera gli ultimi 6 cicli tra ' + E.MIN_CYCLE + ' e ' + E.MAX_CYCLE + ' giorni. Cicli registrati: ' + validC.length + '.' }));
    var chartCard = h('div', { class: 'card' }, h('h2', { text: 'Durata dei cicli' }));
    if (validC.length >= 2) chartCard.appendChild(lineChart(validC.slice(-12).map(function (c) { return c.len; }), an.avgCycle)); else chartCard.appendChild(h('p', { class: 'muted', text: 'Il grafico compare dopo almeno 2 cicli completi (cioè 3 inizi di mestruazioni).' }));
    el.appendChild(chartCard);
    var done = an.periods.filter(function (p, i) { return !(an.ongoing && i === an.periods.length - 1); });
    if (done.length >= 2) el.appendChild(h('div', { class: 'card' }, h('h2', { text: 'Durata delle mestruazioni' }), lineChart(done.slice(-12).map(function (p) { return p.len; }), an.avgPeriod)));
    var hist = h('ul', { class: 'hist' });
    an.periods.slice().reverse().forEach(function (p, i, arr) {
      var idx = an.periods.length - 1 - i, c = idx > 0 ? an.cycles[idx - 1] : null, nxt = an.cycles[idx];
      hist.appendChild(h('li', null, h('span', null, h('b', { text: dl(p.start) }), h('br'), h('small', { text: 'mestruazioni: ' + plural(p.len, 'giorno', 'giorni') })),
        h('span', { text: nxt ? plural(nxt.len, 'giorno', 'giorni') + (nxt.valid ? '' : ' (fuori media)') : (an.ongoing && idx === an.periods.length - 1 ? 'in corso' : 'ciclo aperto') })));
    });
    el.appendChild(h('div', { class: 'card' }, h('h2', { text: 'Storico' }), an.periods.length ? hist : h('p', { class: 'muted', text: 'Nessun periodo registrato.' })));
    // sintomi
    var cnt = {}; S.days.forEach(function (d) { d.symptoms.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; }); });
    var keys = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 5), max = keys.length ? cnt[keys[0]] : 1;
    var sc = h('div', { class: 'card' }, h('h2', { text: 'Sintomi più annotati' }));
    if (!keys.length) sc.appendChild(h('p', { class: 'muted', text: 'Quando annoti dei sintomi, qui vedi quali tornano più spesso.' }));
    keys.forEach(function (k) { sc.appendChild(h('div', { style: 'margin:8px 0' }, h('span', { text: k + ' · ' + plural(cnt[k], 'giorno', 'giorni') }), h('div', { class: 'bar', style: 'width:' + Math.round(100 * cnt[k] / max) + '%' }))); });
    el.appendChild(sc);
    el.appendChild(h('p', { class: 'note', text: 'Se noti cicli molto irregolari, dolori forti o sanguinamenti insoliti, parlane con un medico: questi dati possono aiutarti a spiegarlo.' }));
    return el;
  }

  /* ---------- Altro e pagine ---------- */
  function li(href, title, sub) { return h('a', { href: '#/' + href }, h('span', null, title, h('span', { class: 'sub', text: sub })), h('span', { 'aria-hidden': 'true', text: '›' })); }
  function vAltro() {
    return h('div', null, h('h1', { text: 'Altro' }),
      h('div', { class: 'card list' },
        li('impostazioni', 'Impostazioni e promemoria', 'Durata media, promemoria sul dispositivo'),
        li('sicurezza', 'Sicurezza e backup', 'PIN, esporta e importa cifrato, cancella tutto'),
        li('privacy', 'Privacy', 'Cosa resta sul dispositivo e cosa non viene mai inviato'),
        li('salute', 'Salute e fonti', 'Avvertenze e informazioni ufficiali'),
        li('extra', 'Programmi di terze parti', 'Learn & earn di altri siti, senza legami con i tuoi dati'),
        li('info', 'Informazioni', 'Chi lo ha fatto, licenza, versione')));
  }
  function numField(label, id, get, set, lo, hi, hint) {
    var inp = h('input', { type: 'number', inputmode: 'numeric', min: lo, max: hi, id: 'f_' + id }); inp.value = get();
    inp.addEventListener('change', function () { var v = Math.round(+inp.value); if (!(v >= lo && v <= hi)) { inp.value = get(); toast('Valore tra ' + lo + ' e ' + hi + '.'); return; } set(v); saveSettings(); toast('Salvato.'); });
    return h('div', null, h('label', { class: 'f', for: 'f_' + id, text: label }), inp, hint ? h('p', { class: 'note', text: hint }) : null);
  }
  function vImpostazioni() {
    var el = h('div'), r = S.settings.remind;
    el.append(back('altro'), h('h1', { text: 'Impostazioni' }),
      h('div', { class: 'card' }, h('h2', { text: 'Il tuo ciclo' }),
        numField('Durata media del ciclo (giorni)', 'cycleLen', function () { return S.settings.cycleLen; }, function (v) { S.settings.cycleLen = v; }, 20, 45, 'Usata finché non hai almeno 3 cicli registrati; poi contano i tuoi dati.'),
        numField('Durata media delle mestruazioni (giorni)', 'periodLen', function () { return S.settings.periodLen; }, function (v) { S.settings.periodLen = v; }, 1, 12),
        numField('Giorni tra ovulazione e mestruazioni successive', 'luteal', function () { return S.settings.luteal; }, function (v) { S.settings.luteal = v; }, 10, 16, 'Di solito 12–14 giorni. Cambialo solo se te lo ha consigliato un medico.')));
    var remBox = h('div', { class: 'card' }), nstat = h('p', { class: 'note' });
    function nstatTxt() {
      var supported = 'Notification' in self;
      nstat.textContent = !supported ? 'Questo browser non supporta le notifiche: i promemoria compaiono nella schermata Oggi.' : Notification.permission === 'granted' ? 'Notifiche consentite.' : Notification.permission === 'denied' ? 'Notifiche bloccate nelle impostazioni del browser: i promemoria compaiono nella schermata Oggi.' : 'Notifiche non ancora consentite.';
    }
    nstatTxt();
    remBox.append(h('h2', { text: 'Promemoria' }),
      h('p', { class: 'note', text: 'Sono notifiche locali, calcolate sul tuo dispositivo: nessun server le invia. Compaiono quando apri l’app e, se il browser lo permette, anche in background. Non sono garantite: per scadenze importanti usa anche un’altra sveglia.' }),
      sw('Promemoria attivi', r.on, async function (v) {
        S.settings.remind.on = v;
        if (v && 'Notification' in self && Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) {} nstatTxt(); }
        saveSettings();
      }),
      numField('Avvisami prima delle mestruazioni (giorni, 0 = solo il giorno)', 'daysBefore', function () { return S.settings.remind.daysBefore; }, function (v) { S.settings.remind.daysBefore = v; }, 0, 5),
      h('div', { style: 'margin-top:8px' }, sw('Avvisami all’inizio della finestra fertile (stima)', r.fertile, function (v) { S.settings.remind.fertile = v; saveSettings(); })),
      h('div', { style: 'margin-top:8px' }, sw('Testo discreto nelle notifiche', r.discreet, function (v) { S.settings.remind.discreet = v; saveSettings(); })),
      nstat,
      h('button', { type: 'button', class: 'btn block', style: 'margin-top:8px', text: 'Invia una notifica di prova', onclick: async function () {
        if (!('Notification' in self)) return toast('Notifiche non supportate.');
        if (Notification.permission === 'default') { try { await Notification.requestPermission(); } catch (e) {} nstatTxt(); }
        if (Notification.permission !== 'granted') return toast('Consenti le notifiche per questo sito.');
        await notify('test', 'Questa è una notifica di prova. Tutto funziona.'); toast('Notifica inviata.');
      } }));
    el.appendChild(remBox);
    return el;
  }

  /* promemoria e notifiche */
  async function notify(key, text) {
    var discreet = S.settings.remind.discreet, title = 'Velvet Ciclo', body = discreet && key !== 'test' ? 'Hai un promemoria. Apri l’app per vederlo.' : text;
    var opts = { body: body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'ciclo-' + key, data: { url: '/ciclo/' } };
    try { var reg = await navigator.serviceWorker.ready; await reg.showNotification(title, opts); } catch (e) { try { new Notification(title, opts); } catch (e2) {} }
  }
  async function syncReminders() {
    try {
      if (!S.onboarded || S.locked) return;
      var rem = S.settings.remind;
      if (rem.on && 'Notification' in self && Notification.permission === 'granted') {
        var sent = (await DB.getMeta('sent')) || {}, due = E.dueReminders(S.an, rem, S.today), changed = false;
        for (var i = 0; i < due.length; i++) if (!sent[due[i].key]) { sent[due[i].key] = S.today; changed = true; await notify(due[i].key, due[i].text); }
        if (changed) { Object.keys(sent).forEach(function (k) { if (E.toN(S.today) - E.toN(sent[k]) > 60) delete sent[k]; }); await DB.setMeta('sent', sent); }
      }
      if ('serviceWorker' in navigator) {
        var reg = await navigator.serviceWorker.ready;
        if (reg.periodicSync) {
          if (rem.on && Notification.permission === 'granted') await reg.periodicSync.register('ciclo-check', { minInterval: 12 * 3600 * 1000 });
          else await reg.periodicSync.unregister('ciclo-check');
        }
      }
    } catch (e) { /* funzione opzionale */ }
  }

  /* ---------- Sicurezza, backup, cancellazione ---------- */
  function readFile(f) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsText(f); }); }
  function vSicurezza() {
    var el = h('div'), pinCard = h('div', { class: 'card' });
    function pinUI() {
      clear(pinCard); pinCard.appendChild(h('h2', { text: 'PIN di blocco' }));
      pinCard.appendChild(h('p', { class: 'note', text: 'Il PIN chiude l’app quando la lasci per più di un minuto. È una protezione contro sguardi curiosi: non cifra i dati nel browser. Per una protezione forte usa il blocco schermo del telefono. Se dimentichi il PIN, l’unica via è cancellare i dati (o ripristinare un backup).' }));
      var a = h('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', autocomplete: 'off', id: 'pin1', 'aria-label': 'PIN' }), b = h('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', autocomplete: 'off', id: 'pin2', 'aria-label': 'Ripeti il PIN' });
      if (!S.lock) {
        pinCard.append(h('label', { class: 'f', for: 'pin1', text: 'Nuovo PIN (4–6 cifre)' }), a, h('label', { class: 'f', for: 'pin2', text: 'Ripeti il PIN' }), b,
          h('button', { type: 'button', class: 'btn pri block', style: 'margin-top:10px', text: 'Attiva il PIN', onclick: async function () {
            if (!/^\d{4,6}$/.test(a.value)) return toast('Il PIN deve avere da 4 a 6 cifre.');
            if (a.value !== b.value) return toast('I due PIN non coincidono.');
            S.lock = await C.pinHash(a.value); await DB.setMeta('lock', S.lock); $('#lockNow').hidden = false; toast('PIN attivato.'); pinUI();
          } }));
      } else {
        pinCard.append(h('p', null, h('span', { class: 'tag', text: 'PIN attivo' })), h('label', { class: 'f', for: 'pin1', text: 'PIN attuale (per toglierlo)' }), a,
          h('button', { type: 'button', class: 'btn block', style: 'margin-top:10px', text: 'Togli il PIN', onclick: async function () {
            if (!(await C.pinVerify(a.value, S.lock))) return toast('PIN errato.');
            S.lock = null; await DB.setMeta('lock', null); $('#lockNow').hidden = true; toast('PIN rimosso.'); pinUI();
          } }));
      }
    }
    pinUI();
    var pass = h('input', { type: 'password', id: 'bp1', autocomplete: 'new-password', 'aria-label': 'Passphrase' }), pass2 = h('input', { type: 'password', id: 'bp2', autocomplete: 'new-password', 'aria-label': 'Ripeti la passphrase' });
    var exp = h('div', { class: 'card' }, h('h2', { text: 'Backup cifrato' }),
      h('p', { class: 'note', text: 'Crea un file cifrato (AES-256-GCM, chiave derivata dalla tua passphrase) da conservare dove vuoi. Senza la passphrase nessuno, noi compresi, può leggerlo, e non possiamo recuperarla.' }),
      h('label', { class: 'f', for: 'bp1', text: 'Passphrase (almeno 8 caratteri)' }), pass, h('label', { class: 'f', for: 'bp2', text: 'Ripeti la passphrase' }), pass2,
      h('button', { type: 'button', class: 'btn pri block', style: 'margin-top:10px', text: 'Scarica il backup', onclick: async function () {
        if (pass.value.length < 8) return toast('La passphrase deve avere almeno 8 caratteri.');
        if (pass.value !== pass2.value) return toast('Le due passphrase non coincidono.');
        var payload = { app: 'velvet-ciclo', v: 1, exported: new Date().toISOString(), settings: S.settings, days: Array.from(S.days.values()) };
        var txt = await C.encryptBackup(payload, pass.value), blob = new Blob([txt], { type: 'application/octet-stream' }), url = URL.createObjectURL(blob);
        var a = h('a', { href: url, download: 'velvet-ciclo-' + S.today + '.vciclo' }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        pass.value = pass2.value = ''; toast('Backup scaricato (' + S.days.size + ' giorni).');
      } }));
    var file = h('input', { type: 'file', accept: '.vciclo,application/octet-stream,application/json', id: 'imf', 'aria-label': 'File di backup' }), ip = h('input', { type: 'password', id: 'imp', autocomplete: 'off', 'aria-label': 'Passphrase del backup' });
    var imp = h('div', { class: 'card' }, h('h2', { text: 'Ripristina da backup' }),
      h('p', { class: 'note', text: 'Il file viene letto e decifrato solo qui, sul dispositivo. I dati attuali verranno sostituiti.' }),
      h('label', { class: 'f', for: 'imf', text: 'File .vciclo' }), file, h('label', { class: 'f', for: 'imp', text: 'Passphrase' }), ip,
      h('button', { type: 'button', class: 'btn block', style: 'margin-top:10px', text: 'Ripristina', onclick: async function () {
        if (!file.files[0]) return toast('Scegli un file.');
        if (file.files[0].size > 8e6) return toast('File troppo grande.');
        try {
          var obj = await C.decryptBackup(await readFile(file.files[0]), ip.value);
          if (!obj || obj.app !== 'velvet-ciclo' || !Array.isArray(obj.days) || obj.days.length > 30000) throw new Error('formato');
          var days = obj.days.map(E.cleanDay).filter(Boolean), st = E.cleanSettings(obj.settings);
          if (!confirm('Sostituire i dati di questo dispositivo con il backup (' + days.length + ' giorni)?')) return;
          await DB.replaceAll(days, { settings: st, onboarded: true }); await loadAll(); ip.value = ''; file.value = ''; toast('Backup ripristinato.'); route();
        } catch (e) { toast(e.message === 'passphrase' ? 'Passphrase errata o file danneggiato.' : 'File non valido.'); }
      } }));
    var conf = h('input', { type: 'text', id: 'delc', autocomplete: 'off', placeholder: 'CANCELLA', 'aria-label': 'Scrivi CANCELLA per confermare' });
    var del = h('div', { class: 'card' }, h('h2', { text: 'Cancella tutti i dati' }),
      h('p', { class: 'note', text: 'Elimina da questo dispositivo calendario, note, impostazioni e PIN. Non si può annullare (se non da un backup).' }),
      h('label', { class: 'f', for: 'delc', text: 'Scrivi CANCELLA per confermare' }), conf,
      h('button', { type: 'button', class: 'btn danger block', style: 'margin-top:10px', text: 'Cancella tutto', onclick: async function () {
        if (conf.value.trim().toUpperCase() !== 'CANCELLA') return toast('Scrivi CANCELLA per confermare.');
        await DB.wipe(); location.hash = '#/oggi'; location.reload();
      } }));
    el.append(back('altro'), h('h1', { text: 'Sicurezza e backup' }), pinCard, exp, imp, del);
    return el;
  }

  function vPrivacy() {
    return h('div', null, back('altro'), h('h1', { text: 'Privacy' }),
      h('div', { class: 'card' },
        h('h2', { text: 'In breve' }),
        h('ul', { class: 'plain' },
          h('li', { text: 'Tutto quello che registri (date, flusso, sintomi, umore, note, impostazioni) è salvato solo in questo browser, nel database locale del dispositivo (IndexedDB).' }),
          h('li', { text: 'Non c’è nessun account, nessuna registrazione e nessun server che riceva i tuoi dati. L’app, dopo il primo caricamento, funziona anche offline.' }),
          h('li', { text: 'Nessuna analitica, nessun pixel, nessun cookie, nessun font o script di altri siti. Il sito è configurato per impedire alla pagina di inviare dati in rete.' }),
          h('li', { text: 'I dati di salute non sono mai collegati a wallet, premi o programmi di terze parti.' }),
          h('li', { text: 'Il server che ospita questa pagina registra, come ogni sito web, i normali accessi tecnici ai file (indirizzo IP e orario), senza alcun dato del ciclo.' })),
        h('h2', { text: 'Cosa significa per te', style: 'margin-top:12px' }),
        h('ul', { class: 'plain' },
          h('li', { text: 'Se cancelli i dati del sito dal browser, o in alcuni browser dopo molto tempo senza usarlo, i dati possono sparire: fai ogni tanto un backup cifrato.' }),
          h('li', { text: 'Chi può usare il tuo telefono sbloccato può aprire l’app. Il PIN opzionale aiuta, ma non sostituisce il blocco schermo.' }),
          h('li', { text: 'I link verso altri siti (salute, programmi di terze parti) li apri tu: quei siti vedono la tua visita, non i dati dell’app.' }),
          h('li', { text: 'Se esporti un backup, la sicurezza del file dipende dalla tua passphrase: scegline una lunga e non perderla.' })),
        h('p', { class: 'note', text: 'Titolare del progetto: ZDOS1.3. Dal momento che i dati non arrivano a noi, non possiamo leggerli, recuperarli o cancellarli al posto tuo: lo fai tu da Sicurezza e backup.' })));
  }

  function ext(href, text) { return h('a', { href: href, target: '_blank', rel: 'noopener noreferrer', text: text }); }
  function vSalute() {
    return h('div', null, back('altro'), h('h1', { text: 'Salute e fonti' }),
      h('div', { class: 'card' }, h('h2', { text: 'Avvertenze' }),
        h('ul', { class: 'plain' },
          h('li', null, h('b', { text: 'Velvet Ciclo non è un dispositivo medico' }), ' e non fornisce diagnosi, cure o consigli medici.'),
          h('li', null, h('b', { text: 'Non è un metodo contraccettivo' }), ': le stime di ovulazione e finestra fertile non proteggono da una gravidanza né dalle infezioni sessualmente trasmissibili.'),
          h('li', { text: 'Le previsioni sono stime col metodo del calendario e possono essere sbagliate, soprattutto con cicli irregolari.' }),
          h('li', { text: 'Per dolori forti, sanguinamenti molto abbondanti o insoliti, ritardi che ti preoccupano, o per qualsiasi dubbio, parla con un medico, un ginecologo o un consultorio. In emergenza chiama il 112.' }))),
      h('div', { class: 'card' }, h('h2', { text: 'Informazioni ufficiali' }),
        h('p', null, ext('https://www.salute.gov.it/portale/donna/homeDonna.jsp', 'Ministero della Salute · Salute della donna'), h('br'), h('small', { text: 'Pagine informative del Ministero della Salute.' })),
        h('p', null, ext('https://www.epicentro.iss.it/', 'EpiCentro · Istituto Superiore di Sanità'), h('br'), h('small', { text: 'Portale di epidemiologia per la sanità pubblica.' })),
        h('p', { class: 'note', text: 'Si aprono in una nuova scheda. Il contenuto dei siti esterni non dipende da noi.' })));
  }

  var PREMI = [
    { n: 'Superteam Earn', t: 'Solana · bounty e grant', d: 'Compiti retribuiti e grant per costruire nell’ecosistema Solana. Si lavora a un incarico e, se scelti, si viene pagati.', u: 'https://superteam.fun/earn' },
    { n: 'KuCoin Learn & Earn', t: 'Exchange · corsi con quiz', d: 'Corsi brevi con quiz su progetti e prodotti; campagne e requisiti sono indicati nella pagina e variano per Paese.', u: 'https://www.kucoin.com/learn-and-earn' },
    { n: 'Zealy', t: 'Quest di community', d: 'Piattaforma dove le community pubblicano quest; alcune hanno ricompense in cripto definite dalla community stessa.', u: 'https://zealy.io/earn' },
    { n: 'Galxe Quest', t: 'Quest e credenziali web3', d: 'Elenco di quest di progetti web3, con ricompense decise da ciascun progetto.', u: 'https://app.galxe.com/quest' }
  ];
  function vExtra() {
    var el = h('div', null, back('altro'), h('h1', { text: 'Programmi di terze parti' }),
      h('div', { class: 'card' }, h('p', { text: 'Se ti interessa imparare qualcosa sul mondo cripto, questi sono programmi di altri, attivi e ufficiali. Sono completamente separati da Velvet Ciclo.' }),
        h('div', { class: 'alert', text: 'ZDOS1.3 non assegna premi, non paga e non garantisce nulla. Compensi, requisiti, Paesi ammessi e rischi sono decisi dai singoli programmi, secondo le loro condizioni. Nessun premio dipende dai tuoi dati del ciclo, dall’uso di questa app o da un wallet. Valuta con attenzione prima di partecipare.' })));
    var card = h('div', { class: 'card' });
    PREMI.forEach(function (p) { card.appendChild(h('div', { class: 'prize' }, h('h3', null, h('span', { text: p.n }), h('span', { class: 'tag', text: p.t })), h('p', { class: 'note', text: p.d }), ext(p.u, 'Apri il sito ufficiale ↗'))); });
    el.appendChild(card);
    el.appendChild(h('p', { class: 'note', text: 'Aprendo un link lasci l’app: il sito di terzi vede la tua visita, mai i dati che hai registrato qui. Controlla sempre che l’indirizzo sia quello giusto.' }));
    return el;
  }
  function vInfo() {
    return h('div', null, back('altro'), h('h1', { text: 'Informazioni' }),
      h('div', { class: 'card' }, h('p', { text: 'Velvet Ciclo è un progetto di ZDOS1.3: un calendario del ciclo semplice, privato e gratuito. Grafica, testi e codice sono originali.' }),
        h('p', { class: 'note', text: 'Versione 1.0 · codice sotto licenza MIT · funziona offline · nessun tracciamento.' }),
        h('p', { class: 'note', text: 'Contenuti per tutte le persone che hanno il ciclo, senza distinzioni. Nessun contenuto per adulti in questo strumento.' }),
        h('p', null, ext('https://x-zdos.it/legale/privacy/', 'Informativa generale ZDOS1.3 ↗'))));
  }

  /* ---------- Onboarding ---------- */
  function vOnboarding() {
    clear(main); $('#tabs').hidden = true;
    var step = 0, el = h('div', { class: 'onb' });
    main.appendChild(el);
    function intro() {
      clear(el);
      var logo = sv('svg', { class: 'logo', viewBox: '0 0 32 32', 'aria-hidden': 'true' }, sv('circle', { cx: 16, cy: 16, r: 15, fill: 'var(--logo-bg)' }), sv('path', { d: 'M21.5 7.2a9.4 9.4 0 1 0 3.3 12.9A8.2 8.2 0 0 1 21.5 7.2z', fill: 'var(--logo-fg)' }));
      var chk = h('input', { type: 'checkbox', id: 'ok1', style: 'width:22px;height:22px;flex:none' });
      var go = h('button', { type: 'button', class: 'btn pri block', text: 'Continua', disabled: true, onclick: form });
      chk.addEventListener('change', function () { go.disabled = !chk.checked; });
      el.append(logo, h('h1', { text: 'Velvet Ciclo' }), h('p', { text: 'Un calendario del ciclo che resta tuo. Segni le mestruazioni, come stai, e vedi stime su prossimo ciclo e finestra fertile.' }),
        h('div', { class: 'card' }, h('ul', { class: 'plain' },
          h('li', null, h('b', { text: 'Privato: ' }), 'i dati restano solo su questo dispositivo. Nessun account, nessun tracciamento.'),
          h('li', null, h('b', { text: 'Stime, non certezze: ' }), 'metodo del calendario, può sbagliare.'),
          h('li', null, h('b', { text: 'Non è un metodo contraccettivo' }), ' né un dispositivo medico. Per dubbi di salute parla con un medico o un consultorio.'))),
        h('label', { style: 'display:flex;gap:12px;align-items:flex-start;margin:12px 0' }, chk, h('span', { text: 'Ho capito: sono stime, non un uso medico né contraccettivo.' })), go);
    }
    function form() {
      clear(el);
      var cl = h('input', { type: 'number', inputmode: 'numeric', min: 20, max: 45, value: '28', id: 'o1' }), pl = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 12, value: '5', id: 'o2' });
      var dt = h('input', { type: 'date', id: 'o3', max: S.today }), skip = h('input', { type: 'checkbox', id: 'o4', style: 'width:22px;height:22px;flex:none' });
      var save = h('button', { type: 'button', class: 'btn pri block', style: 'margin-top:14px', text: 'Inizia', onclick: async function () {
        var c = Math.round(+cl.value), p = Math.round(+pl.value);
        if (!(c >= 20 && c <= 45)) return toast('Durata del ciclo: tra 20 e 45 giorni.');
        if (!(p >= 1 && p <= 12)) return toast('Durata delle mestruazioni: tra 1 e 12 giorni.');
        if (!skip.checked) {
          if (!dt.value || !E.validDate(dt.value)) return toast('Inserisci la data o spunta “non lo ricordo”.');
          if (dt.value > S.today) return toast('La data non può essere nel futuro.');
          if (E.toN(S.today) - E.toN(dt.value) > 400) return toast('La data è troppo vecchia: inserisci l’ultima che ricordi.');
        }
        S.settings = E.cleanSettings({ cycleLen: c, periodLen: p, luteal: 14, remind: { on: false, daysBefore: 2, fertile: false, discreet: true } });
        await DB.setMeta('settings', S.settings);
        if (!skip.checked) for (var i = 0; i < p; i++) { var ds = E.toS(E.toN(dt.value) + i); if (ds <= S.today) await DB.putDay(E.cleanDay({ date: ds, period: true })); }
        await DB.setMeta('onboarded', true);
        try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) {}
        await loadAll(); location.hash = '#/oggi'; route();
        toast('Tutto pronto. Per ricevere promemoria vai in Altro › Impostazioni.');
      } });
      el.append(h('h1', { text: 'Qualche dato per iniziare' }), h('p', { class: 'note', text: 'Se non sei sicura o sicuro dei valori lascia quelli proposti: l’app si adatta man mano che registri i cicli.' }),
        h('label', { class: 'f', for: 'o1', text: 'Durata media del ciclo (giorni, dall’inizio di una mestruazione alla successiva)' }), cl,
        h('label', { class: 'f', for: 'o2', text: 'Durata media delle mestruazioni (giorni)' }), pl,
        h('label', { class: 'f', for: 'o3', text: 'Primo giorno dell’ultima mestruazione' }), dt,
        h('label', { style: 'display:flex;gap:12px;align-items:center;margin-top:10px' }, skip, h('span', { text: 'Non lo ricordo, inizierò da oggi' })), save);
    }
    intro();
  }

  /* ---------- Blocco PIN ---------- */
  var hiddenAt = 0;
  async function showLock() {
    if (!S.lock || S.locked) return;
    S.locked = true; clear(main); S.view = null;
    var box = $('#lock'); clear(box); box.hidden = false; $('#tabs').hidden = true;
    var inp = h('input', { type: 'password', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', autocomplete: 'off', 'aria-label': 'PIN' }), msg = h('p', { class: 'note', role: 'alert', text: ' ' });
    async function tryPin() {
      var fail = (await DB.getMeta('lockFail')) || { n: 0, until: 0 }, now = Date.now();
      if (fail.until > now) { msg.textContent = 'Troppi tentativi. Riprova tra ' + Math.ceil((fail.until - now) / 1000) + ' secondi.'; return; }
      if (await C.pinVerify(inp.value, S.lock)) { await DB.setMeta('lockFail', { n: 0, until: 0 }); S.locked = false; box.hidden = true; await loadAll(); route(); syncReminders(); return; }
      fail.n++; if (fail.n >= 5) { fail.until = now + Math.min(300, 15 * Math.pow(2, fail.n - 5)) * 1000; }
      await DB.setMeta('lockFail', fail); inp.value = ''; msg.textContent = 'PIN errato.';
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') tryPin(); });
    box.append(h('div', { class: 'box' }, h('h1', { text: 'Velvet Ciclo' }), h('p', { class: 'muted', text: 'Inserisci il PIN per aprire.' }), inp, msg, h('button', { type: 'button', class: 'btn pri block', text: 'Apri', onclick: tryPin })));
    inp.focus();
  }
  $('#lockNow').addEventListener('click', showLock);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) hiddenAt = Date.now();
    else if (S.onboarded) {
      if (S.lock && !S.locked && hiddenAt && Date.now() - hiddenAt > 60000) showLock();
      else if (!S.locked) { var t = E.todayS(); if (t !== S.today) { recompute(); route(); } syncReminders(); }
    }
  });
  window.addEventListener('hashchange', route);

  /* ---------- avvio ---------- */
  async function start() {
    if ('serviceWorker' in navigator) { try { await navigator.serviceWorker.register('sw.js', { scope: '/ciclo/' }); } catch (e) {} }
    try { await loadAll(); } catch (e) { main.appendChild(h('p', { class: 'card', text: 'Questo browser non permette di salvare i dati sul dispositivo (modalità privata?). Prova a uscire dalla navigazione in incognito.' })); return; }
    if (S.lock && S.onboarded) { await showLock(); return; }
    route(); syncReminders();
  }
  start();
})();
