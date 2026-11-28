/* Modulo "Priorità e unità di calcolo": impostazioni usate dalle transazioni del launcher e dell'Hub. */
export default {
  mount(ctx, host) {
    const { h, solN } = ctx, s = ctx.settings;
    const lim = h('input', 'zl-in mono'); lim.type = 'text'; lim.inputMode = 'numeric'; lim.value = s.cuLimit || ''; lim.placeholder = '0 = automatico (consigliato)'; lim.setAttribute('aria-label', 'Limite unità di calcolo');
    const pr = h('input', 'zl-in mono'); pr.type = 'text'; pr.inputMode = 'numeric'; pr.value = s.cuPrice || ''; pr.placeholder = '0 = nessuna priorità'; pr.setAttribute('aria-label', 'Prezzo di priorità in microlamport per unità');
    const est = h('p', 'zl-note'), box = h('p', 'zl-note u-m0'), err = h('p', 'zl-err');
    const presets = h('div', 'u-row u-mt8');
    function save() {
      err.textContent = '';
      const l = lim.value.trim() === '' ? 0 : Number(lim.value), p = pr.value.trim() === '' ? 0 : Number(pr.value);
      if (!Number.isInteger(l) || l < 0 || l > 1400000) { err.textContent = 'Limite: intero tra 0 e 1.400.000.'; return; }
      if (!Number.isInteger(p) || p < 0 || p > 5000000) { err.textContent = 'Priorità: intero tra 0 e 5.000.000 microlamport per unità.'; return; }
      s.cuLimit = l; s.cuPrice = p; ctx.saveSettings();
      const units = l || 200000, cost = Math.ceil(units * p / 1e6);
      est.textContent = p ? 'Costo di priorità stimato per transazione: ' + solN(cost) + ' SOL (' + units.toLocaleString('it-IT') + ' unità × ' + p + ' µlamport), oltre alla tariffa base.' : 'Nessuna priorità: paghi solo la tariffa base di rete (5.000 lamport per firma).';
    }
    [['Nessuna', 0], ['Bassa', 1000], ['Media', 10000], ['Alta', 100000]].forEach(([n, v]) => { const b = h('button', 'zl-btn ghost sm', n); b.type = 'button'; b.addEventListener('click', () => { pr.value = v || ''; save(); }); presets.appendChild(b); });
    const rd = h('button', 'zl-btn ghost sm u-mt8', 'Leggi le tariffe recenti dalla rete'); rd.type = 'button';
    rd.addEventListener('click', async () => {
      rd.disabled = true; box.textContent = 'Lettura…';
      try {
        const r = await ctx.rpc('getRecentPrioritizationFees', [[]]);
        const v = r.map((x) => x.prioritizationFee).sort((a, b) => a - b);
        const q = (f) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * f))] : 0;
        box.textContent = 'Su ' + ctx.cluster + ' negli ultimi slot: mediana ' + q(0.5) + ' · 75° percentile ' + q(0.75) + ' · 95° percentile ' + q(0.95) + ' microlamport per unità. Dato indicativo.';
      } catch (e) { box.textContent = 'Lettura non riuscita: ' + e.message; }
      rd.disabled = false;
    });
    host.append(h('p', 'zl-note u-m0', 'Valori usati da tutte le transazioni che firmi qui. In genere su devnet non servono: lascia 0.'),
      h('label', 'zl-l', 'Limite di unità di calcolo'), lim, h('label', 'zl-l', 'Prezzo di priorità (microlamport per unità)'), pr, err, presets, est, rd, box);
    lim.addEventListener('change', save); pr.addEventListener('change', save); save();
    return {};
  },
};
