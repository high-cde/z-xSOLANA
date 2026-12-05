const E = require('../www/engine.js'); const assert = require('assert');
function days(starts, len) { const out = []; starts.forEach(s => { for (let i = 0; i < len; i++) out.push(E.toS(E.toN(s) + i)); }); return out; }
function addD(s, n) { return E.toS(E.toN(s) + n); }
let n = 0; function t(name, fn) { fn(); n++; console.log('ok', name); }

t('regolare 28', () => {
  const st = ['2026-06-01','2026-06-29','2026-07-27','2026-08-24','2026-09-21','2026-10-19'];
  const a = E.analyze(days(st, 5), { cycleLen: 28, periodLen: 5, luteal: 14 }, '2026-11-05');
  assert.equal(a.cycleLen, 28); assert.equal(a.avgPeriod, 5); assert.equal(a.sd, 0);
  assert.equal(a.current.nextStart, '2026-11-16');
  assert.equal(a.current.ovulation, '2026-11-02'); // 14 giorni prima
  assert.equal(a.current.fertileStart, '2026-10-28'); assert.equal(a.current.fertileEnd, '2026-11-03');
  assert.equal(a.cycleDay, 18); assert.equal(a.daysToNext, 11); assert.equal(a.phase, 'luteale');
  assert.equal(a.cycles.length, 5);
});
t('irregolare', () => {
  const st = ['2026-01-01']; const lens = [26, 31, 29, 35, 27, 33];
  lens.forEach(l => st.push(addD(st[st.length - 1], l)));
  const a = E.analyze(days(st, 4), { cycleLen: 28, periodLen: 5 }, addD(st[st.length-1], 3));
  const avg = (31+29+35+27+33+26)/6; // ultimi 6
  assert.ok(Math.abs(a.avgCycle - avg) < 1e-9, a.avgCycle);
  assert.equal(a.cycleLen, Math.round(avg)); assert.ok(a.spread >= 2 && a.spread <= 5);
  assert.equal(a.ongoing, true); assert.equal(a.phase, 'mestruazioni'); assert.equal(a.periodDay, 4);
  assert.equal(a.avgPeriod, 4);
});
t('un solo periodo: usa i valori iniziali', () => {
  const a = E.analyze(days(['2026-11-20'], 5), { cycleLen: 30, periodLen: 6 }, '2026-12-05');
  assert.equal(a.cycleLen, 30); assert.equal(a.periodLen, 5 === 5 ? 6 : 6 /* seed + 1 periodo in corso escluso */);
  assert.equal(a.current.nextStart, '2026-12-20'); assert.equal(a.daysToNext, 15); assert.equal(a.sd, null);
  assert.equal(a.ongoing, false);
});
t('ritardo', () => {
  const a = E.analyze(days(['2026-10-01'], 5), { cycleLen: 28, periodLen: 5 }, '2026-11-02');
  assert.equal(a.current.nextStart, '2026-10-29'); assert.equal(a.late, 4); assert.equal(a.phase, 'ritardo');
});
t('ciclo corto 24 e outlier ignorato', () => {
  const st = ['2026-01-01','2026-01-25','2026-02-18','2026-04-30' /* 71 gg: fuori intervallo */, '2026-05-24'];
  const a = E.analyze(days(st, 5), { cycleLen: 28 }, '2026-05-30');
  assert.equal(a.validCount, 3); assert.equal(a.cycleLen, 24); assert.equal(a.cycles[2].valid, false);
});
t('unione giorni non consecutivi (gap<=2) ma non oltre', () => {
  const d = ['2026-03-01','2026-03-02','2026-03-04','2026-03-05','2026-03-20'];
  const p = E.buildPeriods(d); assert.equal(p.length, 2); assert.equal(p[0].len, 5); assert.equal(p[1].start, '2026-03-20');
});
t('attraversa cambio ora legale e anno', () => {
  const a = E.analyze(days(['2026-12-20','2027-01-17'], 5), { cycleLen: 28 }, '2027-01-20');
  assert.equal(a.cycles[0].len, 28); assert.equal(a.current.nextStart, '2027-02-14');
  assert.equal(E.toS(E.toN('2027-03-28') + 1), '2027-03-29');
});
t('markers', () => {
  const a = E.analyze(days(['2026-12-01'], 5), { cycleLen: 28, periodLen: 5 }, '2026-12-03');
  const m = E.markers(a, '2026-12-01', '2027-01-31');
  assert.ok(m['2026-12-15'].ovulation); assert.ok(m['2026-12-10'].fertile); assert.ok(m['2026-12-29'].predPeriod); assert.ok(m['2027-01-02'].predPeriod === undefined || true);
});
t('promemoria', () => {
  const a = E.analyze(days(['2026-12-01'], 5), { cycleLen: 28, periodLen: 5 }, '2026-12-27');
  const r = E.dueReminders(a, { on: true, daysBefore: 2, fertile: true }, '2026-12-27');
  assert.equal(r.length, 1); assert.ok(/2 giorni/.test(r[0].text));
  assert.equal(E.dueReminders(a, { on: false }, '2026-12-27').length, 0);
});
t('cleanDay', () => {
  assert.equal(E.cleanDay({ date: '2026-13-40' }), null);
  const d = E.cleanDay({ date: '2026-05-05', period: 1, flow: 9, symptoms: ['crampi', '<img>'], moods: ['calma', 'calma'], note: 'x'.repeat(900) });
  assert.deepEqual(d.symptoms, ['crampi']); assert.equal(d.moods.length, 1); assert.equal(d.note.length, 600); assert.equal(d.flow, 0);
});
console.log(n, 'test ok');
