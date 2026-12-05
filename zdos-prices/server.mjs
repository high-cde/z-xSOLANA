// zdos-prices · prezzi DIA + DexScreener in sola lettura, con cache. 127.0.0.1 dietro nginx. © 2026 ZDOS1.3
import http from 'node:http';
import { createCore, isMint } from './lib/core.mjs';

const PORT = Number(process.env.PORT || 8935);
const PROVIDERS = new Set(['v1', 'lumina']);
const pname = PROVIDERS.has(process.env.DIA_PROVIDER) ? process.env.DIA_PROVIDER : 'v1';
const mod = await import('./lib/providers/dia-' + pname + '.mjs');
const provider = mod.create({ baseUrl: process.env.DIA_BASE_URL, apiKey: process.env.DIA_API_KEY });
const core = createCore({
  provider,
  ttlMs: Math.max(30, Number(process.env.CACHE_SEC || 90)) * 1000,
  thresholdPct: Number(process.env.DIVERGENCE_PCT || 3),
});

const DOC = {
  ok: true, servizio: 'ZDOS1.3 · prezzi (sola lettura)',
  endpoint: {
    'GET /api/prices/<mint>': 'prezzo USD da DIA e DexScreener per un mint Solana, con orari, fonti e divergenza',
    'GET /api/prices/eur': 'SOL e USDC in euro (prezzo DIA × cambio BCE), solo indicativo',
    'GET /api/prices/health': 'stato del servizio',
  },
  note: ['Cache lato server ~90 s: non servono chiamate più frequenti.', 'Valore mancante = null / stato "nd". Nessun dato inventato.', 'Non è consulenza finanziaria.'],
};

function send(res, code, obj, cc) {
  const b = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': cc || 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(b);
}
http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET') return send(res, 405, { ok: false, errore: 'solo GET' });
    const u = new URL(req.url, 'http://x');
    const p = u.pathname.replace(/^\/api\/prices/, '').replace(/^\/+|\/+$/g, '');
    if (p === '') return send(res, 200, DOC, 'public, max-age=300');
    if (p === 'health') return send(res, 200, core.health());
    if (p === 'eur') return send(res, 200, await core.eur(), 'public, max-age=30');
    if (isMint(p)) return send(res, 200, await core.price(p), 'public, max-age=30');
    return send(res, 400, { ok: false, errore: 'mint non valido (base58, 32-44 caratteri)' });
  } catch (e) {
    console.error('err', e && e.message);
    send(res, 500, { ok: false, errore: 'errore interno' });
  }
}).listen(PORT, '127.0.0.1', () => console.log('zdos-prices su 127.0.0.1:' + PORT + ' provider=' + pname));
