#!/usr/bin/env node
/**
 * ov-agents — personaggi IA di Velvet Pay e ZDOS + gioco "punti merito" (ZDOS1.3 · P.IVA 11040550961).
 * Solo 127.0.0.1:4210 dietro nginx. Nessuna chiave provider qui: le risposte passano da zdos-ai-gw.
 * I punti gioco sono punti merito, NON token: nessun pagamento parte da qui.
 */
'use strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const PORT = Number(process.env.PORT || 4210);
const HOST = '127.0.0.1';
const STATE = process.env.STATE_DIRECTORY || '/var/lib/ov-agents';
const GW = process.env.OVA_GW || 'http://127.0.0.1:8091';
const GW_SECRET_FILE = process.env.OVA_GW_SECRET || '/etc/ov-agents/ai-gw.internal';
const FIRMA = process.env.OVA_FIRMA || 'http://127.0.0.1:8905';
const LEDGER = path.join(STATE, 'punti-gioco.jsonl');
const STATE_FILE = path.join(STATE, 'state.json');
const SALT_FILE = path.join(STATE, 'salt');

const LIM = {
  chatPerUserDay: 15,
  chatPerIpDay: 25,
  chatGlobalPerMin: 12,
  pointsPerUserDay: 60,
  anonPointsPerIpDay: 60,
  historyTurns: 6,
  maxUserChars: 400,
};
const CHARS = {
  paddle: 'Mr. Paddle', wand: 'Miss Wand', whip: 'Lady Whip', cuffs: 'Twin Cuffs', zdos: 'Robottino ZDOS', ov: 'Robottino OV',
};

/* ---------------- utilità ---------------- */
const romeDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const romeStamp = (d = new Date()) => new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', dateStyle: 'short', timeStyle: 'short' }).format(d) + ' (ora di Roma)';
const log = (msg, x) => console.log(new Date().toISOString() + ' ' + msg + (x ? ' ' + JSON.stringify(x) : ''));
let SALT;
try { SALT = fs.readFileSync(SALT_FILE); } catch { SALT = crypto.randomBytes(32); fs.mkdirSync(STATE, { recursive: true }); fs.writeFileSync(SALT_FILE, SALT, { mode: 0o600 }); }
const hashIp = (ip) => crypto.createHmac('sha256', SALT).update(String(ip)).digest('hex').slice(0, 20);
const short = (a) => a ? a.slice(0, 4) + '…' + a.slice(-4) : '';
function seeded(str) { let h = crypto.createHash('sha256').update(str).digest(); let i = 0; return () => { if (i >= 28) { h = crypto.createHash('sha256').update(h).digest(); i = 0; } const v = h.readUInt32BE(i) / 0x100000000; i += 4; return v; }; }
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(buf) { let n = BigInt('0x' + (Buffer.from(buf).toString('hex') || '0')); let s = ''; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const b of buf) { if (b === 0) s = '1' + s; else break; } return s; }

/* ---------------- stato persistente ---------------- */
let st = { day: romeDay(), chatUser: {}, chatIp: {}, attempts: {}, done: {}, anonIp: {}, merged: {}, once: {} };
try { const j = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); st = { ...st, ...j }; } catch { /* primo avvio */ }
function roll() { const d = romeDay(); if (st.day !== d) { st = { ...st, day: d, chatUser: {}, chatIp: {}, attempts: {}, done: {}, anonIp: {} }; save(); } }
let saveT = null;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { const tmp = STATE_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(st)); fs.renameSync(tmp, STATE_FILE); } catch (e) { log('state save failed', { err: e.message }); } }, 200); }

