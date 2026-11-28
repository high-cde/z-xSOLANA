#!/usr/bin/env node
/**
 * ov-referral — codici invito OurVelvet (ZDOS1.3 · P.IVA 11040550961).
 * Solo 127.0.0.1:4230 dietro nginx, solo su ourvelvet.online/invita/.
 * Punti merito, non token. Nessun rendimento, nessuna emissione (emissionsLive resta false).
 * Una sola accredito per wallet, niente auto-invito, tetti giornalieri e settimanali.
 */
'use strict';
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { qrSvg } from './qr.mjs';

const PORT = Number(process.env.PORT || 4230);
const HOST = '127.0.0.1';
const STATE = process.env.STATE_DIRECTORY || '/var/lib/ov-referral';
const FIRMA = process.env.REF_FIRMA || 'http://127.0.0.1:8905';
const ALLOWED_HOSTS = new Set(['ourvelvet.online']);
const PTS = 4;                 // come invite_accepted in zcomm
const DAY_CAP = 10;            // accrediti per invitato/giorno (ora di Roma)
const WEEK_CAP = 50;           // accrediti per invitato/settimana
const CODE_RE = /^VELVET-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;
const WALLET_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

fs.mkdirSync(STATE, { recursive: true });
const log = (m, x) => console.log(new Date().toISOString() + ' ' + m + (x ? ' ' + JSON.stringify(x) : ''));

function salt() {
  const p = STATE + '/salt';
  try { return fs.readFileSync(p); } catch {
    const s = crypto.randomBytes(32);
    fs.writeFileSync(p, s, { mode: 0o600 });
    return s;
  }
}
const SALT = salt();

