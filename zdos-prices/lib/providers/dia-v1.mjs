// Provider DIA "v1" (REST ospitato, api.diadata.org/v1). DEPRECATO: chiude il 20/12/2026 (migrazione a Lumina).
// Interfaccia comune dei provider:  getQuotedAssets(chain) -> Set<string> | null ; getQuote(chain, address) -> {priceUsd,time,symbol,name} | null
// Per passare a un altro endpoint compatibile basta cambiare DIA_BASE_URL (e DIA_API_KEY se richiesta) in /etc/zdos-prices/env.
export const NAME = 'v1';
export function create({ baseUrl, apiKey, fetchImpl = fetch, timeoutMs = 8000 }) {
  const base = String(baseUrl || 'https://api.diadata.org/v1').replace(/\/+$/, '');
  const headers = { accept: 'application/json', 'user-agent': 'ZDOS-prices/1.0 (+https://x-zdos.it/api/prices/)' };
  if (apiKey) headers.authorization = 'Bearer ' + apiKey;
  async function get(path) {
    const r = await fetchImpl(base + path, { headers, signal: AbortSignal.timeout(timeoutMs) });
    if (r.status === 404) return { notFound: true };
    if (!r.ok) { const e = new Error('DIA HTTP ' + r.status); e.status = r.status; throw e; }
    return { json: await r.json() };
  }
  return {
    name: NAME, base,
    async getQuotedAssets(chain) {
      const r = await get('/quotedAssets?blockchain=' + encodeURIComponent(chain));
      if (r.notFound || !Array.isArray(r.json)) return null;
      return new Set(r.json.map((x) => x && x.Asset && x.Asset.Address).filter(Boolean));
    },
    async getQuote(chain, address) {
      const r = await get('/assetQuotation/' + encodeURIComponent(chain) + '/' + encodeURIComponent(address));
      if (r.notFound) return null;
      const j = r.json || {};
      if (typeof j.Price !== 'number' || !(j.Price > 0)) return null;
      return { priceUsd: j.Price, time: j.Time || null, symbol: j.Symbol || null, name: j.Name || null };
    },
  };
}
