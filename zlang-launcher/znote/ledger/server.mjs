// znote-ledger · PROTOTIPO TESTNET di ZNOTE (ZLang by ZDOS · ZDOS1.3)
// Il server NON mina e NON ha chiavi: assegna lavoro, verifica share (SHA-256 stile DUCO-S1),
// tiene saldi di prova in SQLite e prepara il payload (non firmato) dell'ancora Memo.
// Ascolta solo su 127.0.0.1. Nessun conio, nessun token in vendita.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = path.dirname(fileURLToPath(import.meta.url));
const CFG = JSON.parse(fs.readFileSync(process.env.ZNOTE_CONFIG || path.join(here, 'config.json'), 'utf8'));
if (process.env.ZNOTE_DAILY_CAP) CFG.dailyCapPerWallet = Number(process.env.ZNOTE_DAILY_CAP); // solo per test
const PORT = Number(process.env.ZNOTE_PORT || 4241);
const HOST = '127.0.0.1';
const DBP = process.env.ZNOTE_DB || path.join(here, 'ledger.db');
const U = 10 ** CFG.decimals;                       // micro-unita'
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
CREATE TABLE IF NOT EXISTS snapshots(day TEXT PRIMARY KEY, root TEXT, leaves INTEGER, supply INTEGER, taken_ts INTEGER);`);
const q = {
  bal: db.prepare('SELECT micro FROM balances WHERE wallet=?'),
  addBal: db.prepare('INSERT INTO balances(wallet,micro) VALUES(?,?) ON CONFLICT(wallet) DO UPDATE SET micro=micro+excluded.micro'),
  day: db.prepare('SELECT micro,shares FROM daily WHERE wallet=? AND day=?'),
  addDay: db.prepare('INSERT INTO daily(wallet,day,micro,shares) VALUES(?,?,?,1) ON CONFLICT(wallet,day) DO UPDATE SET micro=micro+excluded.micro, shares=shares+1'),
  insShare: db.prepare('INSERT INTO shares(ts,wallet,device,class,diff,elapsed_ms,reward) VALUES(?,?,?,?,?,?,?)'),
  getDiff: db.prepare('SELECT diff FROM diffs WHERE wallet=? AND device=?'),
  setDiff: db.prepare('INSERT INTO diffs(wallet,device,diff) VALUES(?,?,?) ON CONFLICT(wallet,device) DO UPDATE SET diff=excluded.diff'),
  getMeta: db.prepare('SELECT v FROM meta WHERE k=?'),
  setMeta: db.prepare('INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v'),
  all: db.prepare('SELECT wallet,micro FROM balances WHERE micro>0 ORDER BY wallet'),
  nShares: db.prepare('SELECT COUNT(*) c FROM shares'),
  snapSet: db.prepare('INSERT OR REPLACE INTO snapshots(day,root,leaves,supply,taken_ts) VALUES(?,?,?,?,?)'),
  snapLast: db.prepare('SELECT * FROM snapshots ORDER BY day DESC LIMIT 1'),
};
const minted = () => Number(q.getMeta.get('minted')?.v || 0);
const utcDay = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);

// ---- emissione con halving (bozza): era k emette MINABILE/2^(k+1) con premio R0/2^k
function currentReward(m) {
  let k = 0, end = MINABLE / 2;
  while (m >= end && k < 40) { k++; end += MINABLE / 2 ** (k + 1); }
  const r = Math.floor(R0 / 2 ** k);
  return { era: k, reward: m >= MINABLE ? 0 : r };
}

// ---- base58 (solo decodifica) per validare indirizzi Solana (32 byte)
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function validWallet(s) {
  if (typeof s !== 'string' || s.length < 32 || s.length > 44) return false;
  let n = 0n;
  for (const ch of s) { const i = B58.indexOf(ch); if (i < 0) return false; n = n * 58n + BigInt(i); }
  let bytes = 0; while (n > 0n) { n >>= 8n; bytes++; }
  const lead = s.match(/^1*/)[0].length;
  return bytes + lead === 32;
}

// ---- Merkle dei saldi (separazione di dominio L|/N|)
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
function tickSnapshot() { // un'istantanea per ogni giorno UTC concluso (presa al primo controllo dopo la mezzanotte)
  const today = utcDay(), last = q.getMeta.get('lastSnapDay')?.v;
  if (last !== today) { if (last) takeSnapshot(last); q.setMeta.run('lastSnapDay', today); }
}
tickSnapshot(); setInterval(tickSnapshot, 60000).unref();

// ---- lavoro (in memoria; un job per wallet+device; scade)
const jobs = new Map();
setInterval(() => { const n = Date.now(); for (const [k, j] of jobs) if (j.exp < n) jobs.delete(k); }, 15000).unref();

// ---- rate limit (token bucket per IP e per wallet)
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

function handle(req, res) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (!allow('ip|' + ip, 20, 60)) return send(res, 429, { error: 'troppe richieste' });
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  try {
    if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true, ...banner, emissionsLive: false });
    if (req.method === 'GET' && p === '/params') return send(res, 200, { ...banner, bozza: 'modificabile da doc', config: CFG, minabile: fmt(MINABLE) });
    if (req.method === 'GET' && p === '/stats') {
      const m = minted(), { era, reward } = currentReward(m);
      return send(res, 200, { ...banner, mintedTest: fmt(m), minabile: fmt(MINABLE), era, rewardPerShare: fmt(reward), shares: q.nShares.get().c, wallets: q.all.all().length });
    }
    if (req.method === 'GET' && p === '/job') {
      const wallet = url.searchParams.get('wallet'), device = url.searchParams.get('device') || 'pc';
      if (!validWallet(wallet)) return send(res, 400, { error: 'indirizzo Solana non valido' });
      if (!CFG.classes[device]) return send(res, 400, { error: 'classe dispositivo non valida', classi: Object.keys(CFG.classes) });
      if (!allow('w|' + wallet, 1, 3)) return send(res, 429, { error: 'troppe richieste per questo wallet' });
      const d = q.day.get(wallet, utcDay());
      if ((d?.micro || 0) >= CAP) return send(res, 429, { error: 'tetto giornaliero raggiunto', cap: fmt(CAP) });
      if (currentReward(minted()).reward === 0) return send(res, 410, { error: 'supply minabile esaurita' });
      return send(res, 200, { ...banner, ...jobFor(wallet, device) });
    }
    if (req.method === 'POST' && p === '/submit') {
      let raw = ''; let big = false;
      req.on('data', (c) => { raw += c; if (raw.length > 2048) { big = true; req.destroy(); } });
      req.on('end', () => {
        if (big) return;
        let b; try { b = JSON.parse(raw); } catch { return send(res, 400, { error: 'JSON non valido' }); }
        const { wallet, device = 'pc', jobId } = b; const nonce = Number(b.nonce);
        if (!validWallet(wallet) || !CFG.classes[device] || !Number.isInteger(nonce) || nonce < 0) return send(res, 400, { error: 'campi non validi' });
        const key = `${wallet}|${device}`, j = jobs.get(key);
        if (!j || j.id !== jobId) return send(res, 404, { error: 'job sconosciuto o scaduto' });
        jobs.delete(key); // monouso
        if (Date.now() > j.exp) return send(res, 410, { error: 'job scaduto' });
        if (h(j.seed + nonce) !== j.expected) return send(res, 422, { accepted: false, error: 'hash non valido' });
        const elapsed = Date.now() - j.t0;
        const cls = CFG.classes[device];
        const minMs = (j.nonce + 1) / cls.maxRate * 1000 - 300; // piu' veloce di cosi' non e' credibile per la classe dichiarata
        if (elapsed < minMs) return send(res, 422, { accepted: false, error: 'troppo veloce per la classe dichiarata' });
        const day = utcDay(), used = q.day.get(wallet, day)?.micro || 0;
        const m = minted(), { era, reward } = currentReward(m);
        const pay = Math.max(0, Math.min(reward, CAP - used, MINABLE - m));
        db.exec('BEGIN');
        try {
          if (pay > 0) { q.addBal.run(wallet, pay); q.addDay.run(wallet, day, pay); q.setMeta.run('minted', String(m + pay)); }
          q.insShare.run(Date.now(), wallet, device, device, j.diff, elapsed, pay);
          // difficolta' adattiva: stima la velocita' reale (hash/s) dal nonce risolto e punta a targetSolveSec (attesa = diff*50 hash)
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
      const path = []; for (let l = 0; l < r.lv.length - 1; l++) { const lvl = r.lv[l], sib = i % 2 ? i - 1 : i + 1; path.push({ side: i % 2 ? 'L' : 'R', hash: lvl[sib] ?? lvl[i] }); i = Math.floor(i / 2); }
      return send(res, 200, { ...banner, wallet: w, micro: r.rows.find((x) => x.wallet === w).micro, leaf: leaf(w, r.rows.find((x) => x.wallet === w).micro), path, root: r.root, regola: 'N|sx|dx con sha256; foglia = sha256("L|wallet|micro")' });
    }
    if (req.method === 'GET' && p === '/anchor') {
      const s = q.snapLast.get(), r = liveRoot();
      const day = s?.day || utcDay(), root = s?.root || r.root, leaves = s?.leaves ?? r.leaves, supply = s ? s.supply : minted();
      const memo = `ZNOTE1|${CFG.network}|${day}|${root}|${leaves}|${supply}`;
      return send(res, 200, { ...banner, firmato: false, daSnapshot: !!s, memoProgram: CFG.anchor.memoProgram, memo, memoBytes: Buffer.byteLength(memo), istruzioni: 'Payload NON firmato. Nessuna chiave sul server: la transazione Memo la costruisce e la firma doc da Phantom. Il testnet non va ancorato su mainnet.' });
    }
    return send(res, 404, { error: 'non trovato' });
  } catch (e) { console.error(e); return send(res, 500, { error: 'errore interno' }); }
}
http.createServer(handle).listen(PORT, HOST, () => console.log(`znote-ledger ${CFG.network} su ${HOST}:${PORT}`));
