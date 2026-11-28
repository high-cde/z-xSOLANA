#!/usr/bin/env node
/**
 * ov-radar — OurVelvet Radar 18+ (ZDOS1.3 · P.IVA 11040550961)
 * Solo 127.0.0.1:4220 dietro nginx, solo su ourvelvet.online/radar18/.
 * Regole dure: solo maggiorenni (auto-dichiarazione + consenso), nessun incontro a pagamento, nessun contatto esterno,
 * posizione solo a livello di città/area (distanza arrotondata a 5 km), match solo con consenso reciproco,
 * chat solo dopo richiesta accettata, segnala/blocca sempre disponibile. Nessuna chiave, nessun pagamento.
 */
'use strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const PORT = Number(process.env.PORT || 4220);
const HOST = '127.0.0.1';
const STATE = process.env.STATE_DIRECTORY || '/var/lib/ov-radar';
const FIRMA = process.env.RADAR_FIRMA || 'http://127.0.0.1:8905';
const ALLOWED_HOSTS = new Set(['ourvelvet.online']);
fs.mkdirSync(STATE, { recursive: true });
const log = (m, x) => console.log(new Date().toISOString() + ' ' + m + (x ? ' ' + JSON.stringify(x) : ''));

/* ------------------------------------------------------------------ dati ------------------------------------------------------------------ */
const ROLES = ['Mistress', 'Master', 'Slave', 'Switch', 'Curious'];
const INTERESTS = ['Giochi di ruolo', 'Maschere e velluto', 'Musica lofi', 'Cene e aperitivi', 'Viaggi', 'Cinema', 'Arte e musei', 'Cucina', 'Sport e palestra', 'Libri', 'Videogiochi', 'Ballo', 'Fotografia', 'Natura e montagna', 'Fumetti e anime', 'Cripto e Solana', 'Serate a tema', 'Danza e teatro', 'Cura e coccole', 'Giochi di società'];
const LIMITS = ['Niente foto del volto', 'Niente dolore', 'Niente segni visibili', 'Niente umiliazione', 'Solo giochi leggeri', 'Solo online per ora', 'Prima conoscersi a parole', 'Niente alcol', 'Nessun gioco in pubblico', 'Solo in luoghi pubblici al primo incontro', 'Serve sempre aftercare', 'Check-in frequenti'];
const CITIES = {
  milano: ['Milano', 45.4642, 9.19], torino: ['Torino', 45.0703, 7.6869], genova: ['Genova', 44.4056, 8.9463], bologna: ['Bologna', 44.4949, 11.3426], firenze: ['Firenze', 43.7696, 11.2558],
  roma: ['Roma', 41.9028, 12.4964], napoli: ['Napoli', 40.8518, 14.2681], bari: ['Bari', 41.1171, 16.8719], palermo: ['Palermo', 38.1157, 13.3615], catania: ['Catania', 37.5079, 15.083],
  venezia: ['Venezia', 45.4408, 12.3155], verona: ['Verona', 45.4384, 10.9916], padova: ['Padova', 45.4064, 11.8768], trieste: ['Trieste', 45.6495, 13.7768], trento: ['Trento', 46.0748, 11.1217],
  bolzano: ['Bolzano', 46.4983, 11.3548], brescia: ['Brescia', 45.5416, 10.2118], bergamo: ['Bergamo', 45.6983, 9.6773], como: ['Como', 45.808, 9.0852], varese: ['Varese', 45.8206, 8.825],
  parma: ['Parma', 44.8015, 10.3279], modena: ['Modena', 44.6471, 10.9252], ravenna: ['Ravenna', 44.4184, 12.2035], rimini: ['Rimini', 44.0678, 12.5695], pisa: ['Pisa', 43.7228, 10.4017],
  livorno: ['Livorno', 43.5485, 10.3106], perugia: ['Perugia', 43.1107, 12.3908], ancona: ['Ancona', 43.6158, 13.5189], pescara: ['Pescara', 42.4618, 14.2161], lAquila: ['L’Aquila', 42.3498, 13.3995],
  latina: ['Latina', 41.4676, 12.9037], salerno: ['Salerno', 40.6824, 14.7681], reggioCalabria: ['Reggio Calabria', 38.1113, 15.6619], cosenza: ['Cosenza', 39.2986, 16.2542], lecce: ['Lecce', 40.3515, 18.1750],
  taranto: ['Taranto', 40.4644, 17.2470], cagliari: ['Cagliari', 39.2238, 9.1217], sassari: ['Sassari', 40.7259, 8.5556], messina: ['Messina', 38.1938, 15.554], siracusa: ['Siracusa', 37.0755, 15.2866],
  lugano: ['Lugano (CH)', 46.0037, 8.9511],
};
const rad = (d) => d * Math.PI / 180;
function km(a, b) { const A = CITIES[a], B = CITIES[b]; if (!A || !B) return null; const dLat = rad(B[1] - A[1]), dLon = rad(B[2] - A[2]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(A[1])) * Math.cos(rad(B[1])) * Math.sin(dLon / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); }
const kmBand = (x) => x == null ? null : (x < 5 ? 5 : Math.round(x / 5) * 5); // arrotondato a 5 km, mai la posizione esatta

