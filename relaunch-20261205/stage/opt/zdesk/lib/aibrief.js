'use strict';

/**
 * ZDESK · overlay Brief IA (sola lettura).
 * Si aggancia con require('./lib/aibrief').install(app, { wrap }) in server.js.
 * Non tocca sources.js, wallet.js, copytrader.js, ninja.js.
 * Senza chiave provider (o se il gateway non risponde) restituisce un testo a template, etichettato "template".
 * Nessun consiglio d'investimento, nessuna promessa di rendimento.
 * (c) 2026 ZDOS1.3 · P.IVA 11040550961
 */

const fs = require('fs');
const { getCopyBoard } = require('./copyboard');
const { getDerivati } = require('./derivati');

const SELF = process.env.ZDESK_SELF || 'http://127.0.0.1:8787';
const GW = process.env.ZDOS_AI_GW || 'http://127.0.0.1:8091';
const SECRET_PATH = process.env.ZDESK_AI_SECRET || '/etc/zdesk/ai-gw.internal';
const DISCLAIMER = 'Solo informativo. Non è consulenza finanziaria e non è una promessa di rendimento. I dati arrivano da API interne già pubbliche in questo pannello.';

let secretCache = { mtime: 0, value: '' };
const BRIEF_CACHE_MS = 10 * 60 * 1000;
let briefMemo = { at: 0, data: null };

