/* Modulo "Wallet e token": saldo SOL e conti token (SPL e Token-2022) di un indirizzo. Sola lettura. */
export default {
  mount(ctx, host) {
    const { h, solN, short } = ctx;
    const inp = h('input', 'zl-in mono'); inp.placeholder = 'Indirizzo, oppure vuoto per il wallet collegato'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Indirizzo da leggere');
    const err = h('p', 'zl-err'); const go = h('button', 'zl-btn sm', 'Leggi'); go.type = 'button';
    const out = h('div', 'u-mt12'); out.setAttribute('aria-live', 'polite');
    host.append(h('label', 'zl-l', 'Indirizzo'), inp, err, h('div', 'u-row u-mt8', go), out);
    let busy = false;
    async function run(a) {
      if (a) inp.value = a;
      if (busy) return;
      const addr = (inp.value.trim() || ctx.wallet.address || '');
      err.textContent = '';
      if (!addr) { err.textContent = 'Collega Phantom oppure incolla un indirizzo.'; return; }
      if (!ctx.isAddr(addr)) { err.textContent = 'Indirizzo Solana non valido.'; return; }
      busy = true; go.disabled = true; out.textContent = 'Lettura su ' + ctx.cluster + '…';
      try {
        const [bal, toks] = await Promise.all([ctx.rpc('getBalance', [addr, { commitment: 'confirmed' }]), ctx.tokenAccounts(addr)]);
        out.textContent = '';
        out.append(h('dl', 'zl-kv',
          h('dt', null, 'Rete'), h('dd', null, ctx.cluster === 'devnet' ? 'Devnet (prova)' : 'Mainnet (sola lettura)'),
          h('dt', null, 'Indirizzo'), h('dd', 'mono', ctx.link(short(addr), ctx.explorer('address', addr))),
          h('dt', null, 'Saldo SOL'), h('dd', null, solN(bal.value) + ' SOL'),
          h('dt', null, 'Conti token'), h('dd', null, String(toks.length))));
        if (ctx.cluster === 'devnet' && bal.value < 0.1e9) out.append(h('p', 'zl-note', 'Saldo devnet basso. Per avere SOL di prova usa il faucet web ufficiale di Solana (faucet.solana.com): i SOL devnet non hanno alcun valore.'));
        if (!toks.length) { out.append(h('p', 'zl-note', 'Nessun conto token su questo indirizzo.')); return; }
        toks.sort((x, y) => (Number(y.amount > 0) - Number(x.amount > 0)) || x.mint.localeCompare(y.mint));
        const list = h('div', 'zl-acclist u-mt10');
        toks.slice(0, 80).forEach((t) => {
          const name = ctx.KNOWN[t.mint] || short(t.mint);
          const d = h('details', 'zl-d');
          d.append(h('summary', 'zl-accsum', h('b', null, name), h('span', 'n', t.ui === '0' ? 'vuoto' : t.ui), h('span', 'zl-badge ' + (t.programName === 'SPL' ? 'ok' : 'no'), t.programName)));
          const kv = h('dl', 'zl-kv',
            h('dt', null, 'Mint'), h('dd', 'mono', ctx.link(short(t.mint), ctx.explorer('address', t.mint))),
            h('dt', null, 'Conto token'), h('dd', 'mono', ctx.link(short(t.pubkey), ctx.explorer('address', t.pubkey))),
            h('dt', null, 'Stato'), h('dd', null, t.state === 'initialized' ? 'attivo' : t.state),
            h('dt', null, 'Decimali'), h('dd', null, String(t.decimals)),
            h('dt', null, 'Deposito (rent)'), h('dd', null, solN(t.lamports) + ' SOL'),
            h('dt', null, 'Delegato'), h('dd', 'mono', t.delegate ? short(t.delegate) + (t.delegated ? ' (' + t.delegated + ')' : '') : 'nessuno'),
            h('dt', null, 'Close authority'), h('dd', 'mono', t.closeAuthority ? short(t.closeAuthority) : 'nessuna'),
            h('dt', null, 'Estensioni'), h('dd', null, t.ext.length ? t.ext.join(', ') : 'nessuna'));
          const b = h('button', 'zl-btn ghost sm u-mt8', 'Ispeziona il mint'); b.type = 'button'; b.addEventListener('click', () => ctx.open('inspector', t.mint));
          d.append(kv, b); list.appendChild(d);
        });
        out.append(list);
        if (toks.length > 80) out.append(h('p', 'zl-note', 'Mostrati i primi 80 conti su ' + toks.length + '.'));
        const empties = toks.filter((t) => t.amount === '0').length;
        if (empties) out.append(h('p', 'zl-note', empties + ' conti vuoti: puoi recuperare il deposito con lo strumento «Chiudi conti vuoti».'));
      } catch (e) { out.textContent = ''; err.textContent = 'Lettura non riuscita: ' + e.message; }
      busy = false; go.disabled = false;
    }
    go.addEventListener('click', () => run());
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    ctx.on('cluster', () => { out.textContent = ''; });
    ctx.on('wallet', (a) => { if (a && !inp.value) { /* nessuna lettura automatica: l'utente decide */ } });
    return { run };
  },
};