/* ------------------------------------------------------------------ filtri testo ------------------------------------------------------------------ */
const BAD = [
  [/https?:|www\.|\b[a-z0-9-]+\.(com|it|net|org|me|io|ly|eu|app|xyz|online|club|co)\b|t\.me|bit\.ly/i, 'niente link o siti'],
  [/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i, 'niente email'],
  [/@\s?[a-z0-9_.]{2,}/i, 'niente handle di altri social'],
  [/(\+?\d[\s().-]*){7,}/, 'niente numeri di telefono'],
  [/\b(telegram|whatsapp|insta(gram)?|snap(chat)?|tiktok|onlyfans|fansly|discord|signal|skype|wechat|kik|line id)\b/i, 'niente contatti su altre piattaforme'],
  [/[€$£]|\b(euro|eur|usd|dollari|sterline)\b|\b\d+\s?(€|eur\b)/i, 'niente prezzi o denaro'],
  [/\b(escort|accompagnatric\w*|marchetta|a pagamento|pagamento|pago|pagare|paghi|compenso|tariff\w*|prezz\w*|donazion\w*|regalo in denaro|ricarica\w*|paypal|bonifico|mance|mancia|sugar ?(dad|daddy|mommy|baby)|findom|cash ?slave|paypig|tributo in denaro|gift ?card)\b/i, 'niente incontri a pagamento o scambi di denaro'],
  [/\b(minorenn\w*|under ?18|under ?age|teen\w*|ragazzin\w*|bambin\w*|lolit\w*|scolar\w*|studentess\w* delle superiori|liceale|fanciull\w*|infant\w*|ninfett\w*|\b1[0-7] ?(anni|enne|yo|y\/o)|\bpedo\w*)\b/i, 'solo adulti: contenuti su minori non ammessi'],
  [/\b(cazzo|figa|fica|pompin\w*|sborr\w*|scopar\w*|scopat\w*|troia|puttana|zoccola|culo|inculat\w*|bocchin\w*|leccat\w*|pene|vagina|clitoride|sperma|orgasm\w*|nudo|nuda|nudi|nude|foto intim\w*|nudes?|porn\w*|xxx|sesso|sex)\b/i, 'niente linguaggio esplicito: qui si resta sul gioco, non sul sesso'],
  [/\b(stupr\w*|violenz\w*|costrizione|senza consenso|non consensuale|abus\w*|incest\w*|zoofil\w*|necrofil\w*|droga\w*|cocain\w*|mdma|eroina)\b/i, 'contenuto non ammesso'],
];
function badText(t) { const s = String(t || '').normalize('NFKC'); for (const [re, why] of BAD) if (re.test(s)) return why; return null; }
const RESERVED_HANDLE = /^(admin|staff|mod|moderat\w*|ovradar|ourvelvet|velvet|zdos|support|help|root|demo_?.*)$/i;

