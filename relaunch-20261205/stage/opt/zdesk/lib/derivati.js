'use strict';

/**
 * Read-only Jupiter Perps signals for ZDESK Phase 0.
 * Fetches public market / pool / JLP stats. No orders, no keys, no signing.
 */

const fs = require('fs');
const path = require('path');
const { cache } = require('./cache');

const PERPS_API = 'https://perps-api.jup.ag/v2';
const TTL_MS = 30_000;
const FETCH_MS = 12_000;
const DESK_DIR = process.env.DESK_DIR || '/workspace/highkali-desk';
const PAPER_STATE = path.join(DESK_DIR, 'paper-perps-state.json');

const DISCLAIMER =
  'Solo informativo, non consulenza. I dati arrivano dall\'API pubblica Jupiter Perps e possono essere incompleti o in ritardo. Nessun ordine e nessun trade da questa dashboard. Le figure di APR/APY del JLP non sono un rendimento promesso e possono scendere, anche in negativo.';

const MARKETS = [
  { symbol: 'SOL', mint: 'So11111111111111111111111111111111111111112' },
  { symbol: 'BTC', mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh' },
  { symbol: 'ETH', mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs' },
];

function num(v) {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

function usd6(v) {
  const n = num(v);
  if (n == null) return null;
  // Jupiter often returns USD with 6 decimals (micro-USD) when the value is a large integer.
  if (Number.isInteger(n) && Math.abs(n) >= 1e6) return n / 1e6;
  return n;
}

async function getJson(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), FETCH_MS);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      headers: { accept: 'application/json' },
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 300) }; }
    if (!res.ok) {
      const err = new Error('HTTP ' + res.status + ' ' + url);
      err.status = res.status;
      err.body = body;
      throw err;
    }
    return body;
  } finally {
    clearTimeout(t);
  }
}

function mapMarket(symbol, mint, stats, pool, custody, price) {
  const longUtil = num(pool && pool.longUtilizationPercent);
  const shortUtil = num(pool && pool.shortUtilizationPercent);
  const longBorrowHourly = num(pool && pool.longBorrowRatePercent);
  const shortBorrowHourly = num(pool && pool.shortBorrowRatePercent);
  const locked = num(custody && custody.locked);
  const tokenDecimals = symbol === 'SOL' ? 9 : symbol === 'BTC' ? 8 : 8;
  // ETH portal is often 8 decimals on Solana; owned amounts in jlp-info are raw.
  const lockedTokens = custody && locked != null
    ? locked / Math.pow(10, tokenDecimals)
    : null;
  const longOiUsd = lockedTokens != null && price != null ? lockedTokens * price : null;
  const shortOiUsd = custody ? usd6(custody.globalShortSizes) : null;

  return {
    symbol,
    mint,
    price,
    priceChange24H: num(stats && stats.priceChange24H),
    priceHigh24H: num(stats && stats.priceHigh24H),
    priceLow24H: num(stats && stats.priceLow24H),
    volume24hUsd: num(stats && stats.volume),
    openFeePercent: num(pool && pool.openFeePercent),
    long: {
      availableLiquidityUsd: num(pool && pool.longAvailableLiquidity),
      borrowRateHourlyPercent: longBorrowHourly,
      borrowRateDailyPercent: longBorrowHourly != null ? longBorrowHourly * 24 : null,
      utilizationPercent: longUtil,
      openInterestUsd: longOiUsd,
    },
    short: {
      availableLiquidityUsd: num(pool && pool.shortAvailableLiquidity),
      borrowRateHourlyPercent: shortBorrowHourly,
      borrowRateDailyPercent: shortBorrowHourly != null ? shortBorrowHourly * 24 : null,
      utilizationPercent: shortUtil,
      openInterestUsd: shortOiUsd,
    },
    // Jupiter has no public global liquidations feed (/trades requires a wallet).
    liquidationSignals: {
      source: 'derived',
      note: 'Jupiter Perps non pubblica un elenco globale di liquidazioni (GET /trades richiede un wallet). Qui usiamo utilizzo, open interest e la distanza di liquidazione di un hedge di riferimento (short SOL, 2x, $10).',
      longUtilHigh: longUtil != null && longUtil >= 70,
      shortUtilHigh: shortUtil != null && shortUtil >= 70,
      refHedge: symbol === 'SOL' ? referenceHedge(price, shortBorrowHourly) : null,
    },
  };
}