function readSecret() {
  try {
    const st = fs.statSync(SECRET_PATH);
    if (secretCache.value && st.mtimeMs === secretCache.mtime) return secretCache.value;
    const v = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    secretCache = { mtime: st.mtimeMs, value: v };
    return v;
  } catch {
    secretCache = { mtime: 0, value: '' };
    return '';
  }
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function slimDomcoin(d) {
  if (!d || typeof d !== 'object') return { ok: false };
  const c = d.onchain || {};
  const m = d.meteora || {};
  const x = d.dexscreener || {};
  const f = d.defiPanel || {};
  const conc = c.concentration || {};
  return {
    ok: Boolean(d.ok),
    symbol: (d.token && d.token.symbol) || 'L$D',
    name: (d.token && d.token.name) || 'Dom-Coin',
    supply: num(c.supply),
    mintAuthority: c.mintAuthority && c.mintAuthority.status ? c.mintAuthority.status : null,
    freezeAuthority: c.freezeAuthority && c.freezeAuthority.status ? c.freezeAuthority.status : null,
    holders: num(m.holders) != null ? num(m.holders) : (f.holders != null ? num(f.holders) : null),
    top1Pct: num(conc.top1Pct),
    top5Pct: num(conc.top5Pct),
    concentrationNote: conc.error ? String(conc.error).slice(0, 180) : null,
    liquidityUsd: num(x.liquidityUsd) != null ? num(x.liquidityUsd) : num(m.tvlUsd),
    reserveLsd: num(m['reserveL$D']),
    reserveSol: num(m.reserveSOL),
    volume24hUsd: num(x.volume24hUsd) != null ? num(x.volume24hUsd) : num(m.volume24hUsd),
    change24hPct: num(x.change24hPct),
    priceUsd: num(x.priceUsd),
    kiraLevel: f.kira && f.kira.level ? String(f.kira.level) : null,
    kiraFlags: f.kira && Array.isArray(f.kira.flags) ? f.kira.flags.slice(0, 6).map((s) => String(s).slice(0, 180)) : [],
    warnings: Array.isArray(d.warnings) ? d.warnings.slice(0, 4).map((s) => String(s).slice(0, 240)) : [],
    checkedAt: d.checkedAt || null,
  };
}

function slimCopy(d) {
  if (!d || typeof d !== 'object') return { ok: false };
  const lb = d.leaderboard || {};
  const counts = lb.counts || {};
  const sig = d.signals || {};
  return {
    ok: true,
    paperOnly: d.paperOnly !== false,
    trading: Boolean(d.trading),
    replication: Boolean(d.replication),
    approved: num(counts.APPROVED) ?? 0,
    watch: num(counts.WATCH) ?? 0,
    excluded: num(counts.EXCLUDED) ?? 0,
    total: num(counts.total) ?? 0,
    signalCount: num(sig.count) ?? 0,
    lastWhen: sig.lastWhen || null,
    updatedAt: lb.updatedAt || null,
  };
}

function slimDerivati(d) {
  if (!d || typeof d !== 'object') return { ok: false };
  const markets = (d.markets || []).slice(0, 4).map((m) => ({
    symbol: m.symbol || null,
    price: num(m.price),
    priceChange24H: num(m.priceChange24H),
    volume24hUsd: num(m.volume24hUsd),
    longOiUsd: num(m.long && m.long.openInterestUsd),
    shortOiUsd: num(m.short && m.short.openInterestUsd),
    longUtil: num(m.long && m.long.utilizationPercent),
    shortUtil: num(m.short && m.short.utilizationPercent),
    longBorrowDaily: num(m.long && m.long.borrowRateDailyPercent),
    shortBorrowDaily: num(m.short && m.short.borrowRateDailyPercent),
  }));
  const j = d.jlp || {};
  return {
    ok: true,
    paperOnly: d.paperOnly !== false,
    trading: Boolean(d.trading),
    markets,
    jlpAumUsd: num(j.aumUsd),
    // APR/APY non vengono inoltrati al modello: non sono un rendimento promesso.
    yieldDisclaimer: j.yieldDisclaimer || 'APR/APY segnalati dall\'API, non garantiti.',
  };
}

function slimEco(d) {
  if (!d || typeof d !== 'object') return { ok: false };
  const services = Array.isArray(d.services) ? d.services : [];
  const down = services.filter((s) => s && s.status && s.status !== 'ok');
  const fondo = d.fondoMerito || {};
  return {
    ok: Boolean(d.ok),
    total: services.length,
    okCount: services.filter((s) => s && s.status === 'ok').length,
    downCount: down.length,
    downNames: down.map((s) => s.name || s.id).slice(0, 8),
    payouts: fondo.ok ? (fondo.payoutsOff ? 'SPENTI' : 'ATTIVI') : null,
    emissionsLive: fondo.ok ? Boolean(fondo.emissionsLive) : null,
    fondoStatus: fondo.status || null,
    checkedAt: d.checkedAt || null,
  };
}

async function fetchJson(url, ms) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms || 8000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function gatherFacts() {
  const errors = [];
  let domcoin = null, eco = null, copy = null, derivati = null;

  try { copy = getCopyBoard(); } catch (e) { errors.push('copy-board: ' + (e.message || e)); }
  try { derivati = await getDerivati(); } catch (e) { errors.push('derivati: ' + (e.message || e)); }

  try { domcoin = await fetchJson(SELF + '/api/domcoin', 10000); }
  catch (e) { errors.push('domcoin: ' + (e.message || e)); }
  try { eco = await fetchJson(SELF + '/api/ecosystem-health', 8000); }
  catch (e) { errors.push('ecosystem-health: ' + (e.message || e)); }

  return {
    facts: {
      asOf: new Date().toISOString(),
      tz: 'Europe/Rome',
      domcoin: slimDomcoin(domcoin),
      copy: slimCopy(copy),
      derivati: slimDerivati(derivati),
      ecosystem: slimEco(eco),
    },
    errors,
  };
}

function localTemplate(facts) {
  const dc = facts.domcoin || {};
  const cb = facts.copy || {};
  const dv = facts.derivati || {};
  const eco = facts.ecosystem || {};
  const nd = (v) => (v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v)) ? 'n/d' : String(v));
  const pct = (v) => (v == null || !Number.isFinite(Number(v)) ? 'n/d' : Number(v).toLocaleString('it-IT', { maximumFractionDigits: 2 }) + '%');
  const usd = (v) => (v == null || !Number.isFinite(Number(v)) ? 'n/d' : Number(v).toLocaleString('it-IT', { style: 'currency', currency: 'USD', maximumFractionDigits: Number(v) < 1 ? 4 : 2 }));
  const n = (v, d = 0) => (v == null || !Number.isFinite(Number(v)) ? 'n/d' : Number(v).toLocaleString('it-IT', { maximumFractionDigits: d }));

  const parts = [];
  parts.push('Dom-Coin (L$D): supply ' + n(dc.supply, 0) + ', mint authority ' + nd(dc.mintAuthority) + ', freeze ' + nd(dc.freezeAuthority) + ', holder ' + nd(dc.holders) + '. ' + ((dc.top1Pct != null || dc.top5Pct != null) ? ('Concentrazione: top 1 ' + pct(dc.top1Pct) + ', top 5 ' + pct(dc.top5Pct) + '. ') : (dc.concentrationNote ? ('Concentrazione holder: ' + dc.concentrationNote + '. ') : 'Concentrazione holder: n/d. ')) + 'Liquidità del pool ' + usd(dc.liquidityUsd) + ', riserve ' + n(dc.reserveLsd, 2) + ' L$D e ' + n(dc.reserveSol, 5) + ' SOL, volume 24h ' + usd(dc.volume24hUsd) + ', variazione 24h ' + pct(dc.change24hPct) + '. K.I.R.A.: ' + nd(dc.kiraLevel) + (dc.kiraFlags && dc.kiraFlags.length ? ' (' + dc.kiraFlags.slice(0, 4).join('; ') + ')' : '') + '.');
  if (dc.warnings && dc.warnings.length) parts.push('Avvertenze sui dati: ' + dc.warnings.slice(0, 3).join(' '));
  parts.push('Copy (sola lettura, nessuna replica automatica): ' + n(cb.approved, 0) + ' approvati, ' + n(cb.watch, 0) + ' in osservazione, ' + n(cb.excluded, 0) + ' esclusi su ' + n(cb.total, 0) + ' wallet. Segnali nel file: ' + n(cb.signalCount, 0) + (cb.lastWhen ? ', ultimo ' + cb.lastWhen : '') + '.');
  const mk = (dv.markets || []).slice(0, 3).map((m) => (m.symbol || 'n/d') + ' prezzo ' + usd(m.price) + ' (24h ' + pct(m.priceChange24H) + '), OI long ' + usd(m.longOiUsd) + ' / short ' + usd(m.shortOiUsd) + ', utilizzo long ' + pct(m.longUtil) + ' / short ' + pct(m.shortUtil));
  parts.push(mk.length
    ? ('Jupiter Perps (dati di mercato, non segnali operativi): ' + mk.join('. ') + '. JLP: AUM ' + usd(dv.jlpAumUsd) + '. Le figure di APR/APY dell’API non sono un rendimento promesso e qui non vengono usate come previsione.')
    : ('Jupiter Perps: n/d. JLP: AUM ' + usd(dv.jlpAumUsd) + '.'));
  parts.push('Ecosistema servizi: ' + n(eco.okCount, 0) + ' ok, ' + n(eco.downCount, 0) + ' non ok, su ' + n(eco.total, 0) + ' controllati' + (eco.downNames && eco.downNames.length ? ' (non ok: ' + eco.downNames.join(', ') + ')' : '') + '. Fondo merito: pagamenti ' + nd(eco.payouts) + ', emissionsLive=' + nd(eco.emissionsLive) + '.');
  parts.push('Questi sono solo fatti già misurati, in sola lettura. Non costituiscono consulenza né un invito a operare.');
  return parts.join('\n\n');
}