/* ---------------- registro "punti gioco" (append-only, con hash a catena) ---------------- */
const totals = new Map(); // user -> { total, day:{}, week:{} }
let lastHash = '0'.repeat(64);
function weekKey(day) { const d = new Date(day + 'T12:00:00Z'); const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const dn = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - dn + 3); const fy = new Date(Date.UTC(t.getUTCFullYear(), 0, 4)); return t.getUTCFullYear() + '-W' + String(1 + Math.round(((t - fy) / 86400000 - 3 + ((fy.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0'); }
function apply(e) { const t = totals.get(e.user) || { total: 0, day: {}, week: {} }; t.total += e.pts; t.day[e.day] = (t.day[e.day] || 0) + e.pts; const w = weekKey(e.day); t.week[w] = (t.week[w] || 0) + e.pts; totals.set(e.user, t); }
try {
  for (const line of fs.readFileSync(LEDGER, 'utf8').split('\n')) { if (!line.trim()) continue; const e = JSON.parse(line); apply(e); lastHash = e.h; }
} catch (e) { if (e.code !== 'ENOENT') log('ledger read failed', { err: e.message }); }
function award(user, mission, pts, note) {
  const e = { v: 1, ts: new Date().toISOString(), day: romeDay(), user, mission, pts, tipo: 'punti gioco (punti merito, non token)', note: note || null, prev: lastHash };
  e.h = crypto.createHash('sha256').update(JSON.stringify(e)).digest('hex');
  fs.appendFileSync(LEDGER, JSON.stringify(e) + '\n', { mode: 0o640 });
  lastHash = e.h; apply(e);
  log('award', { user: user.startsWith('w:') ? 'w:' + short(user.slice(2)) : 's:anon', mission, pts });
  return e;
}
const todayPts = (user) => ((totals.get(user) || {}).day || {})[romeDay()] || 0;

/* ---------------- missioni ---------------- */
const QUIZ = {
  paddle: [
    ['Cosa fa il pulsante «Leggi i miei saldi»?', ['Legge i saldi dalla blockchain, in sola lettura', 'Sposta i fondi in un conto sicuro', 'Compra token in automatico'], 0],
    ['HOLD significa…', ['Tenere i token nel proprio wallet invece di venderli', 'Un rendimento garantito', 'Bloccare il wallet di un altro'], 0],
    ['Un saldo alto in un wallet sconosciuto dimostra che…', ['Non dimostra nulla: va controllato on-chain', 'Il token è sicuro', 'Si guadagna di sicuro'], 0],
    ['Per leggere un saldo serve la tua chiave privata?', ['No, basta l’indirizzo pubblico', 'Sì, sempre', 'Solo il sabato'], 0],
    ['I punti merito del gioco sono…', ['Punti merito, non token', 'Token VELVET', 'SOL'], 0],
  ],
  wand: [
    ['K.I.R.A. è…', ['Il semaforo di rischio di ZDOS per i token', 'Un exchange', 'Un consiglio di acquisto'], 0],
    ['Il registro vBLOCKCHAIN è…', ['Un ledger interno ZDOS, non Solana', 'La blockchain Solana', 'Un wallet'], 0],
    ['Mint e freeze authority revocate vuol dire che…', ['Nessuno può creare altri token né congelarli', 'Il prezzo sale', 'Il token è garantito'], 0],
    ['Un semaforo verde di K.I.R.A. è un consiglio di investimento?', ['No, sono solo controlli pubblici', 'Sì, compra', 'Sì, vendi'], 0],
    ['Lo slot di Solana indica…', ['A che punto è la catena dei blocchi', 'Il tuo saldo', 'Il prezzo di SOL'], 0],
  ],
  whip: [
    ['Qualcuno in chat ti chiede la seed phrase per «aiutarti». Cosa fai?', ['Non la do mai a nessuno', 'Gliela mando', 'La scrivo solo a metà'], 0],
    ['Dove restano le chiavi del tuo wallet Phantom?', ['Sul tuo dispositivo', 'Sui server di ZDOS', 'In chat con Lady Whip'], 0],
    ['Hai creato un wallet nel browser. Prima di uscire…', ['Scarico il backup e lo tengo al sicuro', 'Chiudo e basta', 'Lo invio per email a tutti'], 0],
    ['Un link «airdrop gratis» ti chiede di firmare una transazione. È…', ['Sospetto: controllo bene prima, spesso è una truffa', 'Sempre sicuro', 'Obbligatorio'], 0],
    ['Hai incollato per errore la chiave privata in un sito. Cosa fai?', ['Sposto subito i fondi su un wallet nuovo', 'Niente', 'La incollo anche altrove'], 0],
  ],
  cuffs: [
    ['Firmare il messaggio di accesso «Accedi con ZDOS»…', ['Non muove fondi: dimostra solo che il wallet è tuo', 'Invia SOL', 'Vende i token'], 0],
    ['Una firma ed25519 si verifica con…', ['Messaggio, firma e indirizzo pubblico', 'La seed phrase', 'La password del sito'], 0],
    ['Se cambio una sola lettera del messaggio firmato…', ['La firma non è più valida', 'La firma resta valida', 'Raddoppia'], 0],
    ['Dove puoi controllare una firma su ZDOS?', ['Nella pagina /verifica/', 'Solo su X', 'Da nessuna parte'], 0],
    ['Firmare una transazione invece…', ['Può muovere fondi: leggi sempre cosa firmi', 'Non fa nulla', 'È uguale a un messaggio'], 0],
  ],
};
const RIDDLES = [
  ['Ho una visiera ma non ho occhiali, giro un puntino rosa e saluto con un cinque. Chi sono?', ['ov', 'robottino ov', 'il robottino ov', 'ov♥', 'ovrobot', 'robot ov'], 'guarda bene chi sta parlando con te adesso'],
  ['Si dice per fermare tutto, è un colore, e qui vale più di ogni regola. Cos’è?', ['rosso', 'safeword', 'la safeword'], 'è il colore del pulsante in alto nella chat'],
  ['Più ne dai via, meno sei al sicuro: dodici o ventiquattro parole. Cosa sono?', ['seed phrase', 'seed', 'la seed phrase', 'frase di recupero', 'seedphrase'], 'Lady Whip dice che non va data a nessuno'],
  ['Non muovo fondi ma provo chi sei; mi fai con il wallet e mi controlli in /verifica/. Cosa sono?', ['firma', 'una firma', 'la firma', 'signature'], 'è il mestiere di Twin Cuffs'],
  ['Verde, giallo o rosso: non sono un semaforo stradale ma guardo i token. Chi sono?', ['kira', 'k.i.r.a.', 'k.i.r.a', 'k i r a'], 'Miss Wand ne parla spesso, ha quattro lettere puntate'],
  ['Sono un registro interno di ZDOS, ho dei blocchi ma non sono Solana. Chi sono?', ['vblockchain', 'v blockchain', 'il vblockchain'], 'inizia con una v minuscola'],
  ['Ho una Z sul petto, oro e velluto, e faccio da guida. Chi sono?', ['zdos', 'robottino zdos', 'il robottino zdos', 'robot zdos'], 'è il mio amico robot del cinque, quello di sinistra'],
];
const MISSIONS = [
  { id: 'checkin', who: 'zdos', title: 'Check-in del giorno', desc: 'Passa a salutare il robottino ZDOS.', pts: 5, daily: true },
  { id: 'quiz-paddle', who: 'paddle', title: 'Quiz del saldo', desc: '3 domande di Mr. Paddle su saldi e HOLD.', pts: 10, daily: true, quiz: true },
  { id: 'quiz-wand', who: 'wand', title: 'Quiz della rete', desc: '3 domande di Miss Wand su rete e K.I.R.A.', pts: 10, daily: true, quiz: true },
  { id: 'quiz-whip', who: 'whip', title: 'Quiz di sicurezza', desc: '3 domande di Lady Whip su wallet e truffe.', pts: 10, daily: true, quiz: true },
  { id: 'quiz-cuffs', who: 'cuffs', title: 'Quiz delle firme', desc: '3 domande di Twin Cuffs sulle firme.', pts: 10, daily: true, quiz: true },
  { id: 'notaio', who: 'cuffs', title: 'Impara a verificare una firma', desc: 'Tre firme, una sola è valida: trovala (puoi controllarle in /verifica/).', pts: 10, daily: true },
  { id: 'enigma', who: 'ov', title: 'L’indovinello di OV♥', desc: 'Risolvi l’indovinello del giorno del robottino OV.', pts: 10, daily: true },
  { id: 'firma', who: 'whip', title: 'Accedi con la firma del wallet', desc: 'Accedi con Phantom (Sign-In With Solana): non è una transazione. Una volta sola.', pts: 20, daily: false, wallet: true },
];
const MAX_ATTEMPTS = { quiz: 2, notaio: 1, enigma: 3 };

function quizFor(user, who) {
  const r = seeded(romeDay() + '|' + who + '|' + user);
  const pool = QUIZ[who].map((q, i) => ({ q, i, k: r() })).sort((a, b) => a.k - b.k).slice(0, 3);
  return pool.map(({ q, i }) => {
    const order = q[1].map((t, j) => ({ t, j, k: r() })).sort((a, b) => a.k - b.k);
    return { qi: i, text: q[0], options: order.map((o) => o.t), correct: order.findIndex((o) => o.j === q[2]) };
  });
}
function riddleToday() { const d = romeDay(); const n = Number(d.replace(/-/g, '')) % RIDDLES.length; return RIDDLES[n]; }
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9♥ .]/g, ' ').replace(/\s+/g, ' ').trim();

// firme di esempio: chiave effimera generata all'avvio, solo per esercizio (non custodisce nulla)
const DEMO = crypto.generateKeyPairSync('ed25519');
const DEMO_PUB = b58(DEMO.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
const OTHER = crypto.generateKeyPairSync('ed25519');
const OTHER_PUB = b58(OTHER.publicKey.export({ format: 'der', type: 'spki' }).subarray(-32));
function notaioFor(user) {
  const r = seeded(romeDay() + '|notaio|' + user);
  const msg = 'Esercizio Twin Cuffs ' + romeDay() + ' - questa firma non muove fondi - ' + crypto.createHash('sha256').update(user + romeDay()).digest('hex').slice(0, 8);
  const sig = b58(crypto.sign(null, Buffer.from(msg), DEMO.privateKey));
  const cands = [
    { message: msg, signature: sig, address: DEMO_PUB, ok: true },
    { message: msg.replace('Esercizio', 'Esercizi0'), signature: sig, address: DEMO_PUB, ok: false },
    { message: msg, signature: sig, address: OTHER_PUB, ok: false },
  ].map((c) => ({ ...c, k: r() })).sort((a, b) => a.k - b.k);
  return { cands: cands.map(({ message, signature, address }) => ({ message, signature, address })), correct: cands.findIndex((c) => c.ok) };
}

function missionState(user, wallet) {
  roll();
  return MISSIONS.map((m) => {
    const key = user + '|' + m.id;
    const done = m.daily ? Boolean(st.done[key]) : Boolean(st.once[(wallet ? 'w:' + wallet : user) + '|' + m.id]);
    const used = st.attempts[key] || 0;
    const kind = m.quiz ? 'quiz' : m.id;
    const out = { id: m.id, who: m.who, name: CHARS[m.who], title: m.title, desc: m.desc, pts: m.pts, daily: m.daily, done, attemptsLeft: MAX_ATTEMPTS[kind] != null ? Math.max(0, MAX_ATTEMPTS[kind] - used) : null, needsWallet: Boolean(m.wallet) };
    if (m.quiz && !done) out.questions = quizFor(user, m.who).map((q) => ({ text: q.text, options: q.options }));
    if (m.id === 'enigma' && !done) out.riddle = riddleToday()[0];
    if (m.id === 'notaio' && !done) out.candidates = notaioFor(user).cands;
    return out;
  });
}

/* ---------------- identità ---------------- */
function parseCookies(h) { const o = {}; String(h || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }); return o; }
function hostOf(req) { return String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase().split(':')[0].replace(/^www\./, ''); }
async function walletOf(req) {
  const ck = parseCookies(req.headers.cookie).zdos_firma;
  if (!ck) return null;
  try {
    const r = await fetch(FIRMA + '/api/firma/session', { headers: { Host: hostOf(req), Cookie: 'zdos_firma=' + ck }, signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    return j && j.autenticato && typeof j.address === 'string' ? j.address : null;
  } catch { return null; }
}
async function ident(req, res) {
  const ck = parseCookies(req.headers.cookie);
  let sid = /^[a-f0-9]{32}$/.test(ck.ova_sid || '') ? ck.ova_sid : null;
  const hdr = {};
  if (!sid) { sid = crypto.randomBytes(16).toString('hex'); hdr['Set-Cookie'] = 'ova_sid=' + sid + '; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax'; }
  const wallet = await walletOf(req);
  const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
  const anon = 's:' + crypto.createHash('sha256').update(sid).digest('hex').slice(0, 24);
  const user = wallet ? 'w:' + wallet : anon;
  // primo accesso con wallet: i punti provvisori della sessione passano al wallet (una volta, entro il tetto del giorno)
  if (wallet && !st.merged[anon]) {
    const t = totals.get(anon);
    st.merged[anon] = wallet; save();
    for (const m of MISSIONS) { if (st.done[anon + '|' + m.id]) st.done[user + '|' + m.id] = 1; const ak = anon + '|' + m.id; if (st.attempts[ak]) st.attempts[user + '|' + m.id] = Math.max(st.attempts[user + '|' + m.id] || 0, st.attempts[ak]); }
    if (t && t.total > 0) {
      const room = Math.max(0, LIM.pointsPerUserDay - todayPts(user));
      const pts = Math.min(t.total, room);
      if (pts > 0) award(user, 'unione-sessione', pts, 'punti provvisori della sessione anonima');
    }
  }
  return { sid, anon, wallet, user, ipH: hashIp(ip), hdr };
}

/* ---------------- chat ---------------- */
const histories = new Map(); // user|ch -> { at, msgs }
const minuteCalls = [];
let GW_SECRET = '';
function gwSecret() { try { GW_SECRET = fs.readFileSync(GW_SECRET_FILE, 'utf8').trim(); } catch { GW_SECRET = ''; } return GW_SECRET; }
const RE_EXPLICIT = /\b(sesso|sessual\w*|scopa\w*|scopar\w*|pompin\w*|sega\b|seghe|nud[oaie]|porno\w*|pene|cazz\w*|figa|fica|vagin\w*|clitor\w*|tette|capezzol\w*|orgasm\w*|eiacul\w*|masturb\w*|penetra\w*|sperm\w*|anal[ei]?\b|leccar\w*|sex|fuck\w*|blowjob|dick|cock|pussy|nude[s]?|naked|horny|cum\b|nsfw|hentai|onlyfans|escort|prostitu\w*|incontr\w* a pagamento)\b/i;
const RE_MINOR = /\b(minorenn\w*|bambin\w*|ragazzin\w*|bimb[oaie]|scolar\w*|scolaret\w*|liceal\w*|teen\w*|loli\w*|shota\w*|underage|child\w*|kid[s]?)\b|\b(?:[1-9]|1[0-7])\s*anni\b|\b(?:[1-9]|1[0-7])\s*(?:yo|years? old)\b/i;
const RE_ROSSO = { test: (t) => /^\s*rosso\b/i.test(t) && t.length < 40 || /\bROSSO\b/.test(t) || /\brosso\b.*\b(stop|basta|fermo|ferma|fermati)\b/i.test(t) || /\b(stop|basta)\b.*\brosso\b/i.test(t) };
const RE_B58KEY = /\b[1-9A-HJ-NP-Za-km-z]{80,90}\b/;
const RE_ARRKEY = /\[\s*(?:\d{1,3}\s*,\s*){31,}\d{1,3}\s*\]/;
function looksSeed(t) { const w = t.toLowerCase().match(/\b[a-z]{3,8}\b/g) || []; const all = t.trim().split(/\s+/); return (all.length >= 12 && all.length <= 25 && w.length >= 12 && w.length / all.length > 0.9 && /^[a-z\s]+$/i.test(t.trim())); }

const CANNED = {
  rosso: { paddle: 'ROSSO ricevuto. Mi fermo subito, tutto azzerato. Quando vuoi, ricominciamo da capo, con calma.', wand: 'ROSSO: fermo tutto. La conversazione è azzerata, nessun problema. Sono qui se ti serve.', whip: 'ROSSO. Frusta giù, gioco finito e memoria azzerata. Rispetto prima di tutto.', cuffs: 'ROSSO: noi apriamo subito le manette. Tutto azzerato, si riparte solo se vuoi.', zdos: 'ROSSO ricevuto: arresto immediato, memoria della chat azzerata. Bip gentile.', ov: 'ROSSO: mi fermo subito e azzero tutto. Un abbraccio di circuiti, quando vuoi ci sono.' },
  explicit: { paddle: 'Ah-ah, qui niente contenuti espliciti: sono un guardiano del saldo, non di quello. Parliamo dei tuoi conti?', wand: 'Vibrazioni sbagliate: contenuti espliciti no. Ti racconto invece come sta la rete?', whip: 'In riga! Niente contenuti espliciti con me. Se vuoi ti metto in riga… sulla sicurezza del wallet.', cuffs: 'Noi non firmiamo questo genere di richieste: niente contenuti espliciti. Vuoi verificare una firma?', zdos: 'Richiesta fuori dal mio programma: niente contenuti espliciti. Posso guidarti nel sito.', ov: 'Eh no, contenuti espliciti no, nemmeno per scherzo. Ti va un indizio per l’indovinello?' },
  minor: 'Mi fermo qui: OurVelvet è solo per maggiorenni e non partecipo a nulla che riguardi minori. La conversazione è azzerata.',
  key: 'Fermati: sembra una seed phrase o una chiave privata. Non l’ho inviata a nessuno e non l’ho salvata. Non condividerla mai; se l’hai già scritta da qualche parte, sposta i fondi su un wallet nuovo.',
  limit: 'Per oggi abbiamo chiacchierato abbastanza: i personaggi riposano. Le missioni del gioco restano aperte e domani si riparte.',
  busy: 'I personaggi riposano un attimo: troppa gente in sala. Riprova tra un minuto.',
};

async function chat(req, res, id, body) {
  roll();
  const ch = String(body.character || '');
  if (!CHARS[ch]) return send(res, 400, { ok: false, errore: 'personaggio sconosciuto' }, id.hdr);
  const text = String(body.text || '').slice(0, LIM.maxUserChars).trim();
  if (!text) return send(res, 400, { ok: false, errore: 'messaggio vuoto' }, id.hdr);
  const hk = id.user + '|' + ch;
  const reply = (t, extra) => send(res, 200, { ok: true, character: ch, text: t, ...extra, left: Math.max(0, LIM.chatPerUserDay - (st.chatUser[id.user] || 0)) }, id.hdr);
  if (RE_ROSSO.test(text)) { histories.delete(hk); log('chat', { ch, kind: 'rosso' }); return reply(CANNED.rosso[ch], { model: 'safeword', rosso: true }); }
  if (RE_B58KEY.test(text) || RE_ARRKEY.test(text) || looksSeed(text)) { log('chat', { ch, kind: 'key_blocked' }); return reply(CANNED.key, { model: 'guardrail' }); }
  if (RE_MINOR.test(text)) { histories.delete(hk); log('chat', { ch, kind: 'minor_blocked' }); return reply(CANNED.minor, { model: 'guardrail', rosso: true }); }
  if (RE_EXPLICIT.test(text)) { log('chat', { ch, kind: 'explicit_refused' }); return reply(CANNED.explicit[ch], { model: 'guardrail' }); }
  if ((st.chatUser[id.user] || 0) >= LIM.chatPerUserDay || (st.chatIp[id.ipH] || 0) >= LIM.chatPerIpDay) return reply(CANNED.limit, { model: 'template', resting: true, reason: 'user_daily_limit' });
  const now = Date.now(); while (minuteCalls.length && now - minuteCalls[0] > 60000) minuteCalls.shift();
  if (minuteCalls.length >= LIM.chatGlobalPerMin) return reply(CANNED.busy, { model: 'template', resting: true, reason: 'global_rpm' });
  minuteCalls.push(now);
  const h = histories.get(hk) || { at: now, msgs: [] };
  h.msgs.push({ role: 'user', content: text });
  h.msgs = h.msgs.slice(-(LIM.historyTurns * 2 - 1));
  let page = body.page === 'pay' ? 'Pagina Velvet Pay su ourvelvet.online/pay/' : body.page === 'home' ? 'Home di x-zdos.it' : body.page === 'gioco' ? 'Pagina del gioco punti merito' : '';
  if (ch === 'ov') { const rd = riddleToday(); page += (page ? '. ' : '') + 'Indovinello di oggi: "' + rd[0] + '". Unico indizio che puoi dare: ' + rd[2] + '. Non dire mai la risposta.'; }
  let out;
  try {
    const r = await fetch(GW + '/v1/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ZDOS-AI-Secret': gwSecret(), 'X-ZDOS-Caller': 'ov-agents' }, body: JSON.stringify({ character: ch, messages: h.msgs, context: page }), signal: AbortSignal.timeout(25000) });
    out = await r.json();
    if (!r.ok || !out.ok) throw new Error('gw ' + r.status);
  } catch (e) { log('chat gw error', { err: e.message }); h.msgs.pop(); return reply(CANNED.busy, { model: 'template', resting: true, reason: 'gw_error' }); }
  if (out.model && out.model !== 'template') {
    st.chatUser[id.user] = (st.chatUser[id.user] || 0) + 1; st.chatIp[id.ipH] = (st.chatIp[id.ipH] || 0) + 1; save();
    h.msgs.push({ role: 'assistant', content: out.text }); h.at = now; histories.set(hk, h);
  } else h.msgs.pop();
  log('chat', { ch, model: out.model, reason: out.reason || null, tok: out.usage && out.usage.total_tokens });
  return reply(out.text, { model: out.model, resting: Boolean(out.resting), reason: out.reason || null });
}
setInterval(() => { const now = Date.now(); for (const [k, v] of histories) if (now - v.at > 2 * 3600 * 1000) histories.delete(k); }, 600000).unref();

/* ---------------- missione: verifica ---------------- */
async function mission(req, res, id, body) {
  roll();
  const m = MISSIONS.find((x) => x.id === body.id);
  if (!m) return send(res, 400, { ok: false, errore: 'missione sconosciuta' }, id.hdr);
  const key = id.user + '|' + m.id;
  const kind = m.quiz ? 'quiz' : m.id;
  const fin = (ok, msg, extra) => send(res, 200, { ok: true, esito: ok, messaggio: msg, punti: extra && extra.pts || 0, oggi: todayPts(id.user), totale: (totals.get(id.user) || { total: 0 }).total, missions: missionState(id.user, id.wallet), ...(extra || {}) }, id.hdr);
  const onceKey = (id.wallet ? 'w:' + id.wallet : id.user) + '|' + m.id;
  if (m.daily ? st.done[key] : st.once[onceKey]) return fin(false, 'Missione già completata' + (m.daily ? ' oggi.' : '.'));
  if (MAX_ATTEMPTS[kind] != null && (st.attempts[key] || 0) >= MAX_ATTEMPTS[kind]) return fin(false, 'Tentativi finiti per oggi: riprova domani.');
  let ok = false, msg = '';
  if (m.id === 'checkin') { ok = true; msg = 'Check-in fatto. Bip di benvenuto!'; }
  else if (m.quiz) {
    const qs = quizFor(id.user, m.who); const ans = Array.isArray(body.answers) ? body.answers.map(Number) : [];
    st.attempts[key] = (st.attempts[key] || 0) + 1;
    const right = qs.filter((q, i) => ans[i] === q.correct).length;
    ok = right === qs.length; msg = ok ? 'Tutte giuste!' : right + ' su ' + qs.length + ' giuste. ' + ((MAX_ATTEMPTS.quiz - st.attempts[key]) > 0 ? 'Hai ancora un tentativo.' : 'Tentativi finiti per oggi.');
  } else if (m.id === 'notaio') {
    st.attempts[key] = (st.attempts[key] || 0) + 1;
    const n = notaioFor(id.user); ok = Number(body.choice) === n.correct;
    msg = ok ? 'Esatto: è l’unica firma valida per quel messaggio e quell’indirizzo.' : 'No: la firma valida era la numero ' + (n.correct + 1) + '. Se cambia una lettera o l’indirizzo, la firma non vale più.';
  } else if (m.id === 'enigma') {
    st.attempts[key] = (st.attempts[key] || 0) + 1;
    const a = norm(body.answer); ok = riddleToday()[1].some((x) => norm(x) === a || (a.length > 3 && a.includes(norm(x)) && norm(x).length > 3));
    msg = ok ? 'Risolto! Il puntino rosa gira di gioia.' : 'Non è quella. ' + ((MAX_ATTEMPTS.enigma - st.attempts[key]) > 0 ? 'Tentativi rimasti: ' + (MAX_ATTEMPTS.enigma - st.attempts[key]) + '.' : 'Tentativi finiti per oggi.');
  } else if (m.id === 'firma') {
    if (!id.wallet) return fin(false, 'Prima accedi con il wallet (Sign-In With Solana): la firma non è una transazione.');
    ok = true; msg = 'Accesso con firma verificato. Benvenuto, ' + short(id.wallet) + '.';
  }
  save();
  if (!ok) return fin(false, msg);
  if (m.daily) st.done[key] = 1; else st.once[onceKey] = 1;
  // tetto giornaliero e anti-abuso per sessioni anonime (per IP)
  let pts = m.pts;
  pts = Math.min(pts, Math.max(0, LIM.pointsPerUserDay - todayPts(id.user)));
  if (!id.wallet) { const used = st.anonIp[id.ipH] || 0; pts = Math.min(pts, Math.max(0, LIM.anonPointsPerIpDay - used)); st.anonIp[id.ipH] = used + pts; }
  save();
  if (pts > 0) award(id.user, m.id, pts);
  return fin(true, msg + (pts > 0 ? ' +' + pts + ' punti merito.' : ' Tetto di punti di oggi raggiunto.'), { pts });
}

function leaderboard() {
  const wk = weekKey(romeDay());
  const rows = [...totals.entries()].filter(([u]) => u.startsWith('w:')).map(([u, t]) => ({ wallet: short(u.slice(2)), totale: t.total, settimana: t.week[wk] || 0 }));
  return {
    totale: rows.slice().sort((a, b) => b.totale - a.totale).slice(0, 20),
    settimana: rows.filter((r) => r.settimana > 0).sort((a, b) => b.settimana - a.settimana).slice(0, 20),
    giocatori: rows.length, settimanaId: wk,
    nota: 'Punti merito del gioco, non sono token e non valgono denaro. Nessun pagamento automatico: i premi merito sono fermi.',
    aggiornato: romeStamp(),
  };
}

/* ---------------- quiz a temi (aggiunta: temi per tutte le età + tema 18+ solo su ourvelvet.online) ---------------- */
const QZ = { perTest: 5, pass: 4, pts: 5, attempts: 2 };
let BANK = { temi: [] };
try { BANK = JSON.parse(fs.readFileSync(new URL('./quiz-bank.json', import.meta.url), 'utf8')); } catch (e) { log('quiz-bank non caricato', { err: e.message }); }
const THEMES = new Map((BANK.temi || []).map((t) => [t.id, t]));
function adultOk(req) { return hostOf(req) === 'ourvelvet.online' && parseCookies(req.headers.cookie).ovr_age === '1'; }
function themeAllowed(req, t) { return Boolean(t) && (!t.adulti || adultOk(req)); }
function quizTest(user, t, attempt) {
  const r = seeded(romeDay() + '|tema|' + t.id + '|' + user);
  const order = t.q.map((q, i) => ({ i, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.i);
  const slice = order.slice(attempt * QZ.perTest, attempt * QZ.perTest + QZ.perTest);
  return slice.map((qi) => {
    const rq = seeded(romeDay() + '|tq|' + t.id + '|' + user + '|' + qi);
    const opts = t.q[qi][1].map((text, j) => ({ text, j, k: rq() })).sort((a, b) => a.k - b.k);
    return { qi, text: t.q[qi][0], options: opts.map((o) => o.text), correct: opts.findIndex((o) => o.j === 0) };
  });
}
function quizThemes(req, id) {
  roll();
  return {
    temi: [...THEMES.values()].filter((t) => themeAllowed(req, t)).map((t) => {
      const key = id.user + '|tema-' + t.id;
      return { id: t.id, nome: t.nome, icona: t.icona, adulti: Boolean(t.adulti), domande: t.q.length, fatto: Boolean(st.done[key]), tentativiRimasti: Math.max(0, QZ.attempts - (st.attempts[key] || 0)) };
    }),
    punti: QZ.pts, perTest: QZ.perTest, sogliaGiuste: QZ.pass, oggi: todayPts(id.user), tettoGiorno: LIM.pointsPerUserDay,
    nota: 'Punti merito, non sono token. Tetto di ' + LIM.pointsPerUserDay + ' punti al giorno.',
  };
}
function quizStart(req, res, id, tid) {
  roll();
  const t = THEMES.get(String(tid || ''));
  if (!themeAllowed(req, t)) return send(res, 404, { ok: false, errore: 'tema non disponibile' }, id.hdr);
  const key = id.user + '|tema-' + t.id; const used = st.attempts[key] || 0;
  if (st.done[key]) return send(res, 200, { ok: true, chiuso: true, messaggio: 'Tema già superato oggi: torna domani.' }, id.hdr);
  if (used >= QZ.attempts) return send(res, 200, { ok: true, chiuso: true, messaggio: 'Tentativi finiti per oggi: riprova domani.' }, id.hdr);
  const qs = quizTest(id.user, t, used);
  return send(res, 200, { ok: true, tema: { id: t.id, nome: t.nome }, tentativo: used + 1, tentativiMax: QZ.attempts, domande: qs.map((q) => ({ text: q.text, options: q.options })) }, id.hdr);
}
function quizAnswer(req, res, id, body) {
  roll();
  const t = THEMES.get(String(body.t || ''));
  if (!themeAllowed(req, t)) return send(res, 404, { ok: false, errore: 'tema non disponibile' }, id.hdr);
  const key = id.user + '|tema-' + t.id; const used = st.attempts[key] || 0;
  const fin = (o) => send(res, 200, { ok: true, oggi: todayPts(id.user), totale: (totals.get(id.user) || { total: 0 }).total, ...o }, id.hdr);
  if (st.done[key]) return fin({ esito: false, messaggio: 'Tema già superato oggi.' });
  if (used >= QZ.attempts) return fin({ esito: false, messaggio: 'Tentativi finiti per oggi: riprova domani.' });
  const qs = quizTest(id.user, t, used);
  const ans = Array.isArray(body.answers) ? body.answers.slice(0, QZ.perTest).map(Number) : [];
  st.attempts[key] = used + 1;
  const right = qs.filter((q, i) => ans[i] === q.correct).length;
  const ok = right >= QZ.pass;
  const rev = qs.map((q, i) => ({ giusta: q.correct, tua: Number.isInteger(ans[i]) ? ans[i] : null }));
  save();
  if (!ok) { const left = QZ.attempts - st.attempts[key]; return fin({ esito: false, giuste: right, su: qs.length, risposte: rev, messaggio: right + ' su ' + qs.length + ' giuste: ne servono ' + QZ.pass + '. ' + (left > 0 ? 'Hai ancora un tentativo, con altre domande.' : 'Tentativi finiti per oggi.') }); }
  st.done[key] = 1;
  let pts = QZ.pts;
  pts = Math.min(pts, Math.max(0, LIM.pointsPerUserDay - todayPts(id.user)));
  if (!id.wallet) { const usedIp = st.anonIp[id.ipH] || 0; pts = Math.min(pts, Math.max(0, LIM.anonPointsPerIpDay - usedIp)); st.anonIp[id.ipH] = usedIp + pts; }
  save();
  if (pts > 0) award(id.user, 'tema-' + t.id, pts);
  return fin({ esito: true, giuste: right, su: qs.length, risposte: rev, pts, messaggio: 'Tema superato!' + (pts > 0 ? ' +' + pts + ' punti merito.' : ' Tetto di punti di oggi raggiunto.') });
}

/* ---------------- HTTP ---------------- */
function send(res, code, body, hdr) { const b = Buffer.from(JSON.stringify(body)); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(hdr || {}) }); res.end(b); }
function readJson(req) { return new Promise((ok, ko) => { let n = 0; const c = []; req.on('data', (d) => { n += d.length; if (n > 8192) { ko(Object.assign(new Error('troppo grande'), { code: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => { try { ok(c.length ? JSON.parse(Buffer.concat(c).toString('utf8')) : {}); } catch { ko(Object.assign(new Error('JSON non valido'), { code: 400 })); } }); req.on('error', ko); }); }
function originOk(req) { const o = String(req.headers.origin || ''); if (!o) return true; const h = hostOf(req); return o === 'https://' + h || o === 'https://www.' + h; }
const ipWin = new Map();
function limited(ipH, n) { const now = Date.now(); const a = (ipWin.get(ipH) || []).filter((t) => now - t < 60000); a.push(now); ipWin.set(ipH, a); return a.length > n; }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname.replace(/^\/api\/ov-agents/, '').replace(/\/+$/, '') || '/';
    if (p === '/health') return send(res, 200, { ok: true, servizio: 'ov-agents', personaggi: Object.keys(CHARS) });
    if (req.method === 'GET' && p === '/leaderboard') return send(res, 200, { ok: true, ...leaderboard() });
    const id = await ident(req, res);
    if (limited(id.ipH, 40)) return send(res, 429, { ok: false, errore: 'troppe richieste, riprova tra un minuto' }, id.hdr);
    if (req.method === 'GET' && p === '/quiz/temi') return send(res, 200, { ok: true, ...quizThemes(req, id) }, id.hdr);
    if (req.method === 'GET' && p === '/quiz/start') return quizStart(req, res, id, url.searchParams.get('t'));
    if (req.method === 'GET' && p === '/me') {
      roll();
      const t = totals.get(id.user) || { total: 0 };
      return send(res, 200, { ok: true, wallet: id.wallet ? short(id.wallet) : null, anonimo: !id.wallet, oggi: todayPts(id.user), totale: t.total, tettoGiorno: LIM.pointsPerUserDay, chatRimaste: Math.max(0, LIM.chatPerUserDay - (st.chatUser[id.user] || 0)), chatGiorno: LIM.chatPerUserDay, missions: missionState(id.user, id.wallet), nota: 'Punti merito, non sono token.' }, id.hdr);
    }
    if (req.method === 'POST' && (p === '/chat' || p === '/mission' || p === '/rosso' || p === '/quiz/answer')) {
      if (!originOk(req)) return send(res, 403, { ok: false, errore: 'origine non ammessa' }, id.hdr);
      let body; try { body = await readJson(req); } catch (e) { return send(res, e.code || 400, { ok: false, errore: e.message }, id.hdr); }
      if (p === '/chat') return chat(req, res, id, body);
      if (p === '/mission') return mission(req, res, id, body);
      if (p === '/quiz/answer') return quizAnswer(req, res, id, body);
      const ch = String(body.character || ''); for (const k of [...histories.keys()]) if (k.startsWith(id.user + '|') && (!ch || k.endsWith('|' + ch))) histories.delete(k);
      return send(res, 200, { ok: true, rosso: true }, id.hdr);
    }
    return send(res, 404, { ok: false, errore: 'non trovato' }, id.hdr);
  } catch (e) { log('errore', { err: e.message }); if (!res.headersSent) send(res, 500, { ok: false, errore: 'errore interno' }); }
});
server.headersTimeout = 10000; server.requestTimeout = 30000;
server.listen(PORT, HOST, () => log('listen', { at: HOST + ':' + PORT, ledgerEntries: [...totals.values()].length, gwSecret: Boolean(gwSecret()) }));
