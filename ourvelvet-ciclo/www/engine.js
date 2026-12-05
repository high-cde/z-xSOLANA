/* Velvet Ciclo · motore di calcolo (metodo del calendario). Solo stime, nessuna rete.
   Usato dalla pagina e dal service worker. © ZDOS1.3 · MIT */
(function (root) {
  'use strict';
  var DAY = 864e5;
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function toN(s) { var a = s.split('-'); return Math.round(Date.UTC(+a[0], +a[1] - 1, +a[2]) / DAY); }
  function toS(n) { return new Date(n * DAY).toISOString().slice(0, 10); }
  function todayS(d) { d = d || new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function std(a) { var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / a.length); }

  var MERGE_GAP = 2;       // giorni non segnati tra due serie ancora considerati lo stesso periodo
  var MIN_CYCLE = 18, MAX_CYCLE = 60; // cicli fuori intervallo non entrano nelle medie

  /* periodDays: array di 'YYYY-MM-DD' segnati come giorni di mestruazioni */
  function buildPeriods(periodDays) {
    var ns = {}, arr = [], i;
    for (i = 0; i < periodDays.length; i++) ns[toN(periodDays[i])] = 1;
    for (var k in ns) arr.push(+k);
    arr.sort(function (a, b) { return a - b; });
    var out = [];
    for (i = 0; i < arr.length; i++) {
      var last = out[out.length - 1];
      if (last && arr[i] - last.e - 1 <= MERGE_GAP) last.e = arr[i];
      else out.push({ s: arr[i], e: arr[i] });
    }
    return out.map(function (p) { return { start: toS(p.s), end: toS(p.e), len: p.e - p.s + 1 }; });
  }

  /* cicli completi = distanza tra due inizi consecutivi */
  function cyclesOf(periods) {
    var out = [];
    for (var i = 1; i < periods.length; i++) {
      var len = toN(periods[i].start) - toN(periods[i - 1].start);
      out.push({ start: periods[i - 1].start, next: periods[i].start, len: len, periodLen: periods[i - 1].len, valid: len >= MIN_CYCLE && len <= MAX_CYCLE });
    }
    return out;
  }

  /* settings: {cycleLen, periodLen, luteal} · today: 'YYYY-MM-DD' */
  function analyze(periodDays, settings, today) {
    settings = settings || {};
    var seedC = settings.cycleLen || 28, seedP = settings.periodLen || 5, luteal = settings.luteal || 14;
    var periods = buildPeriods(periodDays);
    var cycles = cyclesOf(periods);
    var valid = cycles.filter(function (c) { return c.valid; }).map(function (c) { return c.len; });
    var recent = valid.slice(-6);
    var avgCycle = recent.length >= 3 ? mean(recent) : mean([seedC].concat(recent));
    var sd = recent.length >= 3 ? std(recent) : null;
    var L = Math.round(avgCycle);
    var spread = sd === null ? 2 : Math.max(1, Math.min(5, Math.round(sd)));
    var nToday = today ? toN(today) : null;
    var last = periods[periods.length - 1] || null;
    var ongoing = !!(last && nToday !== null && toN(last.end) >= nToday - 1 && toN(last.start) <= nToday);
    var done = periods.filter(function (p, i) { return !(ongoing && i === periods.length - 1); }).map(function (p) { return p.len; }).filter(function (l) { return l >= 1 && l <= 14; }).slice(-6);
    var avgPeriod = done.length >= 2 ? mean(done) : mean([seedP].concat(done));
    var P = Math.max(1, Math.round(avgPeriod));
    var res = { periods: periods, cycles: cycles, avgCycle: avgCycle, cycleLen: L, sd: sd, spread: spread, avgPeriod: avgPeriod, periodLen: P, luteal: luteal,
      minCycle: valid.length ? Math.min.apply(null, valid) : null, maxCycle: valid.length ? Math.max.apply(null, valid) : null, validCount: valid.length, ongoing: ongoing, last: last };
    if (!last) { res.future = []; return res; }
    var s0 = toN(last.start), future = [];
    for (var k = 0; k <= 3; k++) {
      var cs = s0 + k * L, nx = cs + L, ov = nx - luteal;
      future.push({
        k: k, cycleStart: toS(cs), nextStart: toS(nx), nextEarliest: toS(nx - spread), nextLatest: toS(nx + spread),
        periodStart: toS(nx), periodEnd: toS(nx + P - 1),
        ovulation: toS(ov), fertileStart: toS(ov - 5), fertileEnd: toS(ov + 1)
      });
    }
    res.future = future;
    if (nToday !== null) {
      var c = nToday - s0 + 1; res.cycleDay = c;
      // ciclo "corrente" = quello che contiene oggi (se oggi supera la fine prevista, resta il corrente in ritardo)
      var cur = future[0]; res.current = cur;
      res.daysToNext = toN(cur.nextStart) - nToday;
      res.late = res.daysToNext < 0 && !ongoing ? -res.daysToNext : 0;
      var nOv = toN(cur.ovulation), nF1 = toN(cur.fertileStart), nF2 = toN(cur.fertileEnd);
      var phase;
      if (ongoing) phase = 'mestruazioni';
      else if (res.late > 0) phase = 'ritardo';
      else if (nToday === nOv) phase = 'ovulazione';
      else if (nToday >= nF1 && nToday <= nF2) phase = 'fertile';
      else if (nToday < nF1) phase = 'follicolare';
      else phase = 'luteale';
      res.phase = phase;
      res.periodDay = ongoing ? nToday - s0 + 1 : null;
    }
    return res;
  }

  /* Mappa data -> etichette per il calendario (periodi previsti, finestra fertile, ovulazione) */
  function markers(an, fromS, toS_) {
    var m = {}, a = toN(fromS), b = toN(toS_);
    function put(n, key) { if (n >= a && n <= b) { var d = toS(n); (m[d] = m[d] || {})[key] = 1; } }
    (an.future || []).forEach(function (f) {
      var i;
      var nowFut = f.k === 0 ? 0 : 1;
      for (i = toN(f.fertileStart); i <= toN(f.fertileEnd); i++) put(i, 'fertile');
      put(toN(f.ovulation), 'ovulation');
      for (i = toN(f.periodStart); i <= toN(f.periodEnd); i++) put(i, 'predPeriod');
    });
    return m;
  }

  /* Promemoria dovuti oggi. state: {days:[date strings], settings, sent:{key:date}} */
  function dueReminders(an, rem, today) {
    var out = [];
    if (!rem || !rem.on || !an.current) return out;
    var cur = an.current, t = toN(today);
    var untilNext = toN(cur.nextStart) - t;
    if (!an.ongoing) {
      if (rem.daysBefore > 0 && untilNext === rem.daysBefore)
        out.push({ key: 'p-' + cur.nextStart + '-b', text: 'Le mestruazioni sono attese tra ' + rem.daysBefore + (rem.daysBefore === 1 ? ' giorno' : ' giorni') + ' (stima).' });
      if (untilNext === 0)
        out.push({ key: 'p-' + cur.nextStart + '-0', text: 'Oggi è la data stimata per l’inizio delle mestruazioni.' });
      if (rem.fertile && t === toN(cur.fertileStart))
        out.push({ key: 'f-' + cur.fertileStart, text: 'Oggi inizia la finestra fertile stimata. È solo una stima.' });
    }
    return out;
  }

  /* Valida/ripulisce un giorno (usato anche per l'import) */
  var FLOWS = [0, 1, 2, 3];
  var SYMPTOMS = ['crampi', 'mal di testa', 'gonfiore', 'seno teso', 'mal di schiena', 'acne', 'stanchezza', 'nausea', 'insonnia', 'voglie'];
  var MOODS = ['serena', 'energica', 'calma', 'irritabile', 'ansiosa', 'triste', 'sensibile'];
  var RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
  function validDate(s) { return typeof s === 'string' && RE_DATE.test(s) && toS(toN(s)) === s && s >= '1950-01-01' && s <= '2100-12-31'; }
  function cleanDay(d) {
    if (!d || !validDate(d.date)) return null;
    var o = { date: d.date, period: !!d.period, flow: FLOWS.indexOf(d.flow) >= 0 ? d.flow : 0, symptoms: [], moods: [], note: '' };
    if (Array.isArray(d.symptoms)) o.symptoms = d.symptoms.filter(function (x, i, a) { return SYMPTOMS.indexOf(x) >= 0 && a.indexOf(x) === i; });
    if (Array.isArray(d.moods)) o.moods = d.moods.filter(function (x, i, a) { return MOODS.indexOf(x) >= 0 && a.indexOf(x) === i; });
    if (typeof d.note === 'string') o.note = d.note.slice(0, 600);
    return o;
  }
  function cleanSettings(s) {
    s = s || {};
    function num(v, lo, hi, def) { v = +v; return isFinite(v) && v >= lo && v <= hi ? Math.round(v) : def; }
    var r = s.remind || {};
    return {
      cycleLen: num(s.cycleLen, 20, 45, 28), periodLen: num(s.periodLen, 1, 12, 5), luteal: num(s.luteal, 10, 16, 14),
      remind: { on: !!r.on, daysBefore: num(r.daysBefore, 0, 5, 2), fertile: !!r.fertile, discreet: r.discreet !== false }
    };
  }

  root.CicloEngine = { toN: toN, toS: toS, todayS: todayS, buildPeriods: buildPeriods, cyclesOf: cyclesOf, analyze: analyze, markers: markers,
    dueReminders: dueReminders, cleanDay: cleanDay, cleanSettings: cleanSettings, validDate: validDate, SYMPTOMS: SYMPTOMS, MOODS: MOODS,
    MIN_CYCLE: MIN_CYCLE, MAX_CYCLE: MAX_CYCLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CicloEngine;
})(typeof self !== 'undefined' ? self : this);
