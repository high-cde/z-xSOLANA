// DexScreener: prezzo USD della coppia Solana più liquida in cui il mint è il token base.
export async function dexPrice(mint, fetchImpl = fetch) {
  const r = await fetchImpl('https://api.dexscreener.com/tokens/v1/solana/' + encodeURIComponent(mint), {
    headers: { accept: 'application/json', 'user-agent': 'ZDOS-prices/1.0 (+https://x-zdos.it/api/prices/)' },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) { const e = new Error('DexScreener HTTP ' + r.status); e.status = r.status; throw e; }
  const arr = await r.json();
  const pairs = (Array.isArray(arr) ? arr : []).filter((p) => p && p.chainId === 'solana' && p.baseToken && p.baseToken.address === mint && Number(p.priceUsd) > 0);
  if (!pairs.length) return null;
  pairs.sort((a, b) => ((b.liquidity && b.liquidity.usd) || 0) - ((a.liquidity && a.liquidity.usd) || 0));
  const p = pairs[0];
  return { priceUsd: Number(p.priceUsd), symbol: (p.baseToken && p.baseToken.symbol) || null, name: (p.baseToken && p.baseToken.name) || null,
    dexId: p.dexId || null, pairAddress: p.pairAddress || null, liqUsd: (p.liquidity && p.liquidity.usd) ?? null, url: p.url || null };
}
