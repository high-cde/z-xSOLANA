/* ZLang by ZDOS — Hub Solana: registro dei moduli, rete, wallet, invio guidato. Nessuna chiave sul server: ogni firma è del tuo wallet. © ZDOS1.3 */
const L = window.ZLLauncher;
const $ = (id) => document.getElementById(id);
const { el, solN, itNum, short, store, sha256 } = L;

const CFG = {
  devnet: { rpc: 'https://api.devnet.solana.com' },
  mainnet: { rpcs: ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'] },
  partyPool: '9n4kM7eNUqvuDvmS2rPh7GePk1uSLSUf8aAnpyeebhHc',
  service: '6UyuFagPPUM1LXrhqU3XXRQYA8YpxcPLNKcjVvM6Wn2j',
};
const S = { cluster: store('zl_cluster') === 'mainnet' ? 'mainnet' : 'devnet', mode: 'demo', on: { cluster: [], wallet: [], mode: [] }, adv: {}, settings: Object.assign({ cuLimit: 0, cuPrice: 0 }, store('zl_prio') || {}) };
const emit = (k, v) => S.on[k].forEach((f) => { try { f(v); } catch (e) { console.error(e); } });

/* ---------- utilità ---------- */
function h(tag, cls, ...kids) {
  const e = document.createElement(tag); if (cls) e.className = cls;
  kids.flat().forEach((k) => { if (k == null || k === false) return; e.appendChild(typeof k === 'string' || typeof k === 'number' ? document.createTextNode(String(k)) : k); });
  return e;
}
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58dec(s) {
  let n = 0n; for (const c of s) { const i = B58.indexOf(c); if (i < 0) return null; n = n * 58n + BigInt(i); }
  const out = []; while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; } out.reverse();
  let z = 0; for (const c of s) { if (c === '1') z++; else break; }
  return Uint8Array.from([...new Array(z).fill(0), ...out]);
}
const isAddr = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s) && (b58dec(s) || []).length === 32;
function explorer(kind, id, cluster) { cluster = cluster || S.cluster; return 'https://explorer.solana.com/' + kind + '/' + id + (cluster === 'devnet' ? '?cluster=devnet' : ''); }
function link(text, href) { const a = h('a', null, text); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
const KNOWN = { 'FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP': 'L$D', 'So11111111111111111111111111111111111111112': 'wSOL', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v': 'USDC' };

/* ---------- RPC (JSON-RPC via fetch, nessun websocket) ---------- */
async function rpc(method, params, cluster) {
  cluster = cluster || S.cluster;
  const urls = cluster === 'devnet' ? [CFG.devnet.rpc] : CFG.mainnet.rpcs;
  let last;
  for (const u of urls) {
    const ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), 25000);
    let retry = false;
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || [] }), signal: ctrl.signal, referrerPolicy: 'no-referrer' });
      let j = null; try { j = await r.json(); } catch (e) { /* non json */ }
      if (j && j.error) { last = new Error(j.error.message || 'errore RPC'); last.code = j.error.code; retry = /block|too many|forbidden|not available|limit|rate|personal token/i.test(last.message) || r.status === 429 || r.status === 403; if (retry) last = new Error('RPC pubblico: richiesta limitata o rifiutata (serve un RPC dedicato per questa lettura)'); }
      else if (!r.ok || !j) { last = new Error('RPC: risposta ' + r.status); retry = true; }
      else return j.result;
    } catch (e) { last = e.name === 'AbortError' ? new Error('RPC: nessuna risposta') : e; retry = true; }
    finally { clearTimeout(to); }
    if (!retry) throw last;
  }
  throw last || new Error('RPC non raggiungibile');
}

/* ---------- wallet (solo Phantom, firma sempre su richiesta esplicita) ---------- */
const prov = () => (window.phantom && window.phantom.solana) || (window.solana && window.solana.isPhantom ? window.solana : null);
const wallet = {
  get prov() { return prov(); },
  get address() { const p = prov(); return p && p.publicKey && (p.isConnected !== false) ? p.publicKey.toString() : null; },
  async connect() { const p = prov(); if (!p) throw new Error('Phantom non trovato'); const r = await p.connect(); const a = (r && r.publicKey ? r.publicKey : p.publicKey).toString(); emit('wallet', a); L.onConnect(a); return a; },
};
(function bindWallet() {
  const p = prov(); if (!p || !p.on) return;
  p.on('connect', () => { emit('wallet', wallet.address); if (wallet.address) L.onConnect(wallet.address); });
  p.on('disconnect', () => emit('wallet', null));
  p.on('accountChanged', () => emit('wallet', wallet.address));
})();


