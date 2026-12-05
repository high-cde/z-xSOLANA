// znote-ledger · PROTOTIPO TESTNET di ZNOTE (ZLang by ZDOS · ZDOS1.3)
// Il server NON mina e NON ha chiavi: assegna lavoro, verifica share (SHA-256 stile DUCO-S1),
// tiene saldi di prova in SQLite e prepara il payload (non firmato) dell'ancora Memo.
// Ascolta solo su 127.0.0.1. Le rotte /admin richiedono l'intestazione X-ZNOTE-Admin.
// Nessun conio, nessun token in vendita.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { setupUeq } from './ueq-module.mjs';
import { setupWallet } from './wallet-module.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const CFG = JSON.parse(fs.readFileSync(process.env.ZNOTE_CONFIG || path.join(here, 'config.json'), 'utf8'));
if (process.env.ZNOTE_DAILY_CAP) CFG.dailyCapPerWallet = Number(process.env.ZNOTE_DAILY_CAP);
const PORT = Number(process.env.ZNOTE_PORT || 4241);
const HOST = '127.0.0.1';
const DBP = process.env.ZNOTE_DB || path.join(here, 'ledger.db');
const ADMIN = process.env.ZNOTE_ADMIN_TOKEN || '';
const U = 10 ** CFG.decimals;
const MINABLE = Math.round(CFG.maxSupply * (100 - CFG.zdosReservePct) / 100 * U);
const R0 = Math.round(CFG.rewardPerShare * U);
const CAP = Math.round(CFG.dailyCapPerWallet * U);