function packLocal(facts, extra) {
  return {
    ok: true,
    readOnly: true,
    text: localTemplate(facts),
    model: 'template',
    backend: 'template',
    degraded: Boolean(extra && extra.degraded),
    cached: false,
    reason: (extra && extra.reason) || null,
    disclaimer: DISCLAIMER + ' Testo a template, senza modello linguistico.',
    generatedAt: new Date().toISOString(),
    tz: 'Europe/Rome',
    hasProviderKey: false,
    facts,
    sourceApis: ['/api/domcoin', '/api/copy-board', '/api/derivati', '/api/ecosystem-health'],
  };
}

async function gwHealth() {
  try {
    const r = await fetch(GW + '/health', { signal: AbortSignal.timeout(2500) });
    if (!r.ok) return { ok: false };
    return await r.json();
  } catch {
    return { ok: false };
  }
}

async function callGateway(facts) {
  const secret = readSecret();
  if (!secret) return { skipped: 'no_secret' };
  const r = await fetch(GW + '/v1/explain', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-ZDOS-AI-Secret': secret,
      'X-ZDOS-Caller': 'zdesk',
    },
    body: JSON.stringify({ purpose: 'zdesk-brief', facts }),
    signal: AbortSignal.timeout(14000),
  });
  let j = null;
  try { j = await r.json(); } catch { j = null; }
  if (!j || !j.text) {
    return { skipped: 'gw_http_' + r.status };
  }
  return { body: j, status: r.status };
}

function rememberBrief(data) {
  briefMemo = { at: Date.now(), data };
  return data;
}

async function buildBrief() {
  if (briefMemo.data && (Date.now() - briefMemo.at) < BRIEF_CACHE_MS) {
    return { ...briefMemo.data, cached: true };
  }
  const { facts, errors } = await gatherFacts();
  const fallback = packLocal(facts, errors.length ? { degraded: true, reason: 'partial_facts' } : {});
  if (errors.length) fallback.factErrors = errors;

  let health = { ok: false };
  try { health = await gwHealth(); } catch { health = { ok: false }; }
  fallback.hasProviderKey = Boolean(health && health.hasProviderKey);

  try {
    const gw = await callGateway(facts);
    if (gw && gw.body && gw.body.text) {
      const b = gw.body;
      return rememberBrief({
        ...fallback,
        text: String(b.text),
        model: b.model || 'template',
        backend: b.backend || 'template',
        degraded: Boolean(b.degraded),
        cached: Boolean(b.cached),
        reason: b.reason || null,
        disclaimer: b.disclaimer || (b.model === 'template'
          ? DISCLAIMER + ' Testo a template, senza modello linguistico.'
          : DISCLAIMER + ' Generato con IA.'),
        generatedAt: b.generatedAt || fallback.generatedAt,
        usage: b.usage || null,
        hasProviderKey: Boolean(health && health.hasProviderKey) || (b.backend && b.backend !== 'template'),
        gateway: { ok: true, cached: Boolean(b.cached) },
      });
    }
    fallback.degraded = true;
    fallback.reason = fallback.reason || (gw && gw.skipped) || 'gateway_unavailable';
    fallback.gateway = { ok: false, reason: fallback.reason };
    return rememberBrief(fallback);
  } catch (e) {
    fallback.degraded = true;
    fallback.reason = 'gateway_error';
    fallback.gateway = { ok: false, reason: e.message || 'gateway_error' };
    return rememberBrief(fallback);
  }
}

function install(app, { wrap }) {
  app.get('/api/ai-brief', wrap(async (_req, res) => {
    const data = await buildBrief();
    res.json(data);
  }));
}

module.exports = { install };
