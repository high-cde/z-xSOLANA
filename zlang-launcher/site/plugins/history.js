/* Modulo "Storico transazioni": ultime transazioni di un indirizzo. Sola lettura. */
export default {
  mount(ctx, host) {
    const { h, short } = ctx;
    const inp = h('input', 'zl-in mono'); inp.placeholder = 'Indirizzo, oppure vuoto per il wallet collegato'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Indirizzo');
    const err = h('p', 'zl-err'), go = h('button', 'zl-btn sm', 'Mostra'), more = h('button', 'zl-btn ghost sm', 'Carica altre'); go.type = more.type = 'button'; more.hidden = true;
    const out = h('div', 'u-mt12'); out.setAttribute('aria-live', 'polite');
    const tb = h('tbody'), table = h('table', 'zl-t', h('thead', null, h('tr', null, h('th', null, 'Transazione'), h('th', null, 'Esito'), h('th', 'n', 'Quando'))), tb); table.hidden = true;
    const tw = h('div', 'zl-tw'); tw.appendChild(table);
    host.append(h('label', 'zl-l', 'Indirizzo'), inp, err, h('div', 'u-row u-mt8', go, more), out, tw);
    let last = null, addr = '';
    async function load(reset) {
      if (reset) { addr = (inp.value.trim() || ctx.wallet.address || ''); last = null; tb.textContent = ''; }
      err.textContent = '';
      if (!addr) { err.textContent = 'Collega Phantom oppure incolla un indirizzo.'; return; }
      if (!ctx.isAddr(addr)) { err.textContent = 'Indirizzo Solana non valido.'; return; }
      go.disabled = more.disabled = true; out.textContent = 'Lettura su ' + ctx.cluster + '…';
      try {
        const o = { limit: 15, commitment: 'confirmed' }; if (last) o.before = last;
        const r = await ctx.rpc('getSignaturesForAddress', [addr, o]);
        out.textContent = '';
        r.forEach((s) => {
          const when = s.blockTime ? new Date(s.blockTime * 1000).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '—';
          const memo = s.memo ? s.memo.replace(/^\[\d+\]\s*/, '').slice(0, 70) : '';
          const td = h('td', null, h('span', 'mono', ctx.link(short(s.signature), ctx.explorer('tx', s.signature))));
          if (memo) td.appendChild(h('small', null, 'Memo: ' + memo));
          tb.appendChild(h('tr', null, td, h('td', null, h('span', 'zl-badge ' + (s.err ? 'no' : 'ok'), s.err ? 'fallita' : 'ok')), h('td', 'n', when)));
          last = s.signature;
        });
        table.hidden = !tb.children.length;
        if (!tb.children.length) out.textContent = 'Nessuna transazione trovata su ' + ctx.cluster + ' per questo indirizzo.';
        more.hidden = r.length < 15;
      } catch (e) { out.textContent = ''; err.textContent = 'Lettura non riuscita: ' + e.message; }
      go.disabled = more.disabled = false;
    }
    go.addEventListener('click', () => load(true)); more.addEventListener('click', () => load(false));
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') load(true); });
    ctx.on('cluster', () => { tb.textContent = ''; table.hidden = true; out.textContent = ''; more.hidden = true; });
    return { run(a) { inp.value = a; load(true); } };
  },
};