function referenceHedge(price, shortBorrowHourly) {
  if (price == null || price <= 0) return null;
  const collateralUsd = 10;
  const leverage = 2;
  const sizeUsd = collateralUsd * leverage;
  const openFeeUsd = sizeUsd * 0.0006;
  const liqPrice = price * (1 + collateralUsd / sizeUsd); // ~+50% for 2x short, isolated, no fees
  const stopPctOfCollateral = 4;
  const stopPrice = price * (1 + (stopPctOfCollateral / 100) / leverage);
  const liqDistance = liqPrice - price;
  const stopDistance = stopPrice - price;
  const dailyBorrowOnSize = shortBorrowHourly != null
    ? (shortBorrowHourly / 100) * 24 * sizeUsd
    : null;
  return {
    side: 'short',
    collateralUsd,
    leverage,
    sizeUsd,
    entryPrice: price,
    openFeeUsd,
    stopPctOfCollateral,
    stopPrice,
    liqPrice,
    stopToLiqMultiple: stopDistance > 0 ? liqDistance / stopDistance : null,
    dailyBorrowUsd: dailyBorrowOnSize,
    dailyBorrowVsCollateralPct: dailyBorrowOnSize != null
      ? (dailyBorrowOnSize / collateralUsd) * 100
      : null,
  };
}

function mapJlp(info) {
  if (!info) return null;
  const custodies = (info.custodies || []).map((c) => ({
    symbol: c.symbol,
    mint: c.mint,
    aumUsd: num(c.aumUsdFormatted) != null ? num(c.aumUsdFormatted) : usd6(c.aumUsd),
    weightPct: num(c.currentWeightagePct),
    targetWeightPct: num(c.targetWeightagePct),
    utilizationPct: num(c.utilizationPct),
  }));
  return {
    aumUsd: num(info.aumUsdFormatted) != null ? num(info.aumUsdFormatted) : usd6(info.aumUsd),
    aumLimitUsd: num(info.aumLimitUsdFormatted) != null ? num(info.aumLimitUsdFormatted) : usd6(info.aumLimitUsd),
    priceUsd: num(info.jlpPriceUsdFormatted),
    supply: num(info.jlpTotalSupplyFormatted),
    aprPct: num(info.jlpAprPct),
    apyPct: num(info.jlpApyPct),
    aprUpdated: info.jlpAprLastUpdatedTimestamp
      ? new Date(Number(info.jlpAprLastUpdatedTimestamp) * 1000).toISOString()
      : null,
    realizedFeeUsd: usd6(info.jlpRealizedFeeUsd),
    yieldDisclaimer: 'APR/APY segnalati dall\'API, non garantiti. Il JLP può avere drawdown se i trader guadagnano.',
    custodies,
  };
}

function readPaperState() {
  try {
    const raw = fs.readFileSync(PAPER_STATE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function fetchLive() {
  const errors = [];
  const custodyByMint = new Map();
  let jlp = null;
  try {
    const rawJlp = await getJson(PERPS_API + '/jlp-info');
    jlp = mapJlp(rawJlp);
    for (const c of (rawJlp && rawJlp.custodies) || []) {
      if (c && c.mint) custodyByMint.set(c.mint, c);
    }
  } catch (e) {
    errors.push({ source: 'jlp-info', error: e.message });
  }

  const markets = [];
  for (const m of MARKETS) {
    let stats = null;
    let pool = null;
    try {
      stats = await getJson(PERPS_API + '/market-stats?mint=' + encodeURIComponent(m.mint));
    } catch (e) {
      errors.push({ source: 'market-stats:' + m.symbol, error: e.message });
    }
    try {
      pool = await getJson(PERPS_API + '/pool-info?mint=' + encodeURIComponent(m.mint));
    } catch (e) {
      errors.push({ source: 'pool-info:' + m.symbol, error: e.message });
    }
    markets.push(mapMarket(
      m.symbol,
      m.mint,
      stats,
      pool,
      custodyByMint.get(m.mint) || null,
      num(stats && stats.price)
    ));
  }

  return {
    disclaimer: DISCLAIMER,
    paperOnly: true,
    trading: false,
    tz: 'Europe/Rome',
    now: new Date().toISOString(),
    source: PERPS_API,
    markets,
    jlp,
    paperHedge: readPaperState(),
    liquidationsNote: 'Nessun feed pubblico di liquidazioni globali: GET /v2/trades richiede walletAddress (verificato 28/11/2026). I segnali sotto sono derivati da utilizzo, open interest e borrow.',
    errors,
  };
}

async function getDerivati() {
  const fresh = cache.fresh('derivati');
  if (fresh) return { ...fresh, cached: true };
  try {
    const live = await fetchLive();
    cache.set('derivati', live, TTL_MS);
    return live;
  } catch (e) {
    const stale = cache.stale('derivati');
    if (stale) return { ...stale, stale: true, refreshError: e.message };
    throw e;
  }
}

module.exports = { getDerivati, DISCLAIMER, MARKETS, PERPS_API };