const db = new DatabaseSync(DBP);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
CREATE TABLE IF NOT EXISTS balances(wallet TEXT PRIMARY KEY, micro INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS daily(wallet TEXT, day TEXT, micro INTEGER NOT NULL, shares INTEGER NOT NULL, PRIMARY KEY(wallet,day));
CREATE TABLE IF NOT EXISTS shares(id INTEGER PRIMARY KEY, ts INTEGER, wallet TEXT, device TEXT, class TEXT, diff INTEGER, elapsed_ms INTEGER, reward INTEGER);
CREATE TABLE IF NOT EXISTS diffs(wallet TEXT, device TEXT, diff INTEGER, PRIMARY KEY(wallet,device));
CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS snapshots(day TEXT PRIMARY KEY, root TEXT, leaves INTEGER, supply INTEGER, taken_ts INTEGER);
CREATE TABLE IF NOT EXISTS rejected(id INTEGER PRIMARY KEY, ts INTEGER, wallet TEXT, device TEXT, reason TEXT);
CREATE INDEX IF NOT EXISTS shares_ts ON shares(ts);
CREATE INDEX IF NOT EXISTS rejected_ts ON rejected(ts);`);
try { db.exec("ALTER TABLE shares ADD COLUMN node_id TEXT NOT NULL DEFAULT ''"); } catch { /* già presente */ }
const q = {
  bal: db.prepare('SELECT micro FROM balances WHERE wallet=?'),
  addBal: db.prepare('INSERT INTO balances(wallet,micro) VALUES(?,?) ON CONFLICT(wallet) DO UPDATE SET micro=micro+excluded.micro'),
  day: db.prepare('SELECT micro,shares FROM daily WHERE wallet=? AND day=?'),
  addDay: db.prepare('INSERT INTO daily(wallet,day,micro,shares) VALUES(?,?,?,1) ON CONFLICT(wallet,day) DO UPDATE SET micro=micro+excluded.micro, shares=shares+1'),
  insShare: db.prepare('INSERT INTO shares(ts,wallet,device,class,diff,elapsed_ms,reward,node_id) VALUES(?,?,?,?,?,?,?,?)'),
  getDiff: db.prepare('SELECT diff FROM diffs WHERE wallet=? AND device=?'),
  setDiff: db.prepare('INSERT INTO diffs(wallet,device,diff) VALUES(?,?,?) ON CONFLICT(wallet,device) DO UPDATE SET diff=excluded.diff'),
  getMeta: db.prepare('SELECT v FROM meta WHERE k=?'),
  setMeta: db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v'),
  all: db.prepare('SELECT wallet,micro FROM balances WHERE micro>0 ORDER BY wallet'),
  nShares: db.prepare('SELECT COUNT(*) c FROM shares'),
  snapSet: db.prepare('INSERT OR REPLACE INTO snapshots(day,root,leaves,supply,taken_ts) VALUES(?,?,?,?,?)'),
  snapLast: db.prepare('SELECT * FROM snapshots ORDER BY day DESC LIMIT 1'),
  reject: db.prepare('INSERT INTO rejected(ts,wallet,device,reason) VALUES(?,?,?,?)'),
  top: db.prepare('SELECT wallet,micro FROM balances WHERE micro>0 ORDER BY micro DESC LIMIT 20'),
  recent: db.prepare('SELECT ts,wallet,device,diff,elapsed_ms,reward FROM shares ORDER BY id DESC LIMIT 30'),
  sharesSince: db.prepare('SELECT COUNT(*) c, IFNULL(SUM(reward),0) reward, COUNT(DISTINCT wallet) wallets FROM shares WHERE ts>=?'),
  rejSince: db.prepare('SELECT reason, COUNT(*) c FROM rejected WHERE ts>=? GROUP BY reason ORDER BY c DESC'),
  rejRecent: db.prepare('SELECT ts,wallet,device,reason FROM rejected ORDER BY id DESC LIMIT 30'),
  diffs: db.prepare('SELECT device, COUNT(*) n, MIN(diff) minD, MAX(diff) maxD, CAST(AVG(diff) AS INTEGER) avgD FROM diffs GROUP BY device'),
};
const minted = () => Number(q.getMeta.get('minted')?.v || 0);
const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const dayStart = () => Date.parse(utcDay() + 'T00:00:00Z');
const paused = () => q.getMeta.get('paused')?.v === '1';

function currentReward(m) {
  let k = 0, end = MINABLE / 2;
  while (m >= end && k < 40) { k++; end += MINABLE / 2 ** (k + 1); }
  const r = Math.floor(R0 / 2 ** k);
  return { era: k, reward: m >= MINABLE ? 0 : r };
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function validWallet(s) {
  if (typeof s !== 'string' || s.length < 32 || s.length > 44) return false;
  let n = 0n;
  for (const ch of s) { const i = B58.indexOf(ch); if (i < 0) return false; n = n * 58n + BigInt(i); }
  let bytes = 0; while (n > 0n) { n >>= 8n; bytes++; }
  const lead = s.match(/^1*/)[0].length;
  return bytes + lead === 32;
}

const h = (s) => crypto.createHash('sha256').update(s).digest('hex');
const leaf = (w, m) => h(`L|${w}|${m}`);
function merkleLevels(rows) {
  if (!rows.length) return [[h('EMPTY')]];
  let lvl = rows.map((r) => leaf(r.wallet, r.micro)); const levels = [lvl];
  while (lvl.length > 1) {
    const nx = [];
    for (let i = 0; i < lvl.length; i += 2) nx.push(h(`N|${lvl[i]}|${lvl[i + 1] ?? lvl[i]}`));
    levels.push(nx); lvl = nx;
  }
  return levels;
}
function liveRoot() {
  const rows = q.all.all();
  const lv = merkleLevels(rows);
  return { root: lv[lv.length - 1][0], leaves: rows.length, rows, lv };
}
function takeSnapshot(day) {
  const r = liveRoot();
  q.snapSet.run(day, r.root, r.leaves, minted(), Date.now());
  return r;
}
function tickSnapshot() {
  const today = utcDay(), last = q.getMeta.get('lastSnapDay')?.v;
  if (last !== today) { if (last) takeSnapshot(last); q.setMeta.run('lastSnapDay', today); }
}
tickSnapshot(); setInterval(tickSnapshot, 60000).unref();

const jobs = new Map();
setInterval(() => { const n = Date.now(); for (const [k, j] of jobs) if (j.exp < n) jobs.delete(k); }, 15000).unref();

const buckets = new Map();
function allow(key, rate, burst) {
  const n = Date.now(); let b = buckets.get(key);
  if (!b) { b = { t: burst, ts: n }; buckets.set(key, b); }
  b.t = Math.min(burst, b.t + (n - b.ts) / 1000 * rate); b.ts = n;
  if (b.t < 1) return false; b.t -= 1; return true;
}
setInterval(() => { const n = Date.now(); for (const [k, b] of buckets) if (n - b.ts > 120000) buckets.delete(k); }, 60000).unref();

const fmt = (m) => (m / U).toFixed(CFG.decimals);
const send = (res, code, obj) => {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', connection: 'close' });
  res.end(body);
};
const banner = { network: CFG.network, avviso: 'TESTNET: prototipo di studio, saldi di prova azzerabili. Nessun conio, nessun token in vendita.' };

function reject(wallet, device, reason) {
  try { q.reject.run(Date.now(), wallet || '', device || '', reason); } catch {}
}
function adminOk(req) {
  if (!ADMIN) return false;
  const got = String(req.headers['x-znote-admin'] || '');
  const a = Buffer.from(ADMIN), b = Buffer.from(got);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
function jobFor(wallet, device) {
  const cls = CFG.classes[device];
  const row = q.getDiff.get(wallet, device);
  const diff = Math.min(cls.max, Math.max(cls.min, row?.diff || cls.base));
  const nonce = crypto.randomInt(0, diff * 100 + 1);
  const seed = crypto.randomBytes(20).toString('hex');
  const expected = h(seed + nonce);
  const id = crypto.randomBytes(12).toString('hex');
  jobs.set(`${wallet}|${device}`, { id, wallet, device, seed, nonce, expected, diff, t0: Date.now(), exp: Date.now() + CFG.jobTtlSec * 1000 });
  return { jobId: id, algo: 'sha256', seed, expectedHash: expected, difficulty: diff, range: [0, diff * 100], ttlSec: CFG.jobTtlSec };
}
function anchorPayload() {
  const s = q.snapLast.get(), r = liveRoot();
  const day = s?.day || utcDay(), root = s?.root || r.root, leaves = s?.leaves ?? r.leaves, supply = s ? s.supply : minted();
  const memo = `ZNOTE1|${CFG.network}|${day}|${root}|${leaves}|${supply}`;
  const solanaPay = `solana:${CFG.anchor.memoProgram}?label=${encodeURIComponent('ZNOTE ancora TESTNET')}&message=${encodeURIComponent('Firma tu questa Memo su devnet. Nessun importo. Non usare mainnet.')}&memo=${encodeURIComponent(memo)}`;
  return {
    firmato: false, daSnapshot: !!s, memoProgram: CFG.anchor.memoProgram, memo, memoBytes: Buffer.byteLength(memo),
    solanaPay, reteConsigliata: 'devnet',
    istruzioni: 'Payload NON firmato. Nessuna chiave sul server: apri il link in Phantom oppure copia il testo Memo e firmalo tu. Il testnet non va ancorato su mainnet.',
  };
}
function overview() {
  const m = minted(), { era, reward } = currentReward(m), r = liveRoot(), today = sharesToday();
  const classes = {};
  const byDev = Object.fromEntries(q.diffs.all().map((d) => [d.device, d]));
  for (const [name, c] of Object.entries(CFG.classes)) {
    const s = byDev[name];
    classes[name] = { base: c.base, min: c.min, max: c.max, attivi: s?.n || 0, media: s?.avgD ?? null, minima: s?.minD ?? null, massima: s?.maxD ?? null };
  }
  return {
    ...banner,
    servizio: { attivo: true, miningInPausa: paused(), jobsAperti: jobs.size },
    supply: { mintedTest: fmt(m), minabile: fmt(MINABLE), maxSupply: CFG.maxSupply, riservaPct: CFG.zdosReservePct, era, rewardPerShare: fmt(reward), emissionsLive: false },
    oggi: { giornoUtc: utcDay(), shares: today.c, emesso: fmt(today.reward), walletAttivi: today.wallets, tettoGiornaliero: fmt(CAP) },
    wallets: { totale: r.leaves, primi: q.top.all().map((w) => ({ wallet: w.wallet, saldo: fmt(w.micro) })) },
    sharesRecenti: q.recent.all().map((s) => ({ ts: s.ts, wallet: s.wallet, device: s.device, diff: s.diff, elapsedMs: s.elapsed_ms, reward: fmt(s.reward) })),
    scarti: { perMotivo: q.rejSince.all(dayStart()).map((x) => ({ motivo: x.reason, n: x.c })), recenti: q.rejRecent.all() },
    difficolta: classes,
    merkle: { rootLive: r.root, leaves: r.leaves, epoca: utcDay(), lastSnapshot: q.snapLast.get() || null },
    ancora: anchorPayload(),
    sharesTotali: q.nShares.get().c,
  };
}
function sharesToday() { return q.sharesSince.get(dayStart()); }
function resetTestnet() {
  jobs.clear();
  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM balances; DELETE FROM daily; DELETE FROM shares; DELETE FROM diffs; DELETE FROM rejected; DELETE FROM snapshots; DELETE FROM meta;');
    q.setMeta.run('minted', '0');
    q.setMeta.run('lastSnapDay', utcDay());
    q.setMeta.run('paused', '0');
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

let handleUeq = null;
let handleWallet = null;
function handle(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  try {
    if (p === '/admin' || p.startsWith('/admin/')) {
      if (!allow('adm|' + ip, 5, 20)) return send(res, 429, { error: 'troppe richieste' });
      if (!adminOk(req)) return send(res, 403, { error: 'vietato' });
      if (req.method === 'GET' && (p === '/admin' || p === '/admin/overview' || p === '/admin/status')) return send(res, 200, overview());
      if (req.method === 'POST' && p === '/admin/pause') { q.setMeta.run('paused', '1'); return send(res, 200, { ok: true, miningInPausa: true }); }
      if (req.method === 'POST' && p === '/admin/resume') { q.setMeta.run('paused', '0'); return send(res, 200, { ok: true, miningInPausa: false }); }
      if (req.method === 'POST' && p === '/admin/reset') {
        let raw = '';
        req.on('data', (c) => { raw += c; if (raw.length > 512) req.destroy(); });
        req.on('end', () => {
          let b = {}; try { if (raw) b = JSON.parse(raw); } catch { return send(res, 400, { error: 'JSON non valido' }); }
          if (b.confirm !== true) return send(res, 400, { error: 'serve confirm:true' });
          resetTestnet();
          return send(res, 200, { ok: true, azzerato: true, ...banner });
        });
        return;
      }
      return send(res, 404, { error: 'non trovato' });
    }

    if (!allow('ip|' + ip, 20, 60)) return send(res, 429, { error: 'troppe richieste' });
    if (p === '/wallet' || p.startsWith('/wallet/')) {
      handleWallet(req, res, p, ip).catch((e) => { console.error(e); try { send(res, 500, { error: 'errore interno' }); } catch {} });
      return;
    }
    if (p === '/ueq' || p.startsWith('/ueq/')) {
      handleUeq(req, res, p, ip).catch((e) => { console.error(e); try { send(res, 500, { error: 'errore interno' }); } catch {} });
      return;
    }
    if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true, ...banner, emissionsLive: false, miningInPausa: paused() });
    if (req.method === 'GET' && p === '/params') return send(res, 200, { ...banner, bozza: 'modificabile da doc', config: CFG, minabile: fmt(MINABLE) });
    if (req.method === 'GET' && p === '/stats') {
      const m = minted(), { era, reward } = currentReward(m);
      return send(res, 200, { ...banner, mintedTest: fmt(m), minabile: fmt(MINABLE), era, rewardPerShare: fmt(reward), shares: q.nShares.get().c, wallets: q.all.all().length, miningInPausa: paused() });
    }
    if (req.method === 'GET' && p === '/job') {
      const wallet = url.searchParams.get('wallet'), device = url.searchParams.get('device') || 'pc';
      if (paused()) { reject(wallet, device, 'mining in pausa'); return send(res, 503, { error: 'mining in pausa' }); }
      if (!validWallet(wallet)) { reject(wallet, device, 'indirizzo Solana non valido'); return send(res, 400, { error: 'indirizzo Solana non valido' }); }
      if (!CFG.classes[device]) { reject(wallet, device, 'classe dispositivo non valida'); return send(res, 400, { error: 'classe dispositivo non valida', classi: Object.keys(CFG.classes) }); }
      if (!allow('w|' + wallet, 1, 3)) { reject(wallet, device, 'troppe richieste per questo wallet'); return send(res, 429, { error: 'troppe richieste per questo wallet' }); }
      const d = q.day.get(wallet, utcDay());
      if ((d?.micro || 0) >= CAP) { reject(wallet, device, 'tetto giornaliero raggiunto'); return send(res, 429, { error: 'tetto giornaliero raggiunto', cap: fmt(CAP) }); }
      if (currentReward(minted()).reward === 0) { reject(wallet, device, 'supply minabile esaurita'); return send(res, 410, { error: 'supply minabile esaurita' }); }
      return send(res, 200, { ...banner, ...jobFor(wallet, device) });
    }
    if (req.method === 'POST' && p === '/submit') {
      let raw = ''; let big = false;
      req.on('data', (c) => { raw += c; if (raw.length > 2048) { big = true; req.destroy(); } });
      req.on('end', () => {
        if (big) return;
        let b; try { b = JSON.parse(raw); } catch { reject('', '', 'JSON non valido'); return send(res, 400, { error: 'JSON non valido' }); }
        const { wallet, device = 'pc', jobId } = b; const nonce = Number(b.nonce);
        if (paused()) { reject(wallet, device, 'mining in pausa'); return send(res, 503, { accepted: false, error: 'mining in pausa' }); }
        if (!validWallet(wallet) || !CFG.classes[device] || !Number.isInteger(nonce) || nonce < 0) {
          reject(wallet, device, 'campi non validi'); return send(res, 400, { error: 'campi non validi' });
        }
        const key = `${wallet}|${device}`, j = jobs.get(key);
        if (!j || j.id !== jobId) { reject(wallet, device, 'job sconosciuto o scaduto'); return send(res, 404, { error: 'job sconosciuto o scaduto' }); }
        jobs.delete(key);
        if (Date.now() > j.exp) { reject(wallet, device, 'job scaduto'); return send(res, 410, { error: 'job scaduto' }); }
        if (h(j.seed + nonce) !== j.expected) { reject(wallet, device, 'hash non valido'); return send(res, 422, { accepted: false, error: 'hash non valido' }); }
        const elapsed = Date.now() - j.t0;
        const cls = CFG.classes[device];
        const minMs = (j.nonce + 1) / cls.maxRate * 1000 - 300;
        if (elapsed < minMs) { reject(wallet, device, 'troppo veloce per la classe dichiarata'); return send(res, 422, { accepted: false, error: 'troppo veloce per la classe dichiarata' }); }
        const day = utcDay(), used = q.day.get(wallet, day)?.micro || 0;
        const m = minted(), { era, reward } = currentReward(m);
        const pay = Math.max(0, Math.min(reward, CAP - used, MINABLE - m));
        db.exec('BEGIN');
        try {
          if (pay > 0) { q.addBal.run(wallet, pay); q.addDay.run(wallet, day, pay); q.setMeta.run('minted', String(m + pay)); }
          q.insShare.run(Date.now(), wallet, device, device, j.diff, elapsed, pay, '');
          const rate = (j.nonce + 1) / Math.max(elapsed, 200) * 1000;
          const want = rate * CFG.targetSolveSec / 50, mix = (j.diff + want) / 2;
          q.setDiff.run(wallet, device, Math.round(Math.min(cls.max, Math.max(cls.min, mix))));
          db.exec('COMMIT');
        } catch (e) { db.exec('ROLLBACK'); throw e; }
        return send(res, 200, { ...banner, accepted: true, reward: fmt(pay), era, elapsedMs: elapsed, balance: fmt(q.bal.get(wallet)?.micro || 0), capReached: used + pay >= CAP });
      });
      return;
    }
    if (req.method === 'GET' && p === '/balance') {
      const w = url.searchParams.get('wallet'); if (!validWallet(w)) return send(res, 400, { error: 'indirizzo Solana non valido' });
      const d = q.day.get(w, utcDay());
      return send(res, 200, { ...banner, wallet: w, balance: fmt(q.bal.get(w)?.micro || 0), earnedToday: fmt(d?.micro || 0), dailyCap: fmt(CAP), sharesToday: d?.shares || 0 });
    }
    if (req.method === 'GET' && p === '/merkle') {
      const r = liveRoot(), s = q.snapLast.get();
      return send(res, 200, { ...banner, epochLive: utcDay(), rootLive: r.root, leaves: r.leaves, supplyTest: fmt(minted()), lastSnapshot: s ? { day: s.day, root: s.root, leaves: s.leaves, supply: fmt(s.supply) } : null });
    }
    if (req.method === 'GET' && p === '/proof') {
      const w = url.searchParams.get('wallet'); if (!validWallet(w)) return send(res, 400, { error: 'indirizzo Solana non valido' });
      const r = liveRoot(); let i = r.rows.findIndex((x) => x.wallet === w);
      if (i < 0) return send(res, 404, { error: 'wallet senza saldo' });
      const pathP = []; for (let l = 0; l < r.lv.length - 1; l++) { const lvl = r.lv[l], sib = i % 2 ? i - 1 : i + 1; pathP.push({ side: i % 2 ? 'L' : 'R', hash: lvl[sib] ?? lvl[i] }); i = Math.floor(i / 2); }
      return send(res, 200, { ...banner, wallet: w, micro: r.rows.find((x) => x.wallet === w).micro, leaf: leaf(w, r.rows.find((x) => x.wallet === w).micro), path: pathP, root: r.root, regola: 'N|sx|dx con sha256; foglia = sha256("L|wallet|micro")' });
    }
    if (req.method === 'GET' && p === '/anchor') return send(res, 200, { ...banner, ...anchorPayload() });
    return send(res, 404, { error: 'non trovato' });
  } catch (e) { console.error(e); return send(res, 500, { error: 'errore interno' }); }
}
const walletApi = setupWallet({ db, CFG, here, send, banner, fmt, utcDay, CAP, q, allow });
handleWallet = walletApi.handle;
handleUeq = setupUeq({ db, CFG, here, send, reject, banner, fmt, utcDay, currentReward, minted, paused, allow, CAP, MINABLE, q, resolveBearer: walletApi.resolveMinerToken });
http.createServer(handle).listen(PORT, HOST, () => console.log(`znote-ledger ${CFG.network} su ${HOST}:${PORT}`));