/* conti token di un proprietario (SPL e Token-2022), normalizzati */
const PROGS = { Tokenkeg: ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'SPL'], Tokenz: ['TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', 'Token-2022'] };
async function tokenAccounts(owner, cluster) {
  const out = [];
  for (const k of Object.keys(PROGS)) {
    const r = await rpc('getTokenAccountsByOwner', [owner, { programId: PROGS[k][0] }, { encoding: 'jsonParsed', commitment: 'confirmed' }], cluster);
    for (const a of r.value) {
      const i = a.account.data.parsed.info, ta = i.tokenAmount;
      out.push({ pubkey: a.pubkey, program: PROGS[k][0], programName: PROGS[k][1], mint: i.mint, amount: ta.amount, decimals: ta.decimals, ui: ta.uiAmountString, state: i.state, delegate: i.delegate || null, delegated: i.delegatedAmount ? i.delegatedAmount.uiAmountString : null, closeAuthority: i.closeAuthority || null, isNative: !!i.isNative, lamports: a.account.lamports, ext: (i.extensions || []).map((e) => e.extension), withheld: ((i.extensions || []).find((e) => e.extension === 'transferFeeAmount') || { state: { withheldAmount: 0 } }).state.withheldAmount });
    }
  }
  return out;
}

/* ---------- catena (moduli pesanti, caricati solo al bisogno) ---------- */
let _core, _launch;
const chain = () => (_core = _core || import('/launcher/chain/core.js'));
const launch = () => (_launch = _launch || import('/launcher/chain/launch.js'));
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

/**
 * Invio guidato: simula, chiede la firma al wallet (sempre su azione dell'utente), invia, attende la conferma.
 * Su mainnet serve opts.confirmed === true (spunta esplicita nella schermata del modulo).
 */
