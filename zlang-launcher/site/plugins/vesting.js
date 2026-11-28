/* Modulo "Anteprima vesting": calcolo del calendario di sblocco. Non crea nulla on-chain. */
export default {
  mount(ctx, host) {
    const { h, L } = ctx;
    const fld = (label, v, id, mode) => { const i = h('input', 'zl-in mono'); i.value = v; i.inputMode = mode || 'numeric'; i.id = 'vs-' + id; return [h('label', 'zl-l', label), i, h('p', 'zl-err')]; };
    const tot = fld('Quantità totale da bloccare', '100000000', 'tot'), cliff = fld('Cliff (mesi senza sblocchi)', '6', 'cl'), dur = fld('Durata totale (mesi)', '24', 'du'), upf = fld('Percentuale sbloccata a fine cliff (0–100)', '0', 'up');
    const fr = h('select', 'zl-in'); [['1', 'Ogni mese'], ['3', 'Ogni 3 mesi'], ['0', 'Continuo (giornaliero)']].forEach(([v, t]) => { const o = h('option', null, t); o.value = v; fr.appendChild(o); });
    const start = h('input', 'zl-in'); start.type = 'date'; start.value = new Date().toISOString().slice(0, 10);
    const out = h('div', 'u-mt10'), tb = h('tbody'), tw = h('div', 'zl-tw'); tw.appendChild(h('table', 'zl-t', h('thead', null, h('tr', null, h('th', null, 'Data'), h('th', 'n', 'Sbloccato'), h('th', 'n', 'Cumulato'))), tb));
    host.append(h('p', 'zl-note u-m0', 'Solo anteprima: il vesting reale richiede un programma di blocco, che questo launcher non crea ancora. Qui vedi solo il calendario, con aritmetica semplice.'),
      ...tot, ...cliff, ...dur, ...upf, h('label', 'zl-l', 'Frequenza'), fr, h('label', 'zl-l', 'Data di inizio'), start, out, tw);
    const val = (f) => f[1].value.replace(/[.\s_']/g, '').replace(',', '.');
    function calc() {
      const T = BigInt(/^\d+$/.test(val(tot)) ? val(tot) : '0'), C = parseInt(val(cliff), 10), D = parseInt(val(dur), 10), U = Number(val(upf));
      tot[2].textContent = T > 0n ? '' : 'Numero intero maggiore di zero.';
      cliff[2].textContent = C >= 0 && C <= 120 ? '' : 'Da 0 a 120 mesi.';
      dur[2].textContent = D >= 1 && D <= 120 && D >= C ? '' : 'Da 1 a 120 mesi, non meno del cliff.';
      upf[2].textContent = U >= 0 && U <= 100 ? '' : 'Da 0 a 100.';
      tb.textContent = ''; out.textContent = '';
      if (T <= 0n || !(C >= 0 && C <= 120) || !(D >= 1 && D <= 120 && D >= C) || !(U >= 0 && U <= 100)) return;
      const step = parseInt(fr.value, 10), s0 = new Date(start.value + 'T00:00:00');
      const at = (m) => { const d = new Date(s0); d.setMonth(d.getMonth() + m); return d.toLocaleDateString('it-IT', { dateStyle: 'medium' }); };
      const upBp = BigInt(Math.round(U * 100)); const up = (T * upBp) / 10000n; const rest = T - up;
      const rows = []; let cum = 0n;
      if (C > 0 || up > 0n) { cum = up; rows.push([at(C), up, cum]); }
      const span = D - C;
      if (span > 0) {
        const n = step === 0 ? Math.min(span * 30, 24) : Math.ceil(span / step); // continuo: mostrato in 24 passi
        for (let i = 1; i <= n; i++) {
          const m = step === 0 ? C + (span * i) / n : Math.min(D, C + i * step);
          const target = i === n ? T : up + (rest * BigInt(Math.round(((m - C) / span) * 1e6))) / 1000000n;
          const piece = target - cum; cum = target;
          rows.push([at(Math.round(m)), piece, cum]);
        }
      } else if (cum < T) { rows.push([at(D), T - cum, T]); }
      rows.forEach((r) => tb.appendChild(h('tr', null, h('td', null, r[0]), h('td', 'n', L.itNum(Number(r[1]))), h('td', 'n', L.itNum(Number(r[2]))))));
      out.append(h('p', 'zl-note', 'Cliff ' + C + ' mesi, durata ' + D + ' mesi, ' + rows.length + ' sblocchi. Nessun blocco viene creato on-chain.'));
    }
    [tot, cliff, dur, upf].forEach((f) => f[1].addEventListener('input', calc)); fr.addEventListener('change', calc); start.addEventListener('change', calc);
    calc(); return {};
  },
};
