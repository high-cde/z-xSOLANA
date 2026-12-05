// µEQ per znote-ledger · Equihash(48,3) come algoritmo share di ZNOTE (TESTNET) · ZDOS1.3
// Il server assegna il job (header ueq/protocol.py con node_id = token del server, ts e tick del server),
// il miner sceglie il nonce sul PROPRIO hardware, il server verifica (8 hash) e accredita.
// Identità: sessione SIWS di zdos-firma (Bearer). Anti-replay persistente in SQLite. Il server NON mina.
import crypto from 'node:crypto';
import path from 'node:path';
import { execFile } from 'node:child_process';

export function setupUeq({ db, CFG, here, send, reject, banner, fmt, utcDay, currentReward, minted, paused, allow, CAP, MINABLE, q, resolveBearer }) {
  const U = CFG.ueq || {};
  const TTL = (U.jobTtlSec || 120) * 1000;
  const T_MAX = U.targetMax ?? 2 ** 24;   // = 8 bit della difficoltà base del protocollo
  const T_MIN = U.targetMin ?? 2 ** 10;
  const T_SOLVE = (U.targetSolveSec || 8) * 1000;
  const FIRMA = U.firmaUrl || 'http://127.0.0.1:8905/api/firma/session';
  const FIRMA_HOST = U.firmaHost || 'x-zdos.it';
  const PY = U.python || '/usr/bin/python3';
  const VERIFY = path.join(here, 'ueq', 'ueq_verify.py');

  db.exec(`CREATE TABLE IF NOT EXISTS ueq_jobs(id TEXT PRIMARY KEY, wallet TEXT NOT NULL, node_id TEXT NOT NULL, ts INTEGER NOT NULL, tick INTEGER NOT NULL, target INTEGER NOT NULL, t0 INTEGER NOT NULL, exp INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open');
CREATE INDEX IF NOT EXISTS ueq_jobs_exp ON ueq_jobs(exp);
CREATE TABLE IF NOT EXISTS ueq_seen(hh TEXT PRIMARY KEY, wallet TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS ueq_wallet(wallet TEXT PRIMARY KEY, tick INTEGER NOT NULL DEFAULT 0, target INTEGER NOT NULL);`);
  const s = {
    w: db.prepare('SELECT tick,target FROM ueq_wallet WHERE wallet=?'),
    wIns: db.prepare('INSERT INTO ueq_wallet(wallet,tick,target) VALUES(?,?,?) ON CONFLICT(wallet) DO UPDATE SET tick=excluded.tick'),
    wTarget: db.prepare('UPDATE ueq_wallet SET target=? WHERE wallet=?'),
    jIns: db.prepare('INSERT INTO ueq_jobs(id,wallet,node_id,ts,tick,target,t0,exp) VALUES(?,?,?,?,?,?,?,?)'),
    jGet: db.prepare('SELECT * FROM ueq_jobs WHERE id=?'),
    jClose: db.prepare("UPDATE ueq_jobs SET state=? WHERE id=? AND state='open'"),
    jOpen: db.prepare("SELECT COUNT(*) c FROM ueq_jobs WHERE wallet=? AND state='open' AND exp>?"),
    jExpired: db.prepare("SELECT COUNT(*) c FROM ueq_jobs WHERE wallet=? AND state='open' AND exp<=?"),
    jMarkExpired: db.prepare("UPDATE ueq_jobs SET state='expired' WHERE wallet=? AND state='open' AND exp<=?"),
    jGc: db.prepare("DELETE FROM ueq_jobs WHERE exp<? AND state!='accepted'"),
    seen: db.prepare('SELECT 1 FROM ueq_seen WHERE hh=?'),
    seenIns: db.prepare('INSERT INTO ueq_seen(hh,wallet,ts) VALUES(?,?,?)'),
    nJobs: db.prepare("SELECT COUNT(*) c FROM ueq_jobs WHERE state='open' AND exp>?"),
    nAcc: db.prepare("SELECT COUNT(*) c FROM ueq_jobs WHERE state='accepted'"),
  };
  setInterval(() => { try { s.jGc.run(Date.now() - 3600_000); } catch {} }, 60_000).unref();

  const sess = new Map();
  function labelOf(b) {
    const raw = (b && (b.node || b.label)) || '';
    if (typeof raw !== 'string') return '';
    const s = raw.trim().slice(0, 32);
    return /^[A-Za-z0-9._-]{1,32}$/.test(s) ? s : '';
  }
  async function walletFrom(req) {
    const a = String(req.headers.authorization || '');
    if (!a.startsWith('Bearer ')) return null;
    const tok = a.slice(7).trim();
    if (tok.length < 20 || tok.length > 2048) return null;
    if (resolveBearer) {
      try { const w = resolveBearer(tok); if (w) return w; } catch {}
    }
    const c = sess.get(tok); if (c && c.until > Date.now()) return c.wallet;
    try {
      const r = await fetch(FIRMA, { headers: { authorization: 'Bearer ' + tok, host: FIRMA_HOST, 'x-forwarded-host': FIRMA_HOST }, signal: AbortSignal.timeout(3000) });
      const j = await r.json();
      if (j && j.autenticato === true && typeof j.address === 'string') {
        sess.set(tok, { wallet: j.address, until: Math.min(Date.now() + 60_000, Date.parse(j.expiresAt) || 0) });
        if (sess.size > 5000) sess.clear();
        return j.address;
      }
    } catch (e) { console.error('[ueq] firma non raggiungibile:', e.message); }
    return null;
  }
  function pyVerify(share, target) {
    return new Promise((resolve) => {
      const ch = execFile(PY, ['-B', '-I', VERIFY], { timeout: 3000, maxBuffer: 4096 }, (err, out) => {
        if (err) return resolve({ accepted: false, reason: 'verifier_error', work: 0 });
        try { resolve(JSON.parse(out)); } catch { resolve({ accepted: false, reason: 'verifier_error', work: 0 }); }
      });
      ch.stdin.end(JSON.stringify({ share, target }));
    });
  }
  const readBody = (req, max) => new Promise((resolve) => {
    let raw = '', big = false;
    req.on('data', (c) => { raw += c; if (raw.length > max) { big = true; req.destroy(); } });
    req.on('end', () => { if (big) return resolve(null); try { resolve(JSON.parse(raw)); } catch { resolve(undefined); } });
  });

  const info = () => ({
    ...banner, algo: 'equihash-48-3', protocollo: 'https://github.com/high-cde/uEQ (ueq/protocol.py, MIT)',
    header: 'uEQ/48/3 · 128 byte · node_id=token del job, ts e tick dal server, nonce scelto dal miner',
    target: { regola: 'uint32 big-endian di BLAKE2b-32(header‖indici) < target', max: T_MAX, min: T_MIN, tempoObiettivoSec: T_SOLVE / 1000 },
    jobTtlSec: TTL / 1000, identita: 'sessione SIWS zdos-firma (Authorization: Bearer <token>)',
    tettoGiornaliero: fmt(CAP), premioPerShare: fmt(currentReward(minted()).reward),
    jobAperti: s.nJobs.get(Date.now()).c, shareAccettati: s.nAcc.get().c,
    regola: 'Il server non mina. Mina solo su hardware tuo con ueq/client.py.',
  });

  return async function handleUeq(req, res, p, ip) {
    if (!p.startsWith('/ueq')) return false;
    if (req.method === 'GET' && (p === '/ueq' || p === '/ueq/info')) { send(res, 200, info()); return true; }
    if (req.method === 'GET' && p === '/ueq/job') {
      if (paused()) { send(res, 503, { error: 'mining in pausa' }); return true; }
      const wallet = await walletFrom(req);
      if (!wallet) { reject('', 'ueq', 'sessione firma mancante o scaduta'); send(res, 401, { error: 'serve la sessione firma (Authorization: Bearer <token di /api/firma/verify>)' }); return true; }
      if (!allow('uw|' + wallet, 1, 3)) { reject(wallet, 'ueq', 'troppe richieste per questo wallet'); send(res, 429, { error: 'troppe richieste per questo wallet' }); return true; }
      const now = Date.now();
      if ((q.day.get(wallet, utcDay())?.micro || 0) >= CAP) { reject(wallet, 'ueq', 'tetto giornaliero raggiunto'); send(res, 429, { error: 'tetto giornaliero raggiunto', cap: fmt(CAP) }); return true; }
      if (currentReward(minted()).reward === 0) { send(res, 410, { error: 'supply minabile esaurita' }); return true; }
      if (s.jOpen.get(wallet, now).c >= 4) { send(res, 429, { error: 'troppi job aperti per questo wallet' }); return true; }
      const w = s.w.get(wallet) || { tick: 0, target: T_MAX };
      // job scaduti senza share: il target si allenta (x2 per job perso, fino a T_MAX)
      const lost = s.jExpired.get(wallet, now).c;
      if (lost > 0) { w.target = Math.min(T_MAX, w.target * 2 ** Math.min(lost, 8)); s.jMarkExpired.run(wallet, now); if (s.w.get(wallet)) s.wTarget.run(w.target, wallet); }
      const tick = w.tick + 1;
      s.wIns.run(wallet, tick, w.target ?? T_MAX);
      const id = crypto.randomBytes(12).toString('hex');
      const node_id = crypto.randomBytes(16).toString('hex'); // 32 caratteri: riempie il campo node_id
      s.jIns.run(id, wallet, node_id, now, tick, w.target, now, now + TTL);
      send(res, 200, { ...banner, algo: 'equihash-48-3', jobId: id, node_id, ts: now, tick, target: w.target, targetHex: w.target.toString(16).padStart(8, '0'), ttlSec: TTL / 1000, wallet });
      return true;
    }
    if (req.method === 'POST' && p === '/ueq/submit') {
      const wallet = await walletFrom(req);
      const b = await readBody(req, 2048);
      if (b === null) return true;
      if (!wallet) { send(res, 401, { accepted: false, error: 'serve la sessione firma' }); return true; }
      if (!b || typeof b !== 'object' || typeof b.jobId !== 'string' || typeof b.share !== 'object' || !b.share) { reject(wallet, 'ueq', 'campi non validi'); send(res, 400, { accepted: false, error: 'servono jobId e share' }); return true; }
      if (paused()) { send(res, 503, { accepted: false, error: 'mining in pausa' }); return true; }
      const j = s.jGet.get(b.jobId);
      const now = Date.now();
      if (!j || j.wallet !== wallet) { reject(wallet, 'ueq', 'job sconosciuto'); send(res, 404, { accepted: false, error: 'job sconosciuto' }); return true; }
      if (j.state !== 'open') { reject(wallet, 'ueq', 'replay'); send(res, 409, { accepted: false, error: 'replay: job già usato', reason: 'replay' }); return true; }
      if (now > j.exp) { s.jClose.run('stale', j.id); reject(wallet, 'ueq', 'stale'); send(res, 410, { accepted: false, error: 'job scaduto (orologio del server)', reason: 'stale' }); return true; }
      const sh = b.share, pr = sh.proof || {};
      if (pr.node_id !== j.node_id || pr.ts !== j.ts || sh.tick !== j.tick) { reject(wallet, 'ueq', 'header diverso dal job'); send(res, 422, { accepted: false, error: 'node_id/ts/tick diversi dal job', reason: 'job_mismatch' }); return true; }
      const hh = crypto.createHash('sha256').update(`${pr.node_id}|${pr.ts}|${pr.nonce}|${sh.tick}`).digest('hex');
      if (s.seen.get(hh)) { reject(wallet, 'ueq', 'replay'); send(res, 409, { accepted: false, error: 'replay', reason: 'replay' }); return true; }
      const v = await pyVerify(sh, j.target);
      if (!v.accepted) { reject(wallet, 'ueq', v.reason || 'rifiutato'); send(res, 422, { accepted: false, error: 'share non valido', reason: v.reason }); return true; }
      // accredito atomico: chiude il job, segna l'header, paga entro tetto e supply
      const day = utcDay(), used = q.day.get(wallet, day)?.micro || 0;
      const m = minted(), { era, reward } = currentReward(m);
      const pay = Math.max(0, Math.min(reward, CAP - used, MINABLE - m));
      const took = now - j.t0;
      const nt = Math.round(Math.min(T_MAX, Math.max(T_MIN, j.target * Math.min(4, Math.max(0.25, took / T_SOLVE)))));
      db.exec('BEGIN');
      try {
        const ch = s.jClose.run('accepted', j.id);
        if (!ch.changes) { db.exec('ROLLBACK'); send(res, 409, { accepted: false, error: 'replay', reason: 'replay' }); return true; }
        s.seenIns.run(hh, wallet, now);
        if (pay > 0) { q.addBal.run(wallet, pay); q.addDay.run(wallet, day, pay); q.setMeta.run('minted', String(m + pay)); }
        q.insShare.run(now, wallet, labelOf(b) || 'ueq', 'ueq', j.target, took, pay, j.node_id || '');
        s.wTarget.run(nt, wallet);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      send(res, 200, { ...banner, accepted: true, reason: 'ok', uEQ: 1, reward: fmt(pay), era, tookMs: took, nextTarget: nt, balance: fmt(q.bal.get(wallet)?.micro || 0), capReached: used + pay >= CAP });
      return true;
    }
    send(res, 404, { error: 'non trovato' });
    return true;
  };
}
