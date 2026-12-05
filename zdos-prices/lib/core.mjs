// Logica prezzi: DIA (adapter) + DexScreener, cache lato server, divergenza informativa. Sola lettura.
import { ALIASES, SOL_MINT, USDC_MINT } from './aliases.mjs';
import { dexPrice } from './dexscreener.mjs';
import { usdEur } from './fx.mjs';

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const isMint = (s) => B58.test(String(s || ''));

export function createCore({ provider, ttlMs = 90_000, nfTtlMs = 600_000, listTtlMs = 6 * 3600_000, fxTtlMs = 6 * 3600_000, thresholdPct = 3, staleMin = 30, deprecation = '2026-12-20', now = () => Date.now(), dex = dexPrice, fxFn = usdEur }) {
  const cache = new Map(); const inflight = new Map();
  const state = { diaOk: null, diaLastOk: null, diaLastError: null, dexLastOk: null, dexLastError: null };
  async function memo(key, ttl, fn, staleOk = true) {
    const hit = cache.get(key);
    if (hit && now() < hit.exp) return hit.v;
    if (inflight.has(key)) return inflight.get(key);
    const p = (async () => {
      try { const v = await fn(); cache.set(key, { v, exp: now() + (v && v.__ttl ? v.__ttl : ttl), at: now() }); if (cache.size > 3000) cache.delete(cache.keys().next().value); return v; }
      catch (e) { if (staleOk && hit) return hit.v; throw e; }
      finally { inflight.delete(key); }
    })();
    inflight.set(key, p); return p;
  }
  async function quotedSolana() {
    try { return await memo('list:Solana', listTtlMs, async () => ({ set: await provider.getQuotedAssets('Solana') })); }
    catch { return { set: null }; }
  }
  async function diaFor(mint) {
    const al = ALIASES[mint];
    const target = al ? { blockchain: al.blockchain, address: al.address } : { blockchain: 'Solana', address: mint };
    if (!al) {
      const l = await quotedSolana();
      if (l.set && !l.set.has(mint)) return { stato: 'nd', note: 'DIA non quota questo mint' };
    }
    try {
      const q = await memo('dia:' + target.blockchain + ':' + target.address, ttlMs, async () => { const r = await provider.getQuote(target.blockchain, target.address); return r || { __none: true, __ttl: nfTtlMs }; });
      state.diaOk = true; state.diaLastOk = new Date(now()).toISOString();
      if (q.__none) return { stato: 'nd', note: 'DIA non ha un prezzo per questo mint' };
      const ageMin = q.time ? Math.max(0, Math.round((now() - Date.parse(q.time)) / 60000)) : null;
      return { stato: 'ok', priceUsd: q.priceUsd, time: q.time, etaMin: ageMin, obsoleto: ageMin != null && ageMin > staleMin, simbolo: q.symbol, via: al ? al.via : null };
    } catch (e) {
      state.diaOk = false; state.diaLastError = String(e.message || e).slice(0, 120);
      return { stato: 'errore', note: e.message === 'lumina_non_configurato' ? 'provider Lumina non configurato' : 'DIA non raggiungibile' };
    }
  }
  async function dexFor(mint) {
    try {
      const d = await memo('dex:' + mint, ttlMs, async () => (await dex(mint)) || { __none: true, __ttl: ttlMs });
      state.dexLastOk = new Date(now()).toISOString();
      if (d.__none) return { stato: 'nd', note: 'nessuna coppia DexScreener' };
      return { stato: 'ok', ...d, time: new Date(cache.get('dex:' + mint)?.at || now()).toISOString() };
    } catch (e) { state.dexLastError = String(e.message || e).slice(0, 120); return { stato: 'errore', note: 'DexScreener non raggiungibile' }; }
  }
  async function price(mint) {
    const [dia, dx] = await Promise.all([diaFor(mint), dexFor(mint)]);
    let divergenzaPct = null, divergenza = null;
    if (dia.stato === 'ok' && dx.stato === 'ok' && dx.priceUsd > 0 && !dia.obsoleto) {
      divergenzaPct = Math.round(((dia.priceUsd - dx.priceUsd) / dx.priceUsd) * 10000) / 100;
      divergenza = Math.abs(divergenzaPct) > thresholdPct;
    }
    return {
      ok: true, mint, simbolo: dx.simbolo || dia.simbolo || null, indicativo: true,
      fonti: {
        dia: { nome: 'DIA', ...dia, api: provider.name + (provider.base ? ' (' + provider.base + ')' : '') },
        dexscreener: { nome: 'DexScreener', ...dx },
      },
      divergenzaPct, sogliaPct: thresholdPct, divergenza,
      nota: 'Prezzi in USD, solo informativi: non sono consulenza finanziaria né un prezzo di esecuzione. Sola lettura.',
      aggiornato: new Date(now()).toISOString(),
    };
  }
  async function fx() { return memo('fx', fxTtlMs, async () => ({ ...(await fxFn()), at: new Date(now()).toISOString() })); }
  async function eur() {
    let f = null; try { f = await fx(); } catch { f = null; }
    const [sol, usdc] = await Promise.all([diaFor(SOL_MINT), diaFor(USDC_MINT)]);
    const conv = (d) => (d.stato === 'ok' && f ? { usd: d.priceUsd, eur: d.priceUsd * f.usdEur, time: d.time, via: d.via } : { usd: d.priceUsd ?? null, eur: null, time: d.time || null, stato: d.stato });
    return {
      ok: true, indicativo: true,
      cambio: f ? { usdEur: f.usdEur, data: f.date, fonte: f.fonte } : null,
      SOL: conv(sol), USDC: conv(usdc),
      fonte: 'DIA (prezzo USD) × cambio ' + (f ? f.fonte : 'n/d'),
      nota: 'Solo visualizzazione indicativa: l\'importo da pagare è quello fissato dal creator.',
      aggiornato: new Date(now()).toISOString(),
    };
  }
  function health() {
    const days = Math.ceil((Date.parse(deprecation + 'T00:00:00Z') - now()) / 86400000);
    return { ok: true, provider: provider.name, diaApi: provider.base, v1Dismissione: deprecation, giorniAllaDismissione: days,
      avviso: provider.name === 'v1' ? 'DIA v1 sarà dismessa il ' + deprecation + ': migrare a Lumina (vedi README)' : null, ...state, cacheSec: Math.round(ttlMs / 1000) };
  }
  return { price, eur, health, _cache: cache };
}
