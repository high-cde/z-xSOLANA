/* Modulo "Chiudi conti vuoti": chiude i conti token a saldo zero del wallet collegato e restituisce il deposito. Firma tua, mai automatica. */
export default {
  mount(ctx, host) {
    const { h, solN, short } = ctx;
    const find = h('button', 'zl-btn sm', 'Cerca i conti vuoti'); find.type = 'button';
    const out = h('div', 'u-mt12'); out.setAttribute('aria-live', 'polite');
    host.append(h('p', 'zl-note u-m0', 'Funziona solo sul wallet collegato (serve la tua firma). Chiude i conti token con saldo zero: il deposito (rent) torna a te. Non tocca conti con saldo, bloccati o con fondi trattenuti.'), h('div', 'u-row u-mt8', find), out);
    let items = [];
    async function scan() {
      const a = ctx.wallet.address; out.textContent = '';
      if (!a) { out.append(h('p', 'zl-err', 'Collega Phantom: lo strumento lavora sul tuo wallet.')); return; }
      find.disabled = true; out.textContent = 'Lettura su ' + ctx.cluster + '…';
      try {
        const all = await ctx.tokenAccounts(a);
        items = all.filter((t) => t.amount === '0' && t.state !== 'frozen' && !(Number(t.withheld) > 0) && (!t.closeAuthority || t.closeAuthority === a));
        const skipped = all.filter((t) => t.amount === '0').length - items.length;
        out.textContent = '';
        if (!items.length) { out.append(h('p', 'zl-note', 'Nessun conto vuoto da chiudere su ' + ctx.cluster + '.' + (skipped ? ' (' + skipped + ' conti vuoti non chiudibili da te.)' : ''))); find.disabled = false; return; }
        draw(skipped);
      } catch (e) { out.textContent = ''; out.append(h('p', 'zl-err', 'Lettura non riuscita: ' + e.message)); }
      find.disabled = false;
    }
    function draw(skipped) {
      out.textContent = '';
      const total = () => items.filter((t) => t.sel).reduce((s, t) => s + t.lamports, 0);
      items.forEach((t) => { t.sel = true; });
      const sum = h('p', 'zl-big u-m0'), list = h('div', 'zl-acclist');
      const btn = h('button', 'zl-btn u-mt10', ''); btn.type = 'button';
      const ok = h('input'); ok.type = 'checkbox'; const okl = h('label', 'zl-cb u-mt10', ok, ' Ho capito: sto firmando una transazione reale su mainnet.');
      okl.hidden = ctx.cluster !== 'mainnet';
      const res = h('div', 'zl-res'); res.setAttribute('role', 'status'); res.tabIndex = -1;
      function upd() { const n = items.filter((t) => t.sel).length; sum.textContent = solN(total()) + ' SOL da recuperare'; btn.textContent = n ? 'Chiudi ' + n + (n === 1 ? ' conto' : ' conti') + ' e recupera ' + solN(total()) + ' SOL' : 'Seleziona almeno un conto'; btn.disabled = !n || (ctx.cluster === 'mainnet' && !ok.checked); }
      items.forEach((t) => {
        const c = h('input'); c.type = 'checkbox'; c.checked = true; c.addEventListener('change', () => { t.sel = c.checked; upd(); });
        list.appendChild(h('label', 'zl-cb zl-accrow', c, h('span', null, h('b', null, ctx.KNOWN[t.mint] || short(t.mint)), ' ', h('small', 'mono', short(t.pubkey)), ' ', h('small', null, t.programName, ' · ', solN(t.lamports) + ' SOL'))));
      });
      ok.addEventListener('change', upd);
      out.append(h('p', 'zl-sub u-m0', items.length + ' conti vuoti chiudibili' + (skipped ? ' (' + skipped + ' non chiudibili da te)' : '') + '.'), list, sum, okl, btn, res);
      upd();
      btn.addEventListener('click', async () => {
        const sel = items.filter((t) => t.sel); if (!sel.length) return;
        btn.disabled = true; res.className = 'zl-res on'; res.textContent = '';
        const { Transaction, PublicKey, closeAccountIxs, priorityIxs } = await ctx.chain();
        const owner = new PublicKey(ctx.wallet.address), lines = [];
        const paint = (kind, title) => { res.className = 'zl-res on' + (kind ? ' ' + kind : ''); res.textContent = ''; res.append(h('b', null, title), ...lines.map((l) => h('div', 'u-mt6', l))); };
        try {
          for (let i = 0; i < sel.length; i += 12) {
            const part = sel.slice(i, i + 12), tx = new Transaction();
            priorityIxs(ctx.settings).forEach((x) => tx.add(x)); closeAccountIxs(owner, part).forEach((x) => tx.add(x));
            paint('', 'Transazione ' + (i / 12 + 1) + ': conferma nel wallet…');
            const r = await ctx.sendTx(tx, { cluster: ctx.cluster, confirmed: ctx.cluster !== 'mainnet' || ok.checked, onStage: (s) => paint('', s === 'sim' ? 'Simulazione…' : s === 'sign' ? 'Conferma nel wallet…' : 'Invio e conferma…') });
            lines.push(h('span', null, part.length + ' conti chiusi · ', ctx.link(short(r.sig), ctx.explorer('tx', r.sig))));
          }
          paint('', 'Fatto: conti chiusi e deposito recuperato');
        } catch (e) { lines.push('Interrotto: ' + e.message); paint('bad', 'Non completato'); }
        btn.disabled = false;
      });
    }
    find.addEventListener('click', scan);
    ctx.on('cluster', () => { out.textContent = ''; });
    return { run: scan };
  },
};