async function sendTx(tx, opts) {
  const { cluster, confirmed, signers = [], onStage = () => { } } = opts;
  if (cluster !== 'devnet' && cluster !== 'mainnet') throw new Error('Rete non valida');
  if (cluster === 'mainnet' && confirmed !== true) throw new Error('Mainnet: serve la tua conferma esplicita prima della firma.');
  const p = prov(), addr = wallet.address;
  if (!p || !addr) throw new Error('Collega Phantom per firmare.');
  if (!tx.feePayer) { const { PublicKey } = await chain(); tx.feePayer = new PublicKey(addr); }
  const bh = await rpc('getLatestBlockhash', [{ commitment: 'confirmed' }], cluster);
  tx.recentBlockhash = bh.value.blockhash;
  if (signers.length) tx.partialSign(...signers);
  onStage('sim');
  const sim = await rpc('simulateTransaction', [b64(tx.serialize({ requireAllSignatures: false, verifySignatures: false })), { encoding: 'base64', sigVerify: false, commitment: 'confirmed' }], cluster);
  if (sim.value.err) throw new Error('Simulazione fallita: ' + JSON.stringify(sim.value.err) + ((sim.value.logs || []).length ? ' · ' + sim.value.logs.slice(-4).join(' | ') : ''));
  onStage('sign');
  const signed = await p.signTransaction(tx);
  onStage('send');
  const sig = await rpc('sendTransaction', [b64(signed.serialize()), { encoding: 'base64', skipPreflight: true, maxRetries: 3 }], cluster);
  onStage('confirm', sig);
  const t0 = Date.now();
  while (Date.now() - t0 < 70000) {
    const r = await rpc('getSignatureStatuses', [[sig]], cluster), s = r && r.value && r.value[0];
    if (s) { if (s.err) throw Object.assign(new Error('Transazione rifiutata: ' + JSON.stringify(s.err)), { sig }); if (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized') return { sig, units: sim.value.unitsConsumed }; }
    await new Promise((r2) => setTimeout(r2, 1200));
  }
  throw Object.assign(new Error('Conferma non arrivata in tempo: controlla l\'explorer.'), { sig });
}

/* ---------- registro moduli ---------- */
const REG = { manifest: null, loaded: {}, inst: {}, state: store('zl_plugins') || {} };
const enabled = (p) => REG.state[p.id] == null ? p.default !== false : !!REG.state[p.id];
async function loadManifest() {
  if (REG.manifest) return REG.manifest;
  try { const r = await fetch('/launcher/plugins/manifest.json', { cache: 'no-cache' }); REG.manifest = await r.json(); } catch (e) { REG.manifest = { plugins: [] }; }
  try { const c = await (await fetch('/launcher/config.json', { cache: 'no-cache' })).json(); if (c.partyPool) CFG.partyPool = c.partyPool; if (c.service) CFG.service = c.service; if (c.mainnetRpcs) CFG.mainnet.rpcs = c.mainnetRpcs; } catch (e) { /* default */ }
  return REG.manifest;
}
function ctxFor() {
  return {
    get cluster() { return S.cluster; }, get mode() { return S.mode; }, on(k, f) { S.on[k].push(f); },
    wallet, rpc, chain, launch, sendTx, tokenAccounts, settings: S.settings, adv: S.adv, cfg: CFG, explorer, link, h, el, L, solN, itNum, short, store, sha256, b58dec, isAddr, KNOWN,
    say: L.say, spec(extra) { Object.assign(L.X, extra); L.render(); },
    saveSettings() { store('zl_prio', S.settings); },
    open: (id, arg) => openPlugin(id, arg),
  };
}
const CTX = ctxFor();
async function mountPlugin(p, host) {
  if (REG.inst[p.id]) return REG.inst[p.id];
  const mod = await import('/launcher/plugins/' + p.module);
  host.textContent = '';
  REG.inst[p.id] = (await mod.default.mount(CTX, host)) || {};
  return REG.inst[p.id];
}
async function openPlugin(id, arg) {
  tab('hub');
  const card = document.querySelector('.zl-plug[data-id="' + id + '"]'); if (!card) return;
  const cb = card.querySelector('input[type=checkbox]'); if (!cb.checked) { cb.checked = true; cb.dispatchEvent(new Event('change')); }
  const btn = card.querySelector('.zl-plugopen'); if (btn.getAttribute('aria-expanded') !== 'true') await toggleCard(card, true);
  const inst = REG.inst[id]; if (inst && inst.run && arg != null) inst.run(arg);
  card.scrollIntoView({ block: 'start' });
}
function tab(name) { const t = document.querySelector('.zl-tab[data-p="' + name + '"]'); if (t) t.click(); }

const BADGE = { read: ['sola lettura', 'ok'], sign: ['firma tua', 'no'], local: ['solo nel browser', 'ok'] };
async function toggleCard(card, open) {
  const btn = card.querySelector('.zl-plugopen'), body = card.querySelector('.zl-plugbody'), p = card.__p;
  const want = open == null ? btn.getAttribute('aria-expanded') !== 'true' : open;
  btn.setAttribute('aria-expanded', want); body.hidden = !want; btn.textContent = want ? 'Chiudi' : 'Apri lo strumento';
  if (want && !REG.inst[p.id]) {
    body.textContent = 'Caricamento…';
    try { await mountPlugin(p, body); } catch (e) { body.textContent = 'Modulo non caricato: ' + e.message; console.error(e); }
  }
}
function renderCard(p) {
  const card = h('article', 'zl-card zl-plug'); card.dataset.id = p.id; card.__p = p;
  const bd = BADGE[p.kind] || BADGE.read;
  const sw = h('label', 'zl-tgm'); const cb = h('input'); cb.type = 'checkbox'; cb.checked = enabled(p); cb.setAttribute('aria-label', 'Attiva ' + p.title);
  sw.append(cb, h('span', 'zl-sw'), h('span', null, 'Attivo'));
  const head = h('div', 'zl-plughead', h('div', null, h('h3', null, p.title, ' ', h('span', 'zl-badge ' + bd[1], bd[0])), h('p', 'zl-sub u-m0', p.desc)), sw);
  const btn = h('button', 'zl-btn ghost sm zl-plugopen u-mt10', 'Apri lo strumento'); btn.type = 'button'; btn.setAttribute('aria-expanded', 'false');
  const body = h('div', 'zl-plugbody'); body.hidden = true;
  card.append(head, btn, body);
  const sync = () => { card.classList.toggle('off', !cb.checked); btn.hidden = !cb.checked; if (!cb.checked) { body.hidden = true; btn.setAttribute('aria-expanded', 'false'); } };
  cb.addEventListener('change', () => { REG.state[p.id] = cb.checked; store('zl_plugins', REG.state); sync(); });
  btn.addEventListener('click', () => toggleCard(card));
  sync(); return card;
}
let hubReady = false;
async function initHub() {
  if (hubReady) return; hubReady = true;
  const m = await loadManifest(), grid = $('hubGrid'); grid.textContent = '';
  m.plugins.filter((p) => p.slot === 'hub').forEach((p) => grid.appendChild(renderCard(p)));
  if (!grid.children.length) grid.appendChild(h('p', 'zl-note', 'Nessun modulo disponibile.'));
  const acc = grid.querySelector('.zl-plug[data-id="account"]'); if (acc && acc.__p && enabled(acc.__p) && wallet.address) toggleCard(acc, true);
}

/* ---------- rete e wallet nella barra dell'Hub ---------- */
function paintCluster() {
  $('clDev').classList.toggle('on', S.cluster === 'devnet'); $('clDev').setAttribute('aria-pressed', S.cluster === 'devnet');
  $('clMain').classList.toggle('on', S.cluster === 'mainnet'); $('clMain').setAttribute('aria-pressed', S.cluster === 'mainnet');
  $('hubNote').textContent = S.cluster === 'mainnet'
    ? 'Mainnet: sola lettura. Una firma viene chiesta solo se premi tu un\'azione che sposta fondi o chiude conti, con una conferma esplicita. Mai in automatico.'
    : 'Devnet: rete di prova, nessun fondo reale. Per firmare imposta Phantom su Solana Devnet (Impostazioni → Developer settings → Testnet Mode).';
  $('hubNote').className = 'zl-note u-m0' + (S.cluster === 'mainnet' ? ' mainnet' : '');
}
function paintWallet() { const a = wallet.address; $('hubConnect').textContent = a ? short(a) : 'Collega Phantom'; }
function setCluster(c) { S.cluster = c; store('zl_cluster', c); paintCluster(); emit('cluster', c); }
$('clDev').addEventListener('click', () => setCluster('devnet'));
$('clMain').addEventListener('click', () => setCluster('mainnet'));
$('hubConnect').addEventListener('click', async () => {
  try { if (wallet.address) { try { prov().disconnect(); } catch (e) { } paintWallet(); emit('wallet', null); } else { await wallet.connect(); paintWallet(); } }
  catch (e) { $('hubNote').textContent = 'Collegamento annullato o non disponibile: ' + (e && e.message ? e.message : e); }
});
S.on.wallet.push(() => { paintWallet(); if (S.mode === 'devnet') { L.X.creator = wallet.address || ''; L.render(); } });
paintCluster(); paintWallet();

/* ---------- modalità Demo / Devnet nella scheda Crea ---------- */
let devLoaded = false;
async function setMode(m) {
  S.mode = m;
  $('modeDemo').classList.toggle('on', m === 'demo'); $('modeDemo').setAttribute('aria-pressed', m === 'demo');
  $('modeDev').classList.toggle('on', m === 'devnet'); $('modeDev').setAttribute('aria-pressed', m === 'devnet');
  $('advMount').hidden = $('devMount').hidden = m !== 'devnet';
  $('bandMode').textContent = m === 'devnet' ? 'DEVNET' : 'DEMO';
  $('modeNote').textContent = m === 'devnet'
    ? 'Devnet: transazioni vere sulla rete di prova di Solana, firmate dal tuo wallet. Nessun fondo reale, nessuna transazione su mainnet.'
    : 'Demo: simulazione nel browser, nessuna rete e nessuna firma.';
  Object.keys(L.X).forEach((k) => delete L.X[k]);
  if (m === 'devnet') {
    await loadManifest();
    Object.assign(L.X, { mode: 'devnet', creator: wallet.address || '', partyPool: CFG.partyPool, service: CFG.service }, S.adv.spec || {});
    if (!devLoaded) {
      devLoaded = true;
      for (const p of REG.manifest.plugins.filter((q) => q.slot === 'crea')) {
        const host = $(p.mount); if (!host || !enabled(p)) continue;
        try { await mountPlugin(p, host); } catch (e) { host.textContent = 'Modulo non caricato: ' + e.message; console.error(e); }
      }
    }
  }
  L.render(); emit('mode', m);
}
$('modeDemo').addEventListener('click', () => setMode('demo'));
$('modeDev').addEventListener('click', () => setMode('devnet'));

/* attiva l'Hub quando si apre la scheda */
document.querySelector('.zl-tab[data-p="hub"]').addEventListener('click', initHub);
if ((location.hash || '') === '#hub') initHub();
window.addEventListener('hashchange', () => { if (location.hash === '#hub') initHub(); });
if (location.hash === '#devnet') setMode('devnet');
window.ZL = { state: S, rpc, wallet, setMode, setCluster, CFG };
