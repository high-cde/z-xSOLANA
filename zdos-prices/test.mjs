import { createCore } from './lib/core.mjs';
const calls = { q: 0, l: 0 };
const provider = { name: 'v1', base: 'x', async getQuotedAssets() { calls.l++; return new Set(['AAA']); }, async getQuote(c, a) { calls.q++; return a === 'AAA' ? { priceUsd: 1.05, time: new Date().toISOString(), symbol: 'A' } : null; } };
const dex = async (m) => ({ priceUsd: 1.00, symbol: 'A' });
const core = createCore({ provider, dex, fxFn: async () => ({ usdEur: 0.9, date: 'd', fonte: 'f' }) });
let r = await core.price('AAA'); console.log(r.divergenzaPct, r.divergenza);
r = await core.price('BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'); console.log(r.fonti.dia.stato, calls);
r = await core.price('AAA'); console.log(calls);