const db = new DatabaseSync(STATE + '/referral.db');
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS codes (
    wallet TEXT PRIMARY KEY,
    code   TEXT UNIQUE NOT NULL,
    created TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS claims (
    referred TEXT PRIMARY KEY,
    code     TEXT NOT NULL,
    referrer TEXT NOT NULL,
    ts       INTEGER NOT NULL,
    day      TEXT NOT NULL,
    week     TEXT NOT NULL,
    pts      INTEGER NOT NULL,
    iphash   TEXT
  );
  CREATE INDEX IF NOT EXISTS claims_referrer_day ON claims(referrer, day);
  CREATE INDEX IF NOT EXISTS claims_referrer_week ON claims(referrer, week);
`);

const romeDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
function romeWeek(day) {
  // settimana ISO in fuso di Roma, chiave YYYY-Www
  const [y, m, dd] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, dd));
  const dow = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const w = Math.ceil(((dt - yearStart) / 86400000 + 1) / 7);
  return dt.getUTCFullYear() + '-W' + String(w).padStart(2, '0');
}
const now = () => Math.floor(Date.now() / 1000);
const short = (w) => w.slice(0, 4) + '…' + w.slice(-4);
const iphash = (ip) => crypto.createHmac('sha256', SALT).update('ip:' + ip).digest('hex').slice(0, 16);

function parseCookies(h) {
  const o = {};
  String(h || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return o;
}
function hostOf(req) { return String(req.headers['x-forwarded-host'] || req.headers.host || '').split(':')[0].toLowerCase(); }
function ipOf(req) { return String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.socket.remoteAddress || '').split(',')[0].trim(); }

function send(res, code, body, extra) {
  const b = JSON.stringify(body);
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(extra || {}) };
  res.writeHead(code, h);
  res.end(b);
}
function sendSvg(res, svg) {
  res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(svg);
}

const buckets = new Map();
function limited(ip, key, max, winMs = 60_000) {
  const k = key + ':' + ip, t = Date.now();
  let a = buckets.get(k) || [];
  a = a.filter((x) => t - x < winMs);
  if (a.length >= max) { buckets.set(k, a); return true; }
  a.push(t); buckets.set(k, a); return false;
}

function walletOf(req) {
  const ck = parseCookies(req.headers.cookie).zdos_firma;
  if (!ck) return Promise.resolve(null);
  const u = new URL(FIRMA + '/api/firma/session');
  return new Promise((resolve) => {
    const r = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname, method: 'GET', headers: { Host: hostOf(req), Cookie: 'zdos_firma=' + ck }, timeout: 4000 }, (x) => {
      let d = ''; x.on('data', (c) => { d += c; if (d.length > 8000) x.destroy(); });
      x.on('end', () => {
        try {
          const j = JSON.parse(d);
          const w = j && (j.address || j.wallet);
          resolve(w && WALLET_RE.test(w) ? w : null);
        } catch { resolve(null); }
      });
    });
    r.on('error', () => resolve(null));
    r.on('timeout', () => { r.destroy(); resolve(null); });
    r.end();
  });
}

function mintCode(wallet) {
  const row = db.prepare('SELECT code FROM codes WHERE wallet=?').get(wallet);
  if (row) return row.code;
  const created = new Date().toISOString();
  for (let i = 0; i < 32; i++) {
    const h = crypto.createHmac('sha256', SALT).update('code:' + wallet + ':' + i).digest();
    let c = 'VELVET-';
    for (let k = 0; k < 4; k++) c += ALPHA[h[k] % ALPHA.length];
    if (!CODE_RE.test(c)) continue;
    const taken = db.prepare('SELECT 1 FROM codes WHERE code=?').get(c);
    if (taken) continue;
    try {
      db.prepare('INSERT INTO codes(wallet, code, created) VALUES(?,?,?)').run(wallet, c, created);
      return c;
    } catch (e) {
      const again = db.prepare('SELECT code FROM codes WHERE wallet=?').get(wallet);
      if (again) return again.code;
    }
  }
  throw new Error('impossibile emettere codice');
}

function stats(wallet) {
  const day = romeDay(), week = romeWeek(day);
  const code = db.prepare('SELECT code, created FROM codes WHERE wallet=?').get(wallet);
  const invited = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(pts),0) AS pts FROM claims WHERE referrer=?').get(wallet);
  const today = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(pts),0) AS pts FROM claims WHERE referrer=? AND day=?').get(wallet, day);
  const thisWeek = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(pts),0) AS pts FROM claims WHERE referrer=? AND week=?').get(wallet, week);
  const recent = db.prepare('SELECT referred, ts, pts FROM claims WHERE referrer=? ORDER BY ts DESC LIMIT 8').all(wallet)
    .map((r) => ({ wallet: short(r.referred), ts: r.ts, pts: r.pts }));
  const used = db.prepare('SELECT code, referrer, ts, pts FROM claims WHERE referred=?').get(wallet);
  return {
    code: code ? code.code : null,
    invitati: invited.n,
    punti: invited.pts,
    oggi: { invitati: today.n, punti: today.pts, tetto: DAY_CAP },
    settimana: { invitati: thisWeek.n, punti: thisWeek.pts, tetto: WEEK_CAP },
    recenti: recent,
    usato: used ? { codice: used.code, da: short(used.referrer), ts: used.ts, pts: used.pts } : null,
  };
}

function claim(referrerCode, referred, ip) {
  if (!CODE_RE.test(referrerCode)) return { ok: false, code: 400, errore: 'codice non valido' };
  const owner = db.prepare('SELECT wallet FROM codes WHERE code=?').get(referrerCode);
  if (!owner) return { ok: false, code: 404, errore: 'codice sconosciuto' };
  if (owner.wallet === referred) return { ok: false, code: 400, errore: 'non puoi usare il tuo stesso codice', codice: 'auto' };
  const already = db.prepare('SELECT code FROM claims WHERE referred=?').get(referred);
  if (already) return { ok: false, code: 409, errore: 'questo wallet ha già usato un codice', codice: 'già', usato: already.code };
  const day = romeDay(), week = romeWeek(day);
  const nDay = db.prepare('SELECT COUNT(*) AS n FROM claims WHERE referrer=? AND day=?').get(owner.wallet, day).n;
  if (nDay >= DAY_CAP) return { ok: false, code: 429, errore: 'tetto giornaliero dell’invito raggiunto, riprova domani', codice: 'tetto' };
  const nWeek = db.prepare('SELECT COUNT(*) AS n FROM claims WHERE referrer=? AND week=?').get(owner.wallet, week).n;
  if (nWeek >= WEEK_CAP) return { ok: false, code: 429, errore: 'tetto settimanale dell’invito raggiunto', codice: 'tetto' };
  db.prepare('INSERT INTO claims(referred, code, referrer, ts, day, week, pts, iphash) VALUES(?,?,?,?,?,?,?,?)')
    .run(referred, referrerCode, owner.wallet, now(), day, week, PTS, iphash(ip));
  log('claim', { ref: short(owner.wallet), new: short(referred), code: referrerCode, pts: PTS });
  return { ok: true, punti: PTS, tipo: 'punti merito, non token', nota: 'Nessun rendimento e nessuna emissione in corso.' };
}

function readBody(req, max = 4096) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > max) { req.destroy(); reject(new Error('too big')); } });
    req.on('end', () => {
      if (!d) return resolve({});
      try { resolve(JSON.parse(d)); } catch { reject(new Error('json')); }
    });
  });
}

const srv = http.createServer(async (req, res) => {
  try {
    const host = hostOf(req);
    if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
      /* dietro nginx locale è ok: il proto è https */
    }
    if (ALLOWED_HOSTS.size && host && !ALLOWED_HOSTS.has(host) && host !== '127.0.0.1') {
      return send(res, 403, { ok: false, errore: 'dominio non consentito' });
    }
    const u = new URL(req.url, 'http://x');
    let p = u.pathname;
    if (p.startsWith('/api/ov-referral')) p = p.slice('/api/ov-referral'.length) || '/';
    const ip = ipOf(req);

    if (req.method === 'GET' && (p === '/health' || p === '/')) {
      return send(res, 200, { ok: true, servizio: 'ov-referral', versione: 1, puntiPerInvito: PTS, tettoGiorno: DAY_CAP, tettoSettimana: WEEK_CAP, tipo: 'punti merito, non token', emissionsLive: false });
    }

    if (limited(ip, 'all', 90)) return send(res, 429, { ok: false, errore: 'troppe richieste, riprova tra un minuto' });

    if (req.method === 'GET' && p === '/me') {
      const wallet = await walletOf(req);
      if (!wallet) return send(res, 200, { ok: true, accesso: false, puntiPerInvito: PTS, tettoGiorno: DAY_CAP, tettoSettimana: WEEK_CAP, tipo: 'punti merito, non token', emissionsLive: false });
      const code = mintCode(wallet);
      const st = stats(wallet);
      return send(res, 200, { ok: true, accesso: true, wallet: short(wallet), codice: code, link: 'https://ourvelvet.online/invita/?ref=' + code, ...st, puntiPerInvito: PTS, tipo: 'punti merito, non token', emissionsLive: false });
    }

    if (req.method === 'GET' && p === '/qr') {
      const wallet = await walletOf(req);
      if (!wallet) return send(res, 401, { ok: false, errore: 'Accedi con la firma del wallet.', codice: 'login' });
      const code = mintCode(wallet);
      const want = u.searchParams.get('code');
      if (want && want !== code) return send(res, 403, { ok: false, errore: 'puoi scaricare solo il tuo QR' });
      const svg = qrSvg('https://ourvelvet.online/invita/?ref=' + code, { width: 220 });
      return sendSvg(res, svg);
    }

    if (req.method === 'POST' && p === '/claim') {
      if (limited(ip, 'claim', 10)) return send(res, 429, { ok: false, errore: 'troppe richieste, riprova tra un minuto' });
      const wallet = await walletOf(req);
      if (!wallet) return send(res, 401, { ok: false, errore: 'Accedi con la firma del wallet.', codice: 'login' });
      if (limited('w:' + wallet, 'claimw', 8, 3600_000)) return send(res, 429, { ok: false, errore: 'troppi tentativi su questo wallet, riprova più tardi' });
      let body = {};
      try { body = await readBody(req); } catch { return send(res, 400, { ok: false, errore: 'richiesta non valida' }); }
      const code = String(body.code || body.ref || '').trim().toUpperCase();
      const r = claim(code, wallet, ip);
      if (!r.ok) return send(res, r.code, { ok: false, errore: r.errore, codice: r.codice, usato: r.usato || undefined });
      return send(res, 200, { ok: true, accredito: r, ...stats(wallet) });
    }

    return send(res, 404, { ok: false, errore: 'non trovato' });
  } catch (e) {
    log('errore', { err: e.message });
    return send(res, 500, { ok: false, errore: 'errore interno' });
  }
});

srv.listen(PORT, HOST, () => { const a = srv.address(); log('in ascolto', { host: a.address, port: a.port }); });
