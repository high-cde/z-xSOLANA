// Wallet privato ZNOTE/ZPulse (TESTNET) · ZDOS1.3
// Accesso solo con sessione SIWS di zdos-firma e wallet in wallet-allowlist.json.
// I token miner (ueq.client) si ruotano qui: in chiaro una sola volta, sul server solo l'hash SHA-256.
// Nessuna chiave privata, nessun trasferimento, nessun mining sul server.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ALLOW_DEFAULT = 'wallet-allowlist.json';

function loadAllow(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const set = new Set((j.wallets || []).filter((w) => typeof w === 'string').map((w) => w.trim()).filter(Boolean));
  return { set, mtime: fs.statSync(file).mtimeMs };
}

export function setupWallet({ db, CFG, here, send, banner, fmt, utcDay, CAP, q, allow }) {
  const allowFile = process.env.ZNOTE_WALLET_ALLOWLIST || path.join(here, ALLOW_DEFAULT);
  let cache = { set: new Set(), mtime: 0 };
  function allowedSet() {
    try {
      const m = fs.statSync(allowFile).mtimeMs;
      if (m !== cache.mtime) cache = loadAllow(allowFile);
    } catch (e) { console.error('[wallet] allowlist illeggibile'); cache = { set: new Set(), mtime: 0 }; }
    return cache.set;
  }
  function isAllowed(w) { return !!w && allowedSet().has(w); }

  db.exec(`CREATE TABLE IF NOT EXISTS ueq_miner_tokens(
    hash TEXT PRIMARY KEY,
    wallet TEXT NOT NULL,
    created_ts INTEGER NOT NULL,
    revoked_ts INTEGER
  );
  CREATE INDEX IF NOT EXISTS ueq_miner_tokens_wallet ON ueq_miner_tokens(wallet);`);
  try { db.exec("ALTER TABLE shares ADD COLUMN node_id TEXT NOT NULL DEFAULT ''"); } catch { /* colonna già presente */ }

  const t = {
    byHash: db.prepare('SELECT wallet, revoked_ts FROM ueq_miner_tokens WHERE hash=?'),
    active: db.prepare('SELECT created_ts FROM ueq_miner_tokens WHERE wallet=? AND revoked_ts IS NULL ORDER BY created_ts DESC LIMIT 1'),
    revoke: db.prepare('UPDATE ueq_miner_tokens SET revoked_ts=? WHERE wallet=? AND revoked_ts IS NULL'),
    ins: db.prepare('INSERT INTO ueq_miner_tokens(hash,wallet,created_ts) VALUES(?,?,?)'),
    shares: db.prepare('SELECT ts, device, node_id, reward FROM shares WHERE wallet=? ORDER BY id DESC LIMIT 50'),
    nShares: db.prepare('SELECT COUNT(*) c FROM shares WHERE wallet=?'),
    nodi: db.prepare(`SELECT CASE WHEN device IS NULL OR device IN ('','ueq') THEN 'senza etichetta' ELSE device END AS etichetta,
                      COUNT(*) AS shares, MAX(ts) AS ultima
                      FROM shares WHERE wallet=? GROUP BY 1 ORDER BY ultima DESC`),
  };

  const FIRMA = (CFG.ueq && CFG.ueq.firmaUrl) || 'http://127.0.0.1:8905/api/firma/session';
  const FIRMA_HOST = (CFG.ueq && CFG.ueq.firmaHost) || 'x-zdos.it';
  const sess = new Map();

  function hashTok(tok) { return crypto.createHash('sha256').update(tok, 'utf8').digest('hex'); }

  function resolveMinerToken(tok) {
    if (typeof tok !== 'string' || !tok.startsWith('znt1_') || tok.length < 20 || tok.length > 200) return null;
    const row = t.byHash.get(hashTok(tok));
    if (!row || row.revoked_ts) return null;
    return row.wallet;
  }

  async function sessionWallet(req) {
    const a = String(req.headers.authorization || '');
    if (!a.startsWith('Bearer ')) return null;
    const tok = a.slice(7).trim();
    if (tok.length < 20 || tok.length > 2048) return null;
    if (tok.startsWith('znt1_')) return null; // le API /wallet/* vogliono la sessione SIWS, non il token miner
    const c = sess.get(tok); if (c && c.until > Date.now()) return c.wallet;
    try {
      const r = await fetch(FIRMA, { headers: { authorization: 'Bearer ' + tok, host: FIRMA_HOST, 'x-forwarded-host': FIRMA_HOST }, signal: AbortSignal.timeout(3000) });
      const j = await r.json();
      if (j && j.autenticato === true && typeof j.address === 'string') {
        sess.set(tok, { wallet: j.address, until: Math.min(Date.now() + 60_000, Date.parse(j.expiresAt) || 0) });
        if (sess.size > 2000) sess.clear();
        return j.address;
      }
    } catch (e) { console.error('[wallet] firma non raggiungibile:', e.message); }
    return null;
  }

  const avviso = 'TESTNET, saldi di prova senza valore';
  const comando = 'python3 -m ueq.client --token-file ~/.znote-token --own-hardware';

  async function gate(req, res, ip) {
    if (!allow('wal|' + ip, 10, 30)) { send(res, 429, { error: 'troppe richieste' }); return null; }
    const wallet = await sessionWallet(req);
    if (!wallet) { send(res, 401, { error: 'serve la sessione firma (Authorization: Bearer <token di /api/firma/verify>)' }); return null; }
    if (!isAllowed(wallet)) { send(res, 403, { error: 'vietato', avviso: 'Questo wallet non è autorizzato a questo wallet privato.' }); return null; }
    return wallet;
  }

  async function handle(req, res, p, ip) {
    const wallet = await gate(req, res, ip);
    if (!wallet) return true;
    if (req.method === 'GET' && (p === '/wallet' || p === '/wallet/me')) {
      const day = utcDay();
      const d = q.day.get(wallet, day);
      const tok = t.active.get(wallet);
      send(res, 200, {
        ...banner,
        avviso,
        wallet,
        balance: fmt(q.bal.get(wallet)?.micro || 0),
        earnedToday: fmt(d?.micro || 0),
        dailyCap: fmt(CAP),
        sharesToday: d?.shares || 0,
        sharesTotal: t.nShares.get(wallet).c,
        shares: t.shares.all(wallet).map((s) => ({
          ts: s.ts,
          node_id: s.node_id || '',
          nodo: (!s.device || s.device === 'ueq') ? 'senza etichetta' : s.device,
          reward: fmt(s.reward),
        })),
        nodi: t.nodi.all(wallet).map((n) => ({ etichetta: n.etichetta, shares: n.shares, ultima: n.ultima })),
        tokenMiner: tok ? { presente: true, creatoIl: tok.created_ts } : { presente: false },
        comando,
      });
      return true;
    }
    if (req.method === 'POST' && p === '/wallet/token') {
      const raw = crypto.randomBytes(32).toString('hex');
      const token = 'znt1_' + raw;
      const now = Date.now();
      db.exec('BEGIN');
      try {
        t.revoke.run(now, wallet);
        t.ins.run(hashTok(token), wallet, now);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      // Il token in chiaro va solo in questa risposta, mai nei log.
      send(res, 200, {
        ...banner,
        avviso,
        wallet,
        token,
        mostratoUnaVolta: true,
        comando,
        istruzioni: 'Salvalo sul tuo computer (mai sul server). Lo mostriamo una sola volta: se lo perdi, generane uno nuovo. I token precedenti smettono di funzionare.',
        esempio: `echo 'IL_TOKEN' > ~/.znote-token\n${comando}`,
      });
      return true;
    }
    send(res, 404, { error: 'non trovato' });
    return true;
  }

  return { handle, resolveMinerToken, isAllowed };
}
