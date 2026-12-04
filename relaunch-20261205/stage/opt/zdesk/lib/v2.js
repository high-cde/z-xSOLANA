'use strict';

/**
 * ZDESK v2 · overlay pubblico (sola lettura). (c) 2026 ZDOS1.3 · P.IVA 11040550961
 * - Non modifica sources.js, wallet.js, copytrader.js, ninja.js: li usa e basta.
 * - Chiude le API del desk privato (file desk, Ninja, bozze X, connessioni, wallet agente, sniffer).
 * - K.I.R.A. su un mint qualsiasi con le soglie ORIGINALI di radar.kiraChecks (nessuna soglia cambiata).
 * - Copy trader: solo simulazione/lettura, mai esecuzione, nessuna chiave.
 * Dati mancanti = null ("n/d" in UI). Niente valori inventati.
 */
const radar = require('./radar');
const { getCopyTrader } = require('./copytrader');
const { cache } = require('./cache');

const FIRMA = process.env.FIRMA_URL || 'http://127.0.0.1:8905';
const PAY = process.env.PAY_URL || 'http://127.0.0.1:8921';

// Pro: sessione wallet validata da zdos-firma, stato Pro letto da zdos-pay (solo localhost).
async function isPro(req) {
  try {
    const s = await (await fetch(FIRMA + '/api/firma/session', { headers: { cookie: req.get('cookie') || '', host: req.get('X-Forwarded-Host') || req.get('host') || '' }, signal: AbortSignal.timeout(3000) })).json();
    if (!s || !s.autenticato) return false;
    const p = await (await fetch(PAY + '/api/pay/internal/pro?wallet=' + encodeURIComponent(s.address), { signal: AbortSignal.timeout(3000) })).json();
    return Boolean(p && p.pro);
  } catch { return false; }
}

const PRIVATE = [/^\/api\/desk\b/, /^\/api\/ninja\b/, /^\/api\/xdrafts\b/, /^\/api\/connect\b/, /^\/api\/wallet\/?$/, /^\/api\/wallet\/desk\b/, /^\/api\/antifake\b/];

const PRO_FEATURES = [
  { id: 'aibrief-ondemand', label: 'Brief IA su richiesta', free: 'brief del giorno (cache 10 min)' },
  { id: 'kira-unlimited', label: 'K.I.R.A. su qualsiasi mint senza limite orario', free: '10 controlli/ora' },
  { id: 'radar-full', label: 'Radar completo (news, X Trust, staking)', free: 'radar K.I.R.A. dei token seguiti' },
  { id: 'export', label: 'Export CSV di watchlist e K.I.R.A.', free: null },
];

function install(app, { sources, wrap }) {
  app.use((req, res, next) => {
    if (PRIVATE.some((re) => re.test(req.path))) return res.status(404).json({ error: 'non disponibile in ZDESK pubblico (sezione del desk privato)' });
    next();
  });

  app.get('/api/v2', (_req, res) => {
    res.json({
      ok: true, versione: 'zdesk v2', readOnly: true, trading: false,
      copytrader: 'solo simulazione, nessuna esecuzione, nessuna chiave',
      pro: { features: PRO_FEATURES, checkout: 'https://zdesk.x-zdos.it/api/pay/pro/checkout?piano=zdesk_mensile', stato: '/api/pay/pro/status' },
      fonti: ['DexScreener', 'GeckoTerminal', 'RPC Solana pubblico', 'RugCheck', 'Meteora'],
    });
  });

  // K.I.R.A. su richiesta: stesso controllo del radar (soglie invariate).
  const hits = new Map();
  app.get('/api/kira/:mint', wrap(async (req, res) => {
    const mint = String(req.params.mint || '');
    if (!sources.isValidPubkey(mint)) return res.status(400).json({ error: 'mint non valido' });
    const ip = String(req.get('X-Real-IP') || req.ip || '?');
    const t = Date.now(); const h = (hits.get(ip) || []).filter((x) => t - x < 3600_000);
    const hit = cache.fresh('kira1:' + mint);
    if (hit) return res.json({ ...hit, cached: true });
    if (h.length >= 10 && !(await isPro(req))) return res.status(429).json({ error: 'limite piano gratuito: 10 controlli K.I.R.A. all\'ora. Con il Pro il limite sale.', pro: true });
    h.push(t); hits.set(ip, h);
    const d = await sources.getTokenDetail(mint);
    const tk = (d && d.token) || {};
    const out = {
      ok: true, mint, checkedAt: new Date().toISOString(),
      token: { symbol: tk.symbol || null, name: tk.name || null, dexId: tk.dexId || null, priceUsd: tk.priceUsd ?? null, liqUsd: tk.liqUsd ?? null, pairAddress: tk.pairAddress || null },
      kira: radar.kiraChecks(tk, new Map()),
      links: { solscan: 'https://solscan.io/token/' + mint, rugcheck: 'https://rugcheck.xyz/tokens/' + mint, dexscreener: 'https://dexscreener.com/solana/' + mint },
      nota: 'Controllo automatico informativo. Non è consulenza finanziaria.',
    };
    cache.set('kira1:' + mint, out, 120_000);
    res.json(out);
  }));

  // Copy trader: stesse informazioni, etichettate come simulazione.
  app.get('/api/copytrader', wrap(async (_req, res) => {
    const d = getCopyTrader();
    res.json({ ...d, trading: false, modalita: 'simulazione (paper): nessuna esecuzione, nessuna chiave sul server' });
  }));
}

module.exports = { install, PRO_FEATURES };
