/* Modulo "Ispettore": legge un indirizzo o un mint e applica controlli in stile K.I.R.A. Sola lettura. Le soglie qui sono indicative:
   l'analisi completa e le soglie ufficiali di K.I.R.A. restano su kira.x-zdos.it. */
const EXT = {
  transferFeeConfig: ['warn', 'Commissione sui trasferimenti: chi lo ha creato incassa una quota a ogni trasferimento.'],
  permanentDelegate: ['bad', 'Delegato permanente: può spostare o bruciare i token di qualsiasi possessore.'],
  transferHook: ['warn', 'Hook sui trasferimenti: un programma esterno può bloccare i trasferimenti.'],
  defaultAccountState: ['warn', 'Stato predefinito dei conti: potrebbero nascere congelati.'],
  nonTransferable: ['warn', 'Non trasferibile.'],
  mintCloseAuthority: ['warn', 'Il mint può essere chiuso da una autorità.'],
  pausableConfig: ['warn', 'Il token può essere messo in pausa da una autorità.'],
  confidentialTransferMint: ['info', 'Trasferimenti riservati abilitati.'],
  metadataPointer: ['info', 'Puntatore ai metadati.'],
  tokenMetadata: ['info', 'Metadati nel mint.'],
  groupPointer: ['info', 'Puntatore di gruppo.'], tokenGroup: ['info', 'Gruppo.'], groupMemberPointer: ['info', 'Puntatore di appartenenza.'], tokenGroupMember: ['info', 'Membro di un gruppo.'],
  interestBearingConfig: ['warn', 'Interesse mostrato: è solo una visualizzazione, nessun rendimento reale.'],
  scaledUiAmountConfig: ['warn', 'Importo mostrato scalato: l\'importo visualizzato può differire da quello reale.'],
};
export default {
  mount(ctx, host) {
    const { h, short, solN } = ctx;
    const inp = h('input', 'zl-in mono'); inp.placeholder = 'Indirizzo di un mint, di un wallet o di un conto'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Indirizzo da ispezionare');
    const err = h('p', 'zl-err'), go = h('button', 'zl-btn sm', 'Ispeziona'); go.type = 'button';
    const out = h('div', 'u-mt12'); out.setAttribute('aria-live', 'polite');
    host.append(h('label', 'zl-l', 'Indirizzo'), inp, err, h('div', 'u-row u-mt8', go), out);
    const row = (kind, title, detail) => { const li = h('li', kind === 'ok' ? 'ok' : kind === 'info' ? 'ok' : 'no'); li.append(h('i', null, kind === 'ok' ? '✓' : kind === 'info' ? 'i' : '!'), h('div', null, title, h('small', null, detail))); return li; };
    const pct = (a, b) => (b > 0 ? Number((BigInt(a) * 10000n) / BigInt(b)) / 100 : 0);
    async function metaplex(mint) {
      const { PublicKey, METADATA_PROGRAM, Buffer } = await ctx.chain();
      const [pda] = PublicKey.findProgramAddressSync([Buffer.from('metadata'), METADATA_PROGRAM.toBuffer(), new PublicKey(mint).toBuffer()], METADATA_PROGRAM);
      const r = await ctx.rpc('getAccountInfo', [pda.toBase58(), { encoding: 'base64', commitment: 'confirmed' }]);
      if (!r.value) return null;
      const d = Uint8Array.from(atob(r.value.data[0]), (c) => c.charCodeAt(0)); const dv = new DataView(d.buffer);
      let o = 1 + 32 + 32; const rs = () => { const n = dv.getUint32(o, true); o += 4; const s = new TextDecoder().decode(d.subarray(o, o + n)); o += n; return s.replace(/\0+$/, ''); };
      const name = rs(), symbol = rs(), uri = rs(); o += 2;
      if (d[o] === 1) { o += 1 + 4 + dv.getUint32(o + 1, true) * 34; } else o += 1;
      o += 1; const isMutable = d[o] === 1;
      return { name, symbol, uri, isMutable };
    }
    async function mintReport(addr, info, program, cluster) {
      const items = [];
      const supply = info.supply, dec = info.decimals, tot = Number(supply) / 10 ** dec;
      items.push(info.mintAuthority ? row('warn', 'Mint authority attiva', short(info.mintAuthority) + ' può creare altri token.') : row('ok', 'Mint authority revocata', 'Nessun nuovo token potrà essere creato.'));
      items.push(info.freezeAuthority ? row('warn', 'Freeze authority attiva', short(info.freezeAuthority) + ' può bloccare i conti dei possessori.') : row('ok', 'Freeze authority revocata', 'Nessuno può bloccare i conti.'));
      const ext = info.extensions || [];
      items.push(row('info', program === 'spl-token-2022' ? 'Token-2022' : 'SPL Token classico', program === 'spl-token-2022' ? (ext.length ? 'Estensioni: ' + ext.map((e) => e.extension).join(', ') : 'Nessuna estensione.') : 'Nessuna estensione possibile.'));
      ext.forEach((e) => {
        const m = EXT[e.extension] || ['warn', 'Estensione non riconosciuta: leggila con attenzione.']; let d = m[1];
        if (e.extension === 'transferFeeConfig' && e.state) { const f = e.state.newerTransferFee || e.state.olderTransferFee; if (f) d += ' Attuale: ' + (f.transferFeeBasisPoints / 100) + '%.'; if (e.state.transferFeeConfigAuthority) d += ' Modificabile da ' + short(e.state.transferFeeConfigAuthority) + '.'; }
        if (e.extension === 'permanentDelegate' && e.state && e.state.delegate) d += ' Delegato: ' + short(e.state.delegate) + '.';
        if (m[0] !== 'info') items.push(row(m[0] === 'bad' ? 'warn' : m[0], 'Estensione ' + e.extension, d));
      });
      // metadati
      try {
        const tm = ext.find((e) => e.extension === 'tokenMetadata');
        if (tm && tm.state) items.push(row(tm.state.updateAuthority ? 'warn' : 'ok', 'Metadati: ' + (tm.state.name || '?') + ' ($' + (tm.state.symbol || '?') + ')', tm.state.updateAuthority ? 'Aggiornabili da ' + short(tm.state.updateAuthority) + '.' : 'Metadati bloccati.'));
        else if (program === 'spl-token') {
          const m = await metaplex(addr);
          items.push(m ? row(m.isMutable ? 'warn' : 'ok', 'Metadati: ' + (m.name || '?') + ' ($' + (m.symbol || '?') + ')', (m.isMutable ? 'Modificabili: nome, simbolo e immagine possono cambiare.' : 'Metadati bloccati.') + (m.uri ? '' : ' Nessun URI immagine.')) : row('warn', 'Metadati non trovati', 'Il token non ha metadati on-chain riconosciuti.'));
        }
      } catch (e) { items.push(row('info', 'Metadati non letti', e.message)); }
      // possessori
      let holders = null;
      try {
        const lg = await ctx.rpc('getTokenLargestAccounts', [addr, { commitment: 'confirmed' }]);
        const accs = lg.value.slice(0, 10), owners = await ctx.rpc('getMultipleAccounts', [accs.map((a) => a.address), { encoding: 'jsonParsed', commitment: 'confirmed' }]);
        holders = accs.map((a, i) => ({ acc: a.address, amt: a.amount, owner: owners.value[i] && owners.value[i].data.parsed ? owners.value[i].data.parsed.info.owner : null }));
        const t1 = holders.length ? pct(holders[0].amt, supply) : 0, t10 = pct(holders.reduce((s, x) => s + BigInt(x.amt), 0n).toString(), supply);
        items.push(row(t1 > 50 ? 'warn' : 'ok', 'Maggiore possessore: ' + t1.toFixed(2) + '%', t1 > 50 ? 'Oltre la metà della supply è in un solo conto (può essere un pool di liquidità).' : 'Nessun conto supera la metà della supply.'));
        items.push(row(t10 > 90 ? 'warn' : 'ok', 'Primi 10 conti: ' + t10.toFixed(2) + '%', t10 > 90 ? 'Supply molto concentrata.' : 'Supply meno concentrata.'));
      } catch (e) { items.push(row('info', 'Possessori non letti', e.message)); }
      const warns = items.filter((li) => li.className === 'no').length;
      const box = h('div');
      box.append(h('p', null, h('span', 'zl-badge ' + (warns ? 'no' : 'ok'), warns ? warns + (warns === 1 ? ' attenzione' : ' attenzioni') : 'Nessuna attenzione')), h('ul', 'zl-chk', ...items),
        h('dl', 'zl-kv', h('dt', null, 'Supply'), h('dd', null, ctx.itNum(tot, 0, Math.min(dec, 6))), h('dt', null, 'Decimali'), h('dd', null, String(dec)), h('dt', null, 'Programma'), h('dd', null, program === 'spl-token-2022' ? 'Token-2022' : 'SPL Token')));
      if (holders) {
        const tb = h('tbody'); holders.forEach((x) => tb.appendChild(h('tr', null, h('td', 'mono', x.owner ? ctx.link(short(x.owner), ctx.explorer('address', x.owner, cluster)) : short(x.acc)), h('td', 'n', pct(x.amt, supply).toFixed(2) + '%'))));
        const tw = h('div', 'zl-tw'); tw.appendChild(h('table', 'zl-t', h('thead', null, h('tr', null, h('th', null, 'Possessore'), h('th', 'n', 'Quota'))), tb)); box.append(h('h3', null, 'Maggiori possessori'), tw);
      }
      box.append(h('p', 'zl-note', 'Lettura on-chain in sola lettura, soglie indicative. Per l\'analisi completa di K.I.R.A. apri ', ctx.link('kira.x-zdos.it', 'https://kira.x-zdos.it/'), '. Nessun consiglio di investimento.'));
      return box;
    }
    async function run(a) {
      if (a) inp.value = a; const addr = inp.value.trim(), cluster = ctx.cluster; err.textContent = ''; out.textContent = '';
      if (!ctx.isAddr(addr)) { err.textContent = 'Indirizzo Solana non valido.'; return; }
      go.disabled = true; out.textContent = 'Lettura su ' + cluster + '…';
      try {
        const r = await ctx.rpc('getAccountInfo', [addr, { encoding: 'jsonParsed', commitment: 'confirmed' }]);
        out.textContent = '';
        if (!r.value) { out.append(h('p', 'zl-note', 'Nessun conto su ' + cluster + ' a questo indirizzo: mai creato o senza SOL.')); go.disabled = false; return; }
        const v = r.value, d = v.data, parsed = d && d.parsed;
        out.append(h('p', 'zl-sub u-m0', h('span', 'mono', ctx.link(short(addr), ctx.explorer('address', addr, cluster))), ' · ', cluster === 'devnet' ? 'devnet' : 'mainnet'));
        if (parsed && parsed.type === 'mint') out.append(await mintReport(addr, parsed.info, d.program, cluster));
        else if (parsed && parsed.type === 'account') {
          const i = parsed.info;
          out.append(h('dl', 'zl-kv', h('dt', null, 'Tipo'), h('dd', null, 'Conto token'), h('dt', null, 'Mint'), h('dd', 'mono', ctx.KNOWN[i.mint] || short(i.mint)), h('dt', null, 'Proprietario'), h('dd', 'mono', short(i.owner)), h('dt', null, 'Saldo'), h('dd', null, i.tokenAmount.uiAmountString), h('dt', null, 'Stato'), h('dd', null, i.state), h('dt', null, 'Delegato'), h('dd', null, i.delegate ? short(i.delegate) : 'nessuno')));
          const b = h('button', 'zl-btn ghost sm u-mt8', 'Ispeziona il mint'); b.type = 'button'; b.addEventListener('click', () => run(i.mint)); out.append(b);
        } else if (v.executable) out.append(h('dl', 'zl-kv', h('dt', null, 'Tipo'), h('dd', null, 'Programma eseguibile'), h('dt', null, 'Loader'), h('dd', 'mono', short(v.owner)), h('dt', null, 'Saldo'), h('dd', null, solN(v.lamports) + ' SOL')), h('p', 'zl-note', 'Se il programma è aggiornabile, chi ne ha l\'autorità può cambiarlo. Qui non viene letta.'));
        else {
          out.append(h('dl', 'zl-kv', h('dt', null, 'Tipo'), h('dd', null, d && d.program === 'system' || v.owner === '11111111111111111111111111111111' ? 'Wallet (conto di sistema)' : 'Conto di un programma'), h('dt', null, 'Saldo'), h('dd', null, solN(v.lamports) + ' SOL'), h('dt', null, 'Proprietario'), h('dd', 'mono', short(v.owner)), h('dt', null, 'Dati'), h('dd', null, (d && d.space != null ? d.space : (d[0] ? atob(d[0]).length : 0)) + ' byte')));
          const row2 = h('div', 'u-row u-mt8'); [['Token e saldo', 'account'], ['Storico', 'history']].forEach(([t, id]) => { const b = h('button', 'zl-btn ghost sm', t); b.type = 'button'; b.addEventListener('click', () => ctx.open(id, addr)); row2.appendChild(b); }); out.append(row2);
        }
      } catch (e) { out.textContent = ''; err.textContent = 'Lettura non riuscita: ' + e.message; }
      go.disabled = false;
    }
    go.addEventListener('click', () => run()); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    ctx.on('cluster', () => { out.textContent = ''; });
    return { run };
  },
};
