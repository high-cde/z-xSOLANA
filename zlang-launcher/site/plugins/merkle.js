/* Modulo "Costruttore di airdrop (Merkle)": radice e prove da un elenco indirizzo,importo. Tutto nel browser, non invia nulla.
   Schema ZLang v1 (sperimentale): foglia = SHA-256("zlang-leaf|indirizzo|importo"), nodo = SHA-256(hex sinistro + hex destro), ultimo nodo duplicato se dispari. */
export default {
  mount(ctx, host) {
    const { h, L } = ctx;
    const ta = h('textarea', 'zl-in mono'); ta.rows = 6; ta.spellcheck = false; ta.placeholder = 'indirizzo,importo\nindirizzo,importo'; ta.setAttribute('aria-label', 'Elenco indirizzo,importo');
    const err = h('p', 'zl-err'), out = h('div', 'u-mt10'), go = h('button', 'zl-btn sm', 'Calcola radice e prove'), dl = h('button', 'zl-btn ghost sm', 'Scarica le prove (JSON)'); go.type = dl.type = 'button'; dl.hidden = true;
    const ex = h('button', 'zl-btn ghost sm', 'Inserisci un esempio'); ex.type = 'button';
    host.append(h('p', 'zl-note u-m0', 'Importi in unità minime (interi). Massimo 2.000 righe. Serve a preparare un airdrop a merito: il programma on-chain che lo riscuote non è ancora attivo, quindi qui non parte nessun invio.'), h('label', 'zl-l', 'Elenco'), ta, err, h('div', 'u-row u-mt8', go, ex, dl), out);
    let last = null;
    ex.addEventListener('click', () => { ta.value = ['6UyuFagPPUM1LXrhqU3XXRQYA8YpxcPLNKcjVvM6Wn2j,1000000', '9n4kM7eNUqvuDvmS2rPh7GePk1uSLSUf8aAnpyeebhHc,2500000', 'FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP,500000'].join('\n'); });
    async function calc() {
      err.textContent = ''; out.textContent = ''; dl.hidden = true;
      const lines = ta.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean), rows = [], seen = {};
      if (!lines.length) { err.textContent = 'Incolla almeno una riga.'; return; }
      if (lines.length > 2000) { err.textContent = 'Massimo 2.000 righe.'; return; }
      for (let i = 0; i < lines.length; i++) {
        const [a, v] = lines[i].split(/[,;\t]/).map((x) => (x || '').trim());
        if (!ctx.isAddr(a)) { err.textContent = 'Riga ' + (i + 1) + ': indirizzo non valido.'; return; }
        if (!/^[0-9]{1,20}$/.test(v || '') || BigInt(v) < 1n || BigInt(v) >= (1n << 64n)) { err.textContent = 'Riga ' + (i + 1) + ': importo intero positivo (u64).'; return; }
        if (seen[a]) { err.textContent = 'Riga ' + (i + 1) + ': indirizzo duplicato.'; return; }
        seen[a] = 1; rows.push([a, v]);
      }
      const leaves = await Promise.all(rows.map((r) => ctx.sha256('zlang-leaf|' + r[0] + '|' + r[1])));
      const levels = [leaves];
      while (levels[levels.length - 1].length > 1) { const c = levels[levels.length - 1], n = []; for (let i = 0; i < c.length; i += 2) n.push(ctx.sha256(c[i] + (c[i + 1] || c[i]))); levels.push(await Promise.all(n)); }
      const root = levels[levels.length - 1][0];
      const proof = (i) => { const p = []; for (let l = 0; l < levels.length - 1; l++) { const sib = i ^ 1, cur = levels[l]; p.push({ hash: cur[sib] || cur[i], side: i % 2 ? 'left' : 'right' }); i >>= 1; } return p; };
      const total = rows.reduce((s, r) => s + BigInt(r[1]), 0n);
      last = { scheme: 'zlang-merkle-v1', root, count: rows.length, total: total.toString(), entries: rows.map((r, i) => ({ address: r[0], amount: r[1], leaf: leaves[i], proof: proof(i) })) };
      out.append(h('dl', 'zl-kv', h('dt', null, 'Righe'), h('dd', null, String(rows.length)), h('dt', null, 'Totale'), h('dd', null, L.itNum(Number(total))), h('dt', null, 'Radice'), h('dd', 'mono', root)));
      // verifica di una prova
      const sel = h('select', 'zl-in'); rows.slice(0, 200).forEach((r, i) => { const o = h('option', null, ctx.short(r[0]) + ' · ' + r[1]); o.value = i; sel.appendChild(o); });
      const vb = h('button', 'zl-btn ghost sm u-mt8', 'Verifica la prova selezionata'); vb.type = 'button'; const res = h('div', 'zl-res'); res.setAttribute('role', 'status'); res.tabIndex = -1;
      vb.addEventListener('click', async () => {
        const e = last.entries[parseInt(sel.value, 10)]; let cur = await ctx.sha256('zlang-leaf|' + e.address + '|' + e.amount);
        for (const p of e.proof) cur = await ctx.sha256(p.side === 'left' ? p.hash + cur : cur + p.hash);
        const ok = cur === last.root; L.say(res, ok ? '' : 'bad', ok ? 'Prova valida' : 'Prova non valida', ['Passi: ' + e.proof.length + ' · radice ricalcolata ' + (ok ? 'uguale' : 'diversa') + ' alla radice calcolata.']);
      });
      out.append(h('label', 'zl-l u-mt10', 'Controlla una prova'), sel, vb, res); dl.hidden = false;
    }
    go.addEventListener('click', calc);
    dl.addEventListener('click', () => { if (!last) return; const u = URL.createObjectURL(new Blob([JSON.stringify(last, null, 1)], { type: 'application/json' })); const a = h('a'); a.href = u; a.download = 'zlang-merkle-' + last.root.slice(0, 8) + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); });
    return {};
  },
};
