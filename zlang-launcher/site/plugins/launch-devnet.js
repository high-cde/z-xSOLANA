/* Modulo "Lancio su devnet": costruisce nel browser le transazioni, le firma il tuo wallet. SOLO devnet: nessun percorso verso mainnet. */
export default {
  mount(ctx, host) {
    const { h, L, solN, short } = ctx, CLUSTER = 'devnet';
    host.textContent = '';
    const $ = (sel) => host.querySelector(sel);
    const bal = h('dd', null, '—'), who = h('dd', 'mono', '—');
    const err = h('p', 'zl-err'), stat = h('div', 'zl-res'); stat.setAttribute('role', 'status'); stat.tabIndex = -1;
    const prep = h('button', 'zl-btn u-full', 'Prepara il lancio su devnet'), run = h('button', 'zl-btn u-full u-mt8', 'Firma e lancia (3 firme)'); prep.type = run.type = 'button'; run.disabled = true;
    const list = h('ol', 'zl-steps zl-live');
    const refresh = h('button', 'zl-btn ghost sm', 'Aggiorna il saldo'); refresh.type = 'button';
    host.append(h('h2', null, '4 · Lancio su devnet'),
      h('p', 'zl-sub', 'Transazioni vere sulla rete di prova di Solana. Nessun fondo reale, nessuna transazione su mainnet: questo modulo parla solo con devnet.'),
      h('p', 'zl-note u-m0', 'In Phantom attiva Impostazioni → Developer settings → Testnet Mode → Solana Devnet. Ti servono SOL di prova (circa 0,05 più i SOL del pool): usa il faucet web ufficiale di Solana, faucet.solana.com.'),
      h('dl', 'zl-kv', h('dt', null, 'Wallet'), who, h('dt', null, 'Saldo devnet'), bal), h('div', 'u-row u-mt8', refresh), err, prep, run, list, stat);
    let plan = null, busy = false;
    async function paintBal() {
      const a = ctx.wallet.address; who.textContent = a ? short(a) : 'non collegato';
      if (!a) { bal.textContent = '—'; return null; }
      try { const r = await ctx.rpc('getBalance', [a, { commitment: 'confirmed' }], CLUSTER); bal.textContent = solN(r.value) + ' SOL'; return r.value; } catch (e) { bal.textContent = 'non letto'; return null; }
    }
    ctx.on('wallet', () => { plan = null; run.disabled = true; list.textContent = ''; paintBal(); }); refresh.addEventListener('click', paintBal); paintBal();
    const li = (t) => { const x = h('li', 'zl-pend', h('b', null, t), ' — ', h('span', 'st', 'in attesa')); list.appendChild(x); return x; };
    function mark(x, cls, txt, sig) { x.className = cls; const s = x.querySelector('.st'); s.textContent = txt + ' '; if (sig) s.appendChild(ctx.link(short(sig), ctx.explorer('tx', sig, CLUSTER))); }

    prep.addEventListener('click', async () => {
      err.textContent = ''; stat.className = 'zl-res'; list.textContent = ''; run.disabled = true; plan = null;
      const s = L.read(); if (Object.keys(s.errors).length) { err.textContent = 'Correggi i campi del modulo prima di procedere.'; return; }
      const addr = ctx.wallet.address; if (!addr) { err.textContent = 'Collega Phantom: serve il tuo indirizzo per costruire le transazioni.'; return; }
      const uri = ctx.adv.metaUri || s.img || '';
      if (uri.length > 200) { err.textContent = 'L\'indirizzo dell\'immagine o dei metadati supera 200 caratteri.'; return; }
      if (new TextEncoder().encode(s.name).length > 32) { err.textContent = 'Nome: massimo 32 byte.'; return; }
      if (s.std === 't22' && ctx.adv.transferFeeBps > 0 && s.pct > 90) { err.textContent = 'Con la commissione sui trasferimenti, il deposito nel pool paga la commissione: scegli al massimo il 90% della supply nel pool.'; return; }
      prep.disabled = true; stat.className = 'zl-res on'; stat.textContent = 'Preparazione…';
      try {
        const [core, mod] = await Promise.all([ctx.chain(), ctx.launch()]);
        const creator = new core.PublicKey(addr), mintKp = mod.Keypair.generate(), mint = mintKp.publicKey.toBase58();
        const spec = L.specText(s, { mode: 'devnet', creator: addr, mint, partyPool: ctx.cfg.partyPool, service: ctx.cfg.service, immutableMeta: ctx.adv.immutableMeta, transferFeeBps: ctx.adv.transferFeeBps });
        const hash = await ctx.sha256(spec);
        Object.assign(L.X, { mint, creator: addr }); L.render();
        const P = L.P, party = Math.floor(P.zdosFee * P.partyBps / 10000);
        const supplyRaw = s.supply * 10n ** BigInt(s.dec);
        const p = {
          name: s.name, symbol: s.sym, decimals: s.dec, supply: supplyRaw, uri, std: s.std,
          transferFeeBps: s.std === 't22' ? (ctx.adv.transferFeeBps || 0) : 0, transferFeeMax: supplyRaw,
          revokeMint: s.rMint, revokeFreeze: s.rFrz, lock: s.lock, immutableMeta: !!ctx.adv.immutableMeta,
          seedLamports: s.seed, poolPct: s.pct, feeBps: s.feeBps,
          zdosLamports: P.zdosFee, partyLamports: party, partyPool: new core.PublicKey(ctx.cfg.partyPool), service: new core.PublicKey(ctx.cfg.service), specHash: hash,
        };
        const conn = new core.Connection(ctx.cfg.devnet.rpc, 'confirmed');
        const steps = mod.planLaunch(conn, creator, mintKp, p, ctx.settings);
        const c = L.costs(s), need = c.total + s.seed, have = await paintBal();
        plan = { steps, mint, hash, spec, s, p, core };
        const warn = [];
        if (have != null && have < need) warn.push('Saldo devnet probabilmente insufficiente: stimati ' + solN(need) + ' SOL tra costi e liquidità.');
        if (!s.rFrz) warn.push('Freeze authority non revocata: il pool di liquidità potrebbe rifiutare questo token.');
        L.say(stat, warn.length ? 'warn' : '', 'Pronto: ' + steps.length + ' transazioni', [
          { t: 'Mint (generato ora): ' + mint, mono: true }, { t: 'Ricevuta ZLang (sha256 della specifica): ' + hash, mono: true },
          'Stima: ' + solN(c.total) + ' SOL di costi più ' + solN(s.seed) + ' SOL di liquidità, su devnet.', ...warn,
        ]);
        steps.forEach((st) => li(st.label)); run.disabled = false;
      } catch (e) { stat.className = 'zl-res'; err.textContent = 'Preparazione non riuscita: ' + e.message; console.error(e); }
      prep.disabled = false;
    });

    run.addEventListener('click', async () => {
      if (!plan || busy) return; busy = true; run.disabled = prep.disabled = true; err.textContent = '';
      const { steps, core } = plan, done = [], items = Array.from(list.children);
      const out = { mint: plan.mint, hash: plan.hash, txs: [] };
      try {
        for (let i = 0; i < steps.length; i++) {
          const st = steps[i], x = items[i]; mark(x, 'zl-now', 'costruzione…');
          const b = await st.build(), tx = new core.Transaction(); b.ixs.forEach((ix) => tx.add(ix));
          const r = await ctx.sendTx(tx, { cluster: CLUSTER, signers: b.signers, onStage: (g, sig) => mark(x, 'zl-now', g === 'sim' ? 'simulazione…' : g === 'sign' ? 'conferma nel wallet…' : g === 'send' ? 'invio…' : 'in conferma…', sig) });
          mark(x, 'zl-done', 'confermata', r.sig); out.txs.push({ id: st.id, sig: r.sig, units: r.units, meta: b.meta });
        }
        const pool = out.txs.find((t) => t.id === 'pool');
        const lines = [{ t: 'Mint: ' + plan.mint, mono: true }];
        if (pool && pool.meta) lines.push({ t: 'Pool: ' + pool.meta.pool, mono: true });
        lines.push('Mint e freeze authority ' + ((plan.s.rMint && plan.s.rFrz) ? 'revocate' : 'come scelto') + ', liquidità ' + (plan.s.lock ? 'bloccata per sempre' : 'non bloccata') + '. Ricevuta ZLang scritta nel Memo.');
        L.say(stat, '', 'Lancio completato su devnet', lines);
        const box = h('div', 'u-row u-mt10');
        const mk = (t, f) => { const b = h('button', 'zl-btn ghost sm', t); b.type = 'button'; b.addEventListener('click', f); box.appendChild(b); };
        mk('Ispeziona il mint', () => { ctx.open('inspector', plan.mint); });
        stat.append(h('div', 'u-mt6', ctx.link('Mint su explorer (devnet)', ctx.explorer('address', plan.mint, CLUSTER))), pool && pool.meta ? h('div', 'u-mt6', ctx.link('Pool su explorer (devnet)', ctx.explorer('address', pool.meta.pool, CLUSTER))) : '', box);
        window.__zlLast = out; const n = (L.store('zl_dev_launches') || 0) + 1; L.store('zl_dev_launches', n);
        paintBal();
      } catch (e) {
        const x = items.find((it) => it.className === 'zl-now'); if (x) mark(x, 'zl-fail', 'non riuscita', e.sig);
        L.say(stat, 'bad', 'Lancio interrotto', ['Motivo: ' + e.message, 'Quello che è già stato confermato resta su devnet. Su devnet non c\'è nessun fondo reale: puoi riprovare da capo con «Prepara».']);
        console.error(e);
      }
      busy = false; prep.disabled = false;
    });
    return {};
  },
};