/* ------------------------------------------------------------------ db ------------------------------------------------------------------ */
const db = new DatabaseSync(path.join(STATE, 'radar.db'));
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS profiles(
  handle TEXT PRIMARY KEY, owner TEXT UNIQUE, role TEXT NOT NULL, interests TEXT NOT NULL, limits TEXT NOT NULL, bio TEXT NOT NULL,
  city TEXT NOT NULL, seed TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, adult_ack INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS swipes(src TEXT NOT NULL, dst TEXT NOT NULL, kind TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(src,dst));
CREATE TABLE IF NOT EXISTS matches(a TEXT NOT NULL, b TEXT NOT NULL, ts INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'match', requester TEXT, PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, a TEXT NOT NULL, b TEXT NOT NULL, src TEXT NOT NULL, body TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS blocks(src TEXT NOT NULL, dst TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(src,dst));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT, src TEXT NOT NULL, dst TEXT NOT NULL, reason TEXT NOT NULL, detail TEXT, ts INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'aperta');
CREATE INDEX IF NOT EXISTS ix_msg ON messages(a,b,id);
CREATE INDEX IF NOT EXISTS ix_rep ON reports(dst,status);
`);
const q = (sql) => db.prepare(sql);
const now = () => Date.now();
const pair = (x, y) => x < y ? [x, y] : [y, x];

/* seed: solo profili DEMO dichiarati, mai persone finte */
const DEMOS = [
  ['demo_velluto', 'Mistress', 'milano', 'Cene e aperitivi,Maschere e velluto,Musica lofi', 'Prima conoscersi a parole,Check-in frequenti', 'Profilo demo. Amo le serate jazz e le maschere veneziane. Regole chiare, consenso sempre.'],
  ['demo_piuma', 'Switch', 'roma', 'Cinema,Arte e musei,Giochi di ruolo', 'Solo giochi leggeri,Serve sempre aftercare', 'Profilo demo. Mi piace cambiare ruolo come si cambia playlist. Si parla prima, si ride sempre.'],
  ['demo_nottambulo', 'Master', 'torino', 'Libri,Cucina,Fotografia', 'Niente foto del volto,Solo online per ora', 'Profilo demo. Cucino un ragù della domenica e leggo gialli. Educato, paziente, ascolto.'],
  ['demo_lunanera', 'Mistress', 'napoli', 'Ballo,Serate a tema,Viaggi', 'Solo in luoghi pubblici al primo incontro', 'Profilo demo. Napoli, caffè e risate. Il mio limite preferito è la parola “stop”.'],
  ['demo_gattopardo', 'Master', 'palermo', 'Arte e musei,Natura e montagna,Musica lofi', 'Prima conoscersi a parole,Niente alcol', 'Profilo demo. Passeggiate, cannoli e conversazioni lente. Chiedere è sempre gentile.'],
  ['demo_curiosa', 'Curious', 'bologna', 'Libri,Giochi di società,Fumetti e anime', 'Solo online per ora,Check-in frequenti', 'Profilo demo. Sono qui per capire e fare domande. Ogni “no” è una risposta completa.'],
  ['demo_collare', 'Slave', 'firenze', 'Cucina,Danza e teatro,Cura e coccole', 'Niente segni visibili,Serve sempre aftercare', 'Profilo demo. Servizievole in modo giocoso: porto il caffè e la safeword. ROSSO ferma tutto.'],
  ['demo_chiave', 'Switch', 'genova', 'Viaggi,Fotografia,Cripto e Solana', 'Prima conoscersi a parole', 'Profilo demo. Mare, focaccia e qualche wallet. Lo scambio di ruoli lo decidiamo insieme.'],
  ['demo_rosa', 'Curious', 'bari', 'Musica lofi,Cinema,Cucina', 'Solo giochi leggeri,Solo online per ora', 'Profilo demo. Orecchiette e film d’autore. Voglio imparare le regole del consenso.'],
  ['demo_sipario', 'Slave', 'verona', 'Danza e teatro,Arte e musei,Ballo', 'Niente dolore,Niente umiliazione', 'Profilo demo. Teatro, opera e gentilezza. I limiti si dichiarano all’inizio.'],
  ['demo_corona', 'Mistress', 'cagliari', 'Natura e montagna,Viaggi,Cene e aperitivi', 'Nessun gioco in pubblico,Check-in frequenti', 'Profilo demo. Sole, mare e comando gentile. Consenso entusiasta o niente.'],
  ['demo_cilindro', 'Master', 'venezia', 'Maschere e velluto,Arte e musei,Serate a tema', 'Prima conoscersi a parole,Serve sempre aftercare', 'Profilo demo. Il Carnevale dura tutto l’anno. Sempre in maschera, mai senza rispetto.'],
  ['demo_nastro', 'Switch', 'trieste', 'Libri,Giochi di società,Musica lofi', 'Niente foto del volto,Solo online per ora', 'Profilo demo. Bora, libri e partite a carte. Il tuo ritmo è il mio ritmo.'],
  ['demo_fiore', 'Curious', 'catania', 'Sport e palestra,Natura e montagna,Videogiochi', 'Solo giochi leggeri,Check-in frequenti', 'Profilo demo. Vulcano, granite e videogiochi. Prima di tutto amicizia.'],
];
const seedDemos = () => {
  const ins = q('INSERT OR IGNORE INTO profiles(handle,owner,role,interests,limits,bio,city,seed,demo,hidden,adult_ack,created,updated) VALUES(?,?,?,?,?,?,?,?,1,0,1,?,?)');
  for (const d of DEMOS) ins.run(d[0], null, d[1], JSON.stringify(d[3].split(',')), JSON.stringify(d[4].split(',')), d[5], d[2], 'demo-' + d[0], now(), now());
};
seedDemos();

/* ------------------------------------------------------------------ utilità http ------------------------------------------------------------------ */
const parseCookies = (h) => { const o = {}; String(h || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); }); return o; };
const hostOf = (req) => String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase().split(':')[0].replace(/^www\./, '');
const ipOf = (req) => String(req.headers['x-real-ip'] || req.socket.remoteAddress || '');
const salt = (() => { const f = path.join(STATE, 'salt'); try { return fs.readFileSync(f); } catch { const b = crypto.randomBytes(32); fs.writeFileSync(f, b, { mode: 0o600 }); return b; } })();
const hip = (ip) => crypto.createHmac('sha256', salt).update(ip).digest('hex').slice(0, 20);
function send(res, code, body, hdr) { const b = Buffer.from(JSON.stringify(body)); res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(hdr || {}) }); res.end(b); }
function readJson(req) { return new Promise((ok, ko) => { let n = 0; const c = []; req.on('data', (d) => { n += d.length; if (n > 8192) { ko(Object.assign(new Error('troppo grande'), { code: 413 })); req.destroy(); } else c.push(d); }); req.on('end', () => { try { ok(c.length ? JSON.parse(Buffer.concat(c).toString('utf8')) : {}); } catch { ko(Object.assign(new Error('JSON non valido'), { code: 400 })); } }); req.on('error', ko); }); }
function originOk(req) { const o = String(req.headers.origin || ''); if (!o) return true; const h = hostOf(req); return o === 'https://' + h || o === 'https://www.' + h; }
const win = new Map();
function limit(key, n, ms) { const t = now(); const a = (win.get(key) || []).filter((x) => t - x < ms); if (a.length >= n) { win.set(key, a); return true; } a.push(t); win.set(key, a); return false; }
setInterval(() => { const t = now(); for (const [k, v] of win) { const f = v.filter((x) => t - x < 86400000); if (f.length) win.set(k, f); else win.delete(k); } }, 600000).unref();
function walletOf(req) {
  const ck = parseCookies(req.headers.cookie).zdos_firma; if (!ck) return Promise.resolve(null);
  const u = new URL(FIRMA + '/api/firma/session');
  return new Promise((ok) => {
    const r = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname, method: 'GET', headers: { Host: hostOf(req), Cookie: 'zdos_firma=' + ck }, timeout: 4000 }, (x) => {
      let b = ''; x.on('data', (c) => { if (b.length < 4096) b += c; }); x.on('end', () => { try { const j = JSON.parse(b); ok(j && j.autenticato && typeof j.address === 'string' ? j.address : null); } catch { ok(null); } });
    });
    r.on('timeout', () => { r.destroy(); ok(null); }); r.on('error', () => ok(null)); r.end();
  });
}
const adultCookie = (req) => parseCookies(req.headers.cookie).ovr_age === '1';

/* ------------------------------------------------------------------ logica ------------------------------------------------------------------ */
const J = (s) => { try { return JSON.parse(s); } catch { return []; } };
function pub(p, viewerCity) {
  const d = viewerCity ? kmBand(km(viewerCity, p.city)) : null;
  return { handle: p.handle, role: p.role, interests: J(p.interests), limits: J(p.limits), bio: p.bio, area: (CITIES[p.city] || [p.city])[0], km: d, seed: p.seed, demo: Boolean(p.demo) };
}
const profileOf = (owner) => owner ? q('SELECT * FROM profiles WHERE owner=?').get(owner) : null;
const byHandle = (h) => q('SELECT * FROM profiles WHERE handle=?').get(h);
function blockedEither(a, b) { return Boolean(q('SELECT 1 FROM blocks WHERE (src=? AND dst=?) OR (src=? AND dst=?)').get(a, b, b, a)); }
function cleanList(arr, allowed, max) { if (!Array.isArray(arr)) return []; const out = []; for (const x of arr) { const s = String(x); if (allowed.includes(s) && !out.includes(s)) out.push(s); if (out.length >= max) break; } return out; }

function needAdult(req, res, soft) { if (!adultCookie(req)) { send(res, soft ? 200 : 403, { ok: false, errore: 'Prima conferma di avere 18 anni e di accettare le regole.', codice: 'age' }); return false; } return true; }
function needProfile(me, res) { if (!me.wallet) { send(res, 401, { ok: false, errore: 'Accedi con la firma del wallet.', codice: 'login' }); return null; } const p = profileOf(me.wallet); if (!p) { send(res, 409, { ok: false, errore: 'Crea prima il tuo profilo.', codice: 'profilo' }); return null; } return p; }

async function handle(req, res, p, url) {
  const ip = hip(ipOf(req));
  if (limit('ip:' + ip, 90, 60000)) return send(res, 429, { ok: false, errore: 'Troppe richieste, riprova tra un minuto.' });
  if (!ALLOWED_HOSTS.has(hostOf(req))) return send(res, 404, { ok: false, errore: 'non trovato' });
  if (req.method === 'GET' && p === '/health') return send(res, 200, { ok: true, servizio: 'ov-radar' });
  if (req.method === 'GET' && p === '/opzioni') return send(res, 200, { ok: true, ruoli: ROLES, interessi: INTERESTS, limiti: LIMITS, aree: Object.entries(CITIES).map(([k, v]) => ({ k, nome: v[0] })).sort((a, b) => a.nome.localeCompare(b.nome, 'it')), safeword: 'ROSSO' });
  let body = {};
  if (req.method === 'POST') { if (!originOk(req)) return send(res, 403, { ok: false, errore: 'origine non ammessa' }); try { body = await readJson(req); } catch (e) { return send(res, e.code || 400, { ok: false, errore: e.message }); } }

  if (req.method === 'POST' && p === '/age') {
    if (limit('age:' + ip, 20, 3600000)) return send(res, 429, { ok: false, errore: 'Troppi tentativi.' });
    if (body.adult !== true || body.consenso !== true) return send(res, 400, { ok: false, errore: 'Servono entrambe le conferme: 18 anni compiuti e rispetto delle regole di consenso.' });
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'ovr_age=1; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax' });
  }
  if (!needAdult(req, res, req.method === 'GET' && p === '/me')) return;
  const wallet = await walletOf(req); const me = { wallet };
  const mine = profileOf(wallet);

  if (req.method === 'GET' && p === '/me') return send(res, 200, { ok: true, wallet: wallet ? wallet.slice(0, 4) + '…' + wallet.slice(-4) : null, profilo: mine ? { ...pub(mine, mine.city), city: mine.city, hidden: Boolean(mine.hidden) } : null });

  if (req.method === 'POST' && p === '/profilo') {
    if (!wallet) return send(res, 401, { ok: false, errore: 'Accedi con la firma del wallet.', codice: 'login' });
    if (limit('prof:' + ip, 25, 86400000)) return send(res, 429, { ok: false, errore: 'Troppe modifiche oggi.' });
    if (body.maggiorenne !== true || body.consenso !== true) return send(res, 400, { ok: false, errore: 'Conferma 18+ e consenso.' });
    const handleIn = String(body.handle || '').trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(handleIn)) return send(res, 400, { ok: false, errore: 'Handle: da 3 a 20 caratteri, solo a-z, 0-9 e _.' });
    if (RESERVED_HANDLE.test(handleIn) || badText(handleIn.replace(/_/g, ' '))) return send(res, 400, { ok: false, errore: 'Handle non ammesso.' });
    const role = String(body.ruolo || ''); if (!ROLES.includes(role)) return send(res, 400, { ok: false, errore: 'Scegli un ruolo.' });
    const city = String(body.area || ''); if (!CITIES[city]) return send(res, 400, { ok: false, errore: 'Scegli un’area dall’elenco.' });
    const interests = cleanList(body.interessi, INTERESTS, 8); if (!interests.length) return send(res, 400, { ok: false, errore: 'Scegli almeno un interesse.' });
    const limits = cleanList(body.limiti, LIMITS, 8);
    const bio = String(body.bio || '').replace(/\s+/g, ' ').trim().slice(0, 160); const bad = badText(bio); if (bad) return send(res, 400, { ok: false, errore: 'Bio non ammessa: ' + bad + '.' });
    const seed = String(body.seed || '').replace(/[^a-z0-9]/gi, '').slice(0, 24) || crypto.randomBytes(8).toString('hex');
    const other = byHandle(handleIn);
    if (other && other.owner !== wallet) return send(res, 409, { ok: false, errore: 'Handle già preso.' });
    if (mine && mine.handle !== handleIn) return send(res, 409, { ok: false, errore: 'L’handle non si cambia dopo la creazione.' });
    if (mine) q('UPDATE profiles SET role=?, interests=?, limits=?, bio=?, city=?, seed=?, updated=? WHERE owner=?').run(role, JSON.stringify(interests), JSON.stringify(limits), bio, city, seed, now(), wallet);
    else q('INSERT INTO profiles(handle,owner,role,interests,limits,bio,city,seed,demo,hidden,adult_ack,created,updated) VALUES(?,?,?,?,?,?,?,?,0,0,?,?,?)').run(handleIn, wallet, role, JSON.stringify(interests), JSON.stringify(limits), bio, city, seed, now(), now(), now());
    log('profilo', { op: mine ? 'update' : 'create' });
    return send(res, 200, { ok: true, profilo: pub(byHandle(handleIn), city) });
  }
  if (req.method === 'POST' && p === '/profilo/elimina') {
    if (!mine) return send(res, 404, { ok: false, errore: 'Nessun profilo.' });
    const h = mine.handle;
    for (const sql of ['DELETE FROM swipes WHERE src=? OR dst=?', 'DELETE FROM matches WHERE a=? OR b=?', 'DELETE FROM messages WHERE a=? OR b=?', 'DELETE FROM blocks WHERE src=? OR dst=?']) db.prepare(sql).run(h, h);
    q('DELETE FROM profiles WHERE handle=?').run(h);
    return send(res, 200, { ok: true });
  }

  if (req.method === 'GET' && p === '/radar') {
    const from = mine ? mine.city : String(url.searchParams.get('area') || 'milano'); if (!CITIES[from]) return send(res, 400, { ok: false, errore: 'area non valida' });
    const raggio = Math.min(2000, Math.max(5, Number(url.searchParams.get('raggio')) || 2000));
    const ruolo = url.searchParams.get('ruolo'); const sel = ROLES.includes(ruolo) ? ruolo : null;
    const rows = q('SELECT * FROM profiles WHERE hidden=0').all();
    const swiped = new Set(mine ? q('SELECT dst FROM swipes WHERE src=?').all(mine.handle).map((r) => r.dst) : []);
    const blocked = new Set(mine ? q('SELECT dst x FROM blocks WHERE src=? UNION SELECT src x FROM blocks WHERE dst=?').all(mine.handle, mine.handle).map((r) => r.x) : []);
    const out = rows.filter((r) => (!mine || r.handle !== mine.handle) && !swiped.has(r.handle) && !blocked.has(r.handle) && (!sel || r.role === sel)).map((r) => ({ r, d: km(from, r.city) })).filter((x) => x.d != null && x.d <= raggio).sort((a, b) => a.d - b.d || (a.r.demo - b.r.demo)).slice(0, 40).map((x) => pub(x.r, from));
    return send(res, 200, { ok: true, da: (CITIES[from] || [from])[0], profili: out, accesso: Boolean(wallet), haProfilo: Boolean(mine) });
  }

  if (req.method === 'POST' && p === '/swipe') {
    const my = needProfile(me, res); if (!my) return;
    if (limit('sw:' + my.handle, 200, 86400000) || limit('swm:' + my.handle, 40, 60000)) return send(res, 429, { ok: false, errore: 'Troppi swipe: riposati un po’.' });
    const to = byHandle(String(body.a || '')); const kind = body.azione === 'like' ? 'like' : 'pass';
    if (!to || to.handle === my.handle || to.hidden || blockedEither(my.handle, to.handle)) return send(res, 404, { ok: false, errore: 'Profilo non disponibile.' });
    q('INSERT OR REPLACE INTO swipes(src,dst,kind,ts) VALUES(?,?,?,?)').run(my.handle, to.handle, kind, now());
    if (kind !== 'like') return send(res, 200, { ok: true });
    if (to.demo) return send(res, 200, { ok: true, demo: true, messaggio: 'Questo è un profilo demo: dietro non c’è nessuna persona, quindi nessun match e nessuna chat. Serve solo a mostrarti come funziona.' });
    const back = q('SELECT 1 FROM swipes WHERE src=? AND dst=? AND kind=?').get(to.handle, my.handle, 'like');
    if (back) { const [a, b] = pair(my.handle, to.handle); q('INSERT OR IGNORE INTO matches(a,b,ts,state,requester) VALUES(?,?,?,?,NULL)').run(a, b, now(), 'match'); return send(res, 200, { ok: true, match: true, con: to.handle, messaggio: 'È un match! Nessuna chat si apre da sola: uno dei due può inviare una richiesta e l’altro deve accettarla.' }); }
    return send(res, 200, { ok: true });
  }

  if (req.method === 'GET' && p === '/match') {
    const my = needProfile(me, res); if (!my) return;
    const rows = q('SELECT * FROM matches WHERE a=? OR b=? ORDER BY ts DESC').all(my.handle, my.handle);
    const out = rows.map((m) => { const other = byHandle(m.a === my.handle ? m.b : m.a); if (!other || blockedEither(my.handle, other.handle)) return null; return { con: pub(other, my.city), stato: m.state, richiedente: m.requester, miaRichiesta: m.requester === my.handle }; }).filter(Boolean);
    return send(res, 200, { ok: true, match: out });
  }
  if (req.method === 'POST' && p === '/chat/richiedi') {
    const my = needProfile(me, res); if (!my) return;
    if (limit('cr:' + my.handle, 20, 86400000)) return send(res, 429, { ok: false, errore: 'Troppe richieste oggi.' });
    const o = byHandle(String(body.a || '')); if (!o) return send(res, 404, { ok: false, errore: 'non trovato' });
    const [a, b] = pair(my.handle, o.handle); const m = q('SELECT * FROM matches WHERE a=? AND b=?').get(a, b);
    if (!m || blockedEither(my.handle, o.handle)) return send(res, 404, { ok: false, errore: 'Serve un match reciproco.' });
    if (m.state !== 'match') return send(res, 409, { ok: false, errore: 'Richiesta già inviata o chat già gestita.' });
    q('UPDATE matches SET state=?, requester=? WHERE a=? AND b=?').run('richiesta', my.handle, a, b);
    return send(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/chat/rispondi') {
    const my = needProfile(me, res); if (!my) return;
    const o = byHandle(String(body.a || '')); if (!o) return send(res, 404, { ok: false, errore: 'non trovato' });
    const [a, b] = pair(my.handle, o.handle); const m = q('SELECT * FROM matches WHERE a=? AND b=?').get(a, b);
    if (!m || m.state !== 'richiesta' || m.requester === my.handle || blockedEither(my.handle, o.handle)) return send(res, 409, { ok: false, errore: 'Nessuna richiesta da accettare.' });
    q('UPDATE matches SET state=? WHERE a=? AND b=?').run(body.accetta === true ? 'aperta' : 'chiusa', a, b);
    return send(res, 200, { ok: true, stato: body.accetta === true ? 'aperta' : 'chiusa' });
  }
  if (req.method === 'POST' && p === '/chat/chiudi') {
    const my = needProfile(me, res); if (!my) return;
    const o = byHandle(String(body.a || '')); if (!o) return send(res, 404, { ok: false, errore: 'non trovato' });
    const [a, b] = pair(my.handle, o.handle); q('UPDATE matches SET state=? WHERE a=? AND b=?').run('chiusa', a, b);
    return send(res, 200, { ok: true });
  }
  if (req.method === 'GET' && p === '/chat') {
    const my = needProfile(me, res); if (!my) return;
    const o = byHandle(String(url.searchParams.get('a') || '')); if (!o) return send(res, 404, { ok: false, errore: 'non trovato' });
    const [a, b] = pair(my.handle, o.handle); const m = q('SELECT * FROM matches WHERE a=? AND b=?').get(a, b);
    if (!m || m.state !== 'aperta' || blockedEither(my.handle, o.handle)) return send(res, 403, { ok: false, errore: 'Chat non aperta.' });
    const msgs = q('SELECT src, body, ts FROM messages WHERE a=? AND b=? ORDER BY id DESC LIMIT 60').all(a, b).reverse().map((x) => ({ da: x.src === my.handle ? 'io' : 'lui', testo: x.body, ts: x.ts }));
    return send(res, 200, { ok: true, con: o.handle, messaggi: msgs });
  }
  if (req.method === 'POST' && p === '/chat/invia') {
    const my = needProfile(me, res); if (!my) return;
    if (limit('msg:' + my.handle, 8, 60000) || limit('msgd:' + my.handle, 150, 86400000)) return send(res, 429, { ok: false, errore: 'Piano: troppi messaggi.' });
    const o = byHandle(String(body.a || '')); if (!o) return send(res, 404, { ok: false, errore: 'non trovato' });
    const [a, b] = pair(my.handle, o.handle); const m = q('SELECT * FROM matches WHERE a=? AND b=?').get(a, b);
    if (!m || m.state !== 'aperta' || blockedEither(my.handle, o.handle)) return send(res, 403, { ok: false, errore: 'Chat non aperta.' });
    const text = String(body.testo || '').replace(/\s+/g, ' ').trim().slice(0, 300); if (!text) return send(res, 400, { ok: false, errore: 'Messaggio vuoto.' });
    if (/^rosso$/i.test(text.replace(/[^a-zà-ù]/gi, ''))) { q('UPDATE matches SET state=? WHERE a=? AND b=?').run('chiusa', a, b); return send(res, 200, { ok: true, rosso: true, messaggio: 'ROSSO: la chat è stata chiusa subito.' }); }
    const bad = badText(text); if (bad) return send(res, 400, { ok: false, errore: 'Messaggio non inviato: ' + bad + '.' });
    q('INSERT INTO messages(a,b,src,body,ts) VALUES(?,?,?,?,?)').run(a, b, my.handle, text, now());
    return send(res, 200, { ok: true });
  }

  if (req.method === 'POST' && p === '/blocca') {
    const my = needProfile(me, res); if (!my) return;
    const o = byHandle(String(body.a || '')); if (!o || o.handle === my.handle) return send(res, 404, { ok: false, errore: 'non trovato' });
    q('INSERT OR REPLACE INTO blocks(src,dst,ts) VALUES(?,?,?)').run(my.handle, o.handle, now());
    const [a, b] = pair(my.handle, o.handle); q('UPDATE matches SET state=? WHERE a=? AND b=?').run('chiusa', a, b);
    return send(res, 200, { ok: true });
  }
  if (req.method === 'POST' && p === '/segnala') {
    const my = needProfile(me, res); if (!my) return;
    if (limit('rep:' + my.handle, 10, 86400000)) return send(res, 429, { ok: false, errore: 'Troppe segnalazioni oggi.' });
    const o = byHandle(String(body.a || '')); if (!o || o.handle === my.handle) return send(res, 404, { ok: false, errore: 'non trovato' });
    const reason = ['minorenne', 'denaro-o-escort', 'contatti-esterni', 'molestia', 'contenuto-esplicito', 'falso-profilo', 'altro'].includes(body.motivo) ? body.motivo : 'altro';
    const detail = String(body.dettaglio || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    q('INSERT INTO reports(src,dst,reason,detail,ts) VALUES(?,?,?,?,?)').run(my.handle, o.handle, reason, detail, now());
    q('INSERT OR REPLACE INTO blocks(src,dst,ts) VALUES(?,?,?)').run(my.handle, o.handle, now());
    const n = q("SELECT COUNT(DISTINCT src) c FROM reports WHERE dst=? AND status='aperta'").get(o.handle).c;
    if (n >= 3 || reason === 'minorenne') q('UPDATE profiles SET hidden=1 WHERE handle=? AND demo=0').run(o.handle);
    log('segnalazione', { motivo: reason, distinte: n });
    return send(res, 200, { ok: true, messaggio: 'Segnalazione registrata e profilo bloccato per te. Grazie.' });
  }
  return send(res, 404, { ok: false, errore: 'non trovato' });
}

const server = http.createServer(async (req, res) => {
  try { const url = new URL(req.url, 'http://x'); const p = url.pathname.replace(/^\/api\/radar18/, '').replace(/\/+$/, '') || '/'; await handle(req, res, p, url); }
  catch (e) { log('errore', { err: e.message }); if (!res.headersSent) send(res, 500, { ok: false, errore: 'errore interno' }); }
});
server.headersTimeout = 10000; server.requestTimeout = 30000;
server.listen(PORT, HOST, () => log('listen', { at: HOST + ':' + PORT }));
