/* Modulo "Verifica firme": verifica firme ed25519, ricevute ZLang e firma un messaggio di prova (non è una transazione). */
export default {
  mount(ctx, host) {
    const { h, short, L } = ctx;
    const dec = (s) => {
      s = s.trim(); if (/^[0-9a-fA-F]{128}$/.test(s)) return Uint8Array.from(s.match(/../g).map((x) => parseInt(x, 16)));
      const b = ctx.b58dec(s); if (b && b.length === 64) return b;
      try { const u = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)); if (u.length === 64) return u; } catch (e) { /* no */ }
      return null;
    };
    // --- 1. firma di messaggio
    const a = h('input', 'zl-in mono'); a.placeholder = 'Indirizzo che avrebbe firmato'; a.spellcheck = false; a.setAttribute('aria-label', 'Indirizzo');
    const m = h('textarea', 'zl-in'); m.rows = 3; m.placeholder = 'Messaggio (testo esatto)'; m.setAttribute('aria-label', 'Messaggio');
    const s = h('input', 'zl-in mono'); s.placeholder = 'Firma (base58, base64 o esadecimale)'; s.spellcheck = false; s.setAttribute('aria-label', 'Firma');
    const err = h('p', 'zl-err'), res = h('div', 'zl-res'); res.setAttribute('role', 'status'); res.tabIndex = -1;
    const vb = h('button', 'zl-btn sm', 'Verifica'), sb = h('button', 'zl-btn ghost sm', 'Firma un messaggio di prova col wallet'); vb.type = sb.type = 'button';
    host.append(h('h3', 'u-m0t', '1 · Firma di un messaggio'), h('label', 'zl-l', 'Indirizzo'), a, h('label', 'zl-l', 'Messaggio'), m, h('label', 'zl-l', 'Firma'), s, err, h('div', 'u-row u-mt8', vb, sb), res,
      h('p', 'zl-note', 'La verifica avviene nel tuo browser, senza inviare nulla. Per le firme di accesso ZDOS (prefisso «ZDOS Firma v1») usa anche ', h('a', null, 'la pagina Verifica'), '.'));
    host.querySelector('a').href = '/verifica/';
    vb.addEventListener('click', async () => {
      err.textContent = ''; res.className = 'zl-res';
      const pk = ctx.b58dec(a.value.trim()), sg = dec(s.value);
      if (!pk || pk.length !== 32) { err.textContent = 'Indirizzo non valido.'; return; }
      if (!sg) { err.textContent = 'Firma non valida: servono 64 byte in base58, base64 o esadecimale.'; return; }
      if (!m.value) { err.textContent = 'Scrivi il messaggio.'; return; }
      const { verifySignature } = await ctx.chain();
      const ok = verifySignature(new TextEncoder().encode(m.value), sg, pk);
      L.say(res, ok ? '' : 'bad', ok ? 'Firma valida' : 'Firma non valida', [ok ? 'Il messaggio è stato firmato dalla chiave di ' + short(a.value.trim()) + '.' : 'La firma non corrisponde a questo indirizzo e a questo messaggio (attenzione a spazi e a capo).']);
    });
    sb.addEventListener('click', async () => {
      err.textContent = ''; const p = ctx.wallet.prov;
      if (!p || !ctx.wallet.address || !p.signMessage) { err.textContent = 'Collega Phantom per firmare un messaggio.'; return; }
      const msg = 'ZLang Hub · prova di firma (non è una transazione) · ' + new Date().toISOString();
      try {
        const r = await p.signMessage(new TextEncoder().encode(msg), 'utf8'); const sig = r.signature || r;
        m.value = msg; a.value = ctx.wallet.address; s.value = Array.from(new Uint8Array(sig)).map((x) => ('0' + x.toString(16)).slice(-2)).join('');
        L.say(res, '', 'Messaggio firmato', ['Messaggio e firma sono nei campi: premi «Verifica». Nessuna transazione è stata creata.']);
      } catch (e) { err.textContent = 'Firma annullata.'; }
    });
    // --- 2. ricevuta ZLang
    const spec = h('textarea', 'zl-in mono'); spec.rows = 5; spec.placeholder = 'Incolla la specifica ZLang del lancio'; spec.setAttribute('aria-label', 'Specifica ZLang');
    const tx = h('input', 'zl-in mono'); tx.placeholder = 'Firma della transazione con la ricevuta (Memo)'; tx.spellcheck = false; tx.setAttribute('aria-label', 'Firma della transazione');
    const err2 = h('p', 'zl-err'), res2 = h('div', 'zl-res'); res2.setAttribute('role', 'status'); res2.tabIndex = -1;
    const rb = h('button', 'zl-btn sm', 'Verifica la ricevuta'), cur = h('button', 'zl-btn ghost sm', 'Usa la specifica della scheda Crea'); rb.type = cur.type = 'button';
    host.append(h('h3', null, '2 · Ricevuta ZLang di un lancio'), h('p', 'zl-note u-m0', 'Controlla che l\'hash SHA-256 della specifica sia quello scritto nel Memo della transazione, sulla rete selezionata nell\'Hub.'), h('label', 'zl-l', 'Specifica'), spec, h('label', 'zl-l', 'Transazione'), tx, err2, h('div', 'u-row u-mt8', rb, cur), res2);
    cur.addEventListener('click', () => { const c = L.current(); if (c && c.spec) spec.value = c.spec; });
    rb.addEventListener('click', async () => {
      err2.textContent = ''; res2.className = 'zl-res';
      if (!spec.value.trim() || !/^[1-9A-HJ-NP-Za-km-z]{60,100}$/.test(tx.value.trim())) { err2.textContent = 'Servono la specifica e la firma della transazione.'; return; }
      rb.disabled = true;
      try {
        const hash = await ctx.sha256(spec.value);
        const t = await ctx.rpc('getTransaction', [tx.value.trim(), { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]);
        if (!t) { L.say(res2, 'bad', 'Transazione non trovata', ['Su ' + ctx.cluster + ' non c\'è questa transazione. Controlla la rete scelta nell\'Hub.']); rb.disabled = false; return; }
        const memos = t.transaction.message.instructions.filter((i) => i.program === 'spl-memo' || (i.programId && i.programId.indexOf('MemoSq4g') === 0)).map((i) => (typeof i.parsed === 'string' ? i.parsed : ''));
        const want = 'ZLANG:LAUNCH:v1:' + hash, ok = memos.indexOf(want) >= 0;
        L.say(res2, ok ? '' : 'bad', ok ? 'Ricevuta valida' : 'Ricevuta non corrispondente', [{ t: 'Hash della specifica: ' + hash, mono: true }, memos.length ? { t: 'Memo nella transazione: ' + memos.join(' | '), mono: true } : 'La transazione non contiene Memo.', t.meta && t.meta.err ? 'Attenzione: la transazione risulta fallita.' : (ok ? 'La specifica che vedi è esattamente quella registrata on-chain.' : 'La specifica non è quella registrata: anche una virgola cambia l\'hash.')]);
      } catch (e) { err2.textContent = 'Lettura non riuscita: ' + e.message; }
      rb.disabled = false;
    });
    return {};
  },
};
