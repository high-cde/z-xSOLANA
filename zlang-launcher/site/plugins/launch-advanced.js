/* Modulo "Opzioni avanzate di lancio": estensioni Token-2022, metadati, note. Alimentano la specifica ZLang e il lancio su devnet. */
export default {
  mount(ctx, host) {
    const { h, L } = ctx, A = ctx.adv, $ = (id) => document.getElementById(id);
    A.transferFeeBps = A.transferFeeBps || 0; A.immutableMeta = !!A.immutableMeta; A.metaUri = A.metaUri || '';
    host.textContent = '';
    const tgl = (title, desc, checked, onch) => { const i = h('input'); i.type = 'checkbox'; i.checked = checked; i.addEventListener('change', () => onch(i.checked)); return [h('label', 'zl-tg', i, h('span', 'zl-sw'), h('span', null, h('b', null, title), h('span', 'd', desc))), i]; };
    const push = () => { A.spec = { immutableMeta: A.immutableMeta, transferFeeBps: A.transferFeeBps }; ctx.spec(A.spec); };

    const [mLbl] = tgl('Blocca i metadati', 'Nome, simbolo e immagine non potranno più cambiare, nemmeno da te. Se sbagli un campo non si corregge.', A.immutableMeta, (v) => { A.immutableMeta = v; push(); });
    const tfI = h('input', 'zl-in mono'); tfI.type = 'text'; tfI.inputMode = 'numeric'; tfI.value = A.transferFeeBps || ''; tfI.placeholder = 'punti base, es. 100 = 1%'; tfI.setAttribute('aria-label', 'Commissione sui trasferimenti in punti base');
    const tfE = h('p', 'zl-err'), tfW = h('p', 'zl-note');
    const stdSel = $('fStd');
    function tfPaint() {
      const t22 = stdSel.value === 't22'; tfI.disabled = !t22;
      if (!t22) { A.transferFeeBps = 0; tfI.value = ''; tfW.textContent = 'Disponibile solo con lo standard Token-2022: sceglilo nel modulo qui sopra.'; }
      else tfW.textContent = A.transferFeeBps > 0
        ? 'Attenzione: ogni trasferimento di questo token, anche gli scambi nel pool, trattiene ' + (A.transferFeeBps / 100) + '% a favore di chi ha creato il token. Wallet, pool e controlli di sicurezza lo segnalano come rischio, e alcuni servizi non accettano questi token. La percentuale viene fissata e non è più modificabile. Per default è spenta, e non è consigliata.'
        : 'Spenta (consigliato). Se la attivi, ogni trasferimento trattiene una quota per chi crea il token: molti la considerano un rischio. Con la commissione attiva puoi mettere nel pool al massimo il 90% della supply.';
    }
    tfI.addEventListener('input', () => {
      tfE.textContent = ''; const v = tfI.value.trim() === '' ? 0 : Number(tfI.value);
      if (!Number.isInteger(v) || v < 0 || v > 500) { tfE.textContent = 'Intero tra 0 e 500 punti base (massimo 5%).'; return; }
      A.transferFeeBps = v; tfPaint(); push();
    });
    stdSel.addEventListener('change', () => { tfPaint(); push(); });
    const uri = h('input', 'zl-in mono'); uri.type = 'url'; uri.inputMode = 'url'; uri.placeholder = 'https://…/metadata.json (facoltativo)'; uri.value = A.metaUri; uri.setAttribute('aria-label', 'URI del JSON dei metadati');
    const uErr = h('p', 'zl-err');
    uri.addEventListener('input', () => { uErr.textContent = ''; const v = uri.value.trim(); if (v) { try { if (new URL(v).protocol !== 'https:') throw 0; if (v.length > 200) { uErr.textContent = 'Massimo 200 caratteri.'; return; } } catch (e) { uErr.textContent = 'Serve un indirizzo https://'; return; } } A.metaUri = v; });
    const dj = h('button', 'zl-btn ghost sm', 'Scarica il JSON dei metadati'); dj.type = 'button';
    dj.addEventListener('click', () => {
      const s = L.read(); const j = { name: s.name, symbol: s.sym, description: '', image: s.img || '' };
      const u = URL.createObjectURL(new Blob([JSON.stringify(j, null, 2)], { type: 'application/json' })); const a = h('a'); a.href = u; a.download = 'metadata.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    });
    const pr = h('button', 'zl-btn ghost sm', 'Priorità e unità di calcolo'), vs = h('button', 'zl-btn ghost sm', 'Anteprima vesting'); pr.type = vs.type = 'button';
    pr.addEventListener('click', () => ctx.open('fees')); vs.addEventListener('click', () => ctx.open('vesting'));
    host.append(h('h2', null, 'Opzioni avanzate'), h('p', 'zl-sub', 'Per chi vuole di più. Le opzioni entrano nella specifica ZLang e nel suo hash. I valori predefiniti sono i più prudenti.'),
      mLbl,
      h('h3', null, 'Token-2022: commissione sui trasferimenti'), tfI, tfE, tfW,
      h('h3', null, 'Metadati e immagine'),
      h('p', 'zl-note u-m0', 'Il launcher non carica file e non ospita immagini: pubblica tu l\'immagine su un indirizzo https stabile. I wallet leggono di solito un file JSON (nome, simbolo, immagine): scarica quello pronto, mettilo online e incolla qui il suo indirizzo. Se lasci vuoto, in chain va l\'indirizzo dell\'immagine, che alcuni wallet non mostrano.'),
      h('label', 'zl-l', 'URI del JSON dei metadati'), uri, uErr, h('div', 'u-row u-mt8', dj),
      h('h3', null, 'Altri strumenti'), h('div', 'u-row', pr, vs),
      h('p', 'zl-note', 'Revoca di mint e freeze e blocco LP si impostano nella sezione «Sicurezza» del modulo. Nessun nome del token viene riservato o verificato altrove.'));
    tfPaint(); push();
    return {};
  },
};
