// zdos-promo · spazi sponsorizzati 24h pagati in SOL (127.0.0.1). Nessuna chiave nel codice. © 2026 ZDOS1.3 · P.IVA 11040550961
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 8922);
const HOST = process.env.HOST || "127.0.0.1";
function confDir() { return process.env.ZDOS_PROMO_CONF || "/etc/zdos-promo"; }
function stateDir() { return process.env.STATE_DIRECTORY || "/var/lib/zdos-promo"; }
function firmaUrl() { return process.env.FIRMA_URL || "http://127.0.0.1:8905"; }
const CORS_ORIGINS = new Set([
  "https://x-zdos.it", "https://www.x-zdos.it",
  "https://zdesk.x-zdos.it", "https://zdesk.x-zdos.it/",
]);

const ALPHA = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58enc(buf) {
  const bytes = Buffer.from(buf);
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const size = Math.ceil(bytes.length * 1.3656) + 1;
  const b = new Uint8Array(size);
  for (const byte of bytes) {
    let c = byte;
    for (let j = size - 1; j >= 0; j--) { c += 256 * b[j]; b[j] = c % 58; c = Math.floor(c / 58); }
  }
  let i = b.findIndex((x) => x !== 0);
  if (i < 0) i = size;
  return "1".repeat(zeros) + Array.from(b.slice(i)).map((x) => ALPHA[x]).join("");
}
function b58dec(s) {
  if (typeof s !== "string" || !s || /[^1-9A-HJ-NP-Za-km-z]/.test(s)) return null;
  let zeros = 0;
  while (zeros < s.length && s[zeros] === "1") zeros++;
  const size = Math.ceil(s.length * 0.733) + 1;
  const b = new Uint8Array(size);
  for (const ch of s) {
    const val = ALPHA.indexOf(ch);
    if (val < 0) return null;
    let c = val;
    for (let j = size - 1; j >= 0; j--) { c += 58 * b[j]; b[j] = c % 256; c = Math.floor(c / 256); }
  }
  let i = b.findIndex((x) => x !== 0);
  if (i < 0) i = size;
  return Buffer.concat([Buffer.alloc(zeros), Buffer.from(b.slice(i))]);
}
function isPubkey(s) {
  const b = b58dec(s);
  return !!(b && b.length === 32);
}
function newRef() {
  return b58enc(crypto.generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "der" }).slice(-32));
}

function nowMs() { return Date.now(); }
function iso(t = nowMs()) { return new Date(t).toISOString(); }
function dayRome(t = nowMs()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
}
function send(res, code, obj, extra) {
  const cors = res._cors || {};
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...cors,
    ...extra,
  });
  res.end(body);
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    req.on("data", (c) => { n += c.length; if (n > 16_384) { reject(Object.assign(new Error("corpo troppo grande"), { code: 413 })); req.destroy(); return; } chunks.push(c); });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch { reject(Object.assign(new Error("json non valido"), { code: 400 })); }
    });
    req.on("error", () => reject(Object.assign(new Error("richiesta interrotta"), { code: 400 })));
  });
}

function loadConf() {
  const p = path.join(confDir(), "config.json");
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  const priceSol = Number(process.env.PROMO_PRICE || raw.priceSol || 0.05);
  const maxLive = Number(raw.maxLive || 3);
  const durationHours = Number(raw.durationHours || 24);
  const lsdMint = raw.lsdMint || "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP";
  const mainRecipient = String(process.env.PROMO_RECIPIENT || raw.recipient || "").trim();
  const mainRpc = process.env.PROMO_RPC || raw.rpc || "https://solana-rpc.publicnode.com";
  const dev = raw.devnet || {};
  return {
    priceSol, maxLive, durationHours, lsdMint,
    recipient: mainRecipient,
    rpc: mainRpc,
    network: "mainnet-beta",
    devnet: {
      recipient: String(process.env.PROMO_DEVNET_RECIPIENT || dev.recipient || "").trim(),
      rpc: process.env.PROMO_DEVNET_RPC || dev.rpc || "https://api.devnet.solana.com",
    },
  };
}
function netOf(conf, name) {
  if (name === "devnet") {
    return { network: "devnet", recipient: conf.devnet.recipient, rpc: conf.devnet.rpc, explorer: "https://explorer.solana.com" };
  }
  return { network: "mainnet-beta", recipient: conf.recipient, rpc: conf.rpc, explorer: "https://explorer.solana.com" };
}
function paymentsOn(n) { return isPubkey(n.recipient); }

let clickSalt;
function getSalt() {
  if (clickSalt) return clickSalt;
  const f = process.env.PROMO_CLICK_SALT || path.join(confDir(), "click.salt");
  try { clickSalt = fs.readFileSync(f); }
  catch { clickSalt = crypto.randomBytes(32); }
  return clickSalt;
}
function ipHash(ip, day) {
  return crypto.createHash("sha256").update(getSalt()).update("|").update(day).update("|").update(String(ip || "")).digest("hex");
}
function clientIp(req) {
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xff || String(req.headers["x-real-ip"] || req.socket.remoteAddress || "");
}

const BLOCK_HOSTS = [/pump\.fun$/i, /(^|\.)onlyfans\.com$/i, /(^|\.)pornhub\.com$/i, /(^|\.)xvideos\.com$/i, /(^|\.)xnxx\.com$/i];
const BLOCK_RE = new RegExp([
  "pump\\.?fun", "onlyfans", "pornhub", "xvideos", "xnxx",
  "escort", "incontri a pagamento", "sex\\s*cam", "camgirl", "hentai",
  "\\bporn[oa]?\\b", "\\bxxx\\b", "sesso esplicito",
  "child\\s*sex", "underage", "\\blolita\\b", "preteen", "csam", "minor[ei]?\\s+(nudi|sexy|porn)",
  "seed\\s*phrase", "private\\s*key", "recovery\\s*phrase", "fras[ei]\\s*di\\s*recupero",
  "wallet\\s*drain", "drainer",
  "raddoppia(?:re)? i (?:tuoi )?sol", "double your (?:sol|money|crypto)",
  "guaranteed (?:apr|return|profit|yield)", "rendimento garantito", "guadagno garantito",
  "risk[\\s-]*free", "senza rischio", "100x", "1000x",
  "send (?:your )?sol to", "airdrop gratis immediato", "connect to claim",
].join("|"), "i");

function moderate({ name, text, url, image }) {
  const errors = [];
  const n = String(name || "").trim();
  const t = String(text || "").trim();
  const u = String(url || "").trim();
  const img = String(image || "").trim();
  if (!n || n.length > 40) errors.push("nome: obbligatorio, massimo 40 caratteri");
  if (!t || t.length > 120) errors.push("testo: obbligatorio, massimo 120 caratteri");
  function httpsOk(s, label) {
    let parsed;
    try { parsed = new URL(s); } catch { errors.push(label + ": serve un indirizzo https valido"); return null; }
    if (parsed.protocol !== "https:") errors.push(label + ": solo https");
    if (parsed.username || parsed.password) errors.push(label + ": credenziali non ammesse");
    if (BLOCK_HOSTS.some((re) => re.test(parsed.hostname))) errors.push(label + ": dominio non ammesso");
    return parsed;
  }
  const pu = httpsOk(u, "link");
  if (img) httpsOk(img, "immagine");
  const blob = n + "\n" + t + "\n" + u + "\n" + img;
  if (BLOCK_RE.test(blob) || (pu && BLOCK_RE.test(pu.hostname + pu.pathname))) {
    errors.push("testo o link non ammessi dalle regole promo (niente 18+, truffe o pump.fun)");
  }
  return { ok: errors.length === 0, errori: errors, name: n, text: t, url: u, image: img || null };
}

async function rpc(url, method, params) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(12000),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message || "rpc");
  return j.result;
}

export async function kiraMint(rpcUrl, mint) {
  if (!isPubkey(mint)) return { ok: false, errore: "indirizzo mint non valido" };
  let acc;
  try { acc = await rpc(rpcUrl, "getAccountInfo", [mint, { encoding: "jsonParsed", commitment: "confirmed" }]); }
  catch (e) { return { ok: false, errore: "controllo K.I.R.A. non disponibile, riprova" }; }
  if (!acc || !acc.value) return { ok: false, errore: "mint non trovato sulla rete scelta" };
  const parsed = acc.value.data && acc.value.data.parsed;
  const info = parsed && parsed.info;
  if (!info) return { ok: false, errore: "conto non riconosciuto come mint" };
  const mintAuth = info.mintAuthority ?? null;
  const freezeAuth = info.freezeAuthority ?? null;
  const ok = mintAuth == null && freezeAuth == null;
  return {
    ok,
    programma: acc.value.owner,
    supply: info.supply,
    decimali: info.decimals,
    mintAuthority: mintAuth,
    freezeAuthority: freezeAuth,
    errore: ok ? null : "mint o freeze authority non revocata: lo spazio promo viene bloccato",
  };
}

function accountsOf(tx) {
  const msg = tx && tx.transaction && tx.transaction.message;
  if (!msg) return [];
  const keys = msg.accountKeys || [];
  return keys.map((k) => (typeof k === "string" ? k : k.pubkey)).filter(Boolean);
}
function transfersOf(tx) {
  const msg = tx && tx.transaction && tx.transaction.message;
  const out = [];
  const walk = (ixs, stack) => {
    for (const ix of ixs || []) {
      const inner = (stack && stack.innerInstructions || []).flatMap((x) => x.instructions || []);
      const parsed = ix.parsed;
      const pid = ix.programId || ix.program;
      if (parsed && parsed.type === "transfer" && (pid === "11111111111111111111111111111111" || ix.program === "system")) {
        out.push({ destination: parsed.info.destination, lamports: Number(parsed.info.lamports), source: parsed.info.source });
      }
    }
  };
  walk(msg && msg.instructions, tx.meta);
  if (tx.meta && tx.meta.innerInstructions) {
    for (const group of tx.meta.innerInstructions) walk(group.instructions, tx.meta);
  }
  return out;
}

export function paymentMatches(tx, { recipient, lamports, reference }) {
  if (!tx || (tx.meta && tx.meta.err)) return { ok: false, errore: "transazione fallita" };
  const accs = accountsOf(tx);
  if (reference && !accs.includes(reference)) return { ok: false, errore: "riferimento di pagamento assente" };
  const tr = transfersOf(tx).find((t) => t.destination === recipient && t.lamports >= lamports);
  if (!tr) return { ok: false, errore: "importo o destinatario non corrispondono" };
  return { ok: true, source: tr.source, lamports: tr.lamports };
}

async function findPayment(rpcUrl, { recipient, lamports, reference, afterSig }) {
  const sigs = await rpc(rpcUrl, "getSignaturesForAddress", [reference, { limit: 20 }]);
  for (const s of sigs || []) {
    if (s.err) continue;
    if (s.confirmationStatus && s.confirmationStatus !== "finalized" && s.confirmationStatus !== "confirmed") continue;
    const tx = await rpc(rpcUrl, "getTransaction", [s.signature, { encoding: "jsonParsed", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
    const m = paymentMatches(tx, { recipient, lamports, reference });
    if (m.ok) return { ok: true, signature: s.signature, ...m, finalized: !s.confirmationStatus || s.confirmationStatus === "finalized" };
  }
  return { ok: false, errore: afterSig || "pagamento non ancora trovato o non finalizzato" };
}

function stateFile() { return path.join(stateDir(), "state.json"); }
function emptyState() { return { bookings: [], clicks: {} }; }
function loadState() {
  try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); }
  catch { return emptyState(); }
}
function saveState(st) {
  const dir = stateDir();
  fs.mkdirSync(dir, { recursive: true });
  const tmp = stateFile() + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(st));
  fs.renameSync(tmp, stateFile());
}
let state;
function st() {
  if (!state) {
    state = loadState();
    if (!Array.isArray(st().bookings)) st().bookings = [];
    if (!st().clicks || typeof st().clicks !== "object") st().clicks = {};
  }
  return state;
}

function pruneClicks() {
  const keep = dayRome();
  const y = new Date(); y.setDate(y.getDate() - 2);
  const prev = dayRome(y.getTime());
  for (const k of Object.keys(st().clicks)) {
    if (!k.endsWith(":" + keep) && !k.endsWith(":" + prev)) delete st().clicks[k];
  }
}

function promote(conf) {
  const t = nowMs();
  let changed = false;
  for (const b of st().bookings) {
    if (b.status === "pending_payment" && b.payBy && Date.parse(b.payBy) < t) { b.status = "expired"; changed = true; }
    if (b.status === "live" && b.endsAt && Date.parse(b.endsAt) <= t) { b.status = "ended"; changed = true; }
  }
  const liveN = st().bookings.filter((b) => b.status === "live").length;
  let free = Math.max(0, conf.maxLive - liveN);
  if (free) {
    const q = st().bookings.filter((b) => b.status === "queued").sort((a, b) => Date.parse(a.paidAt || a.createdAt) - Date.parse(b.paidAt || b.createdAt));
    for (const b of q) {
      if (free <= 0) break;
      const start = t;
      b.status = "live";
      b.liveAt = iso(start);
      b.endsAt = iso(start + conf.durationHours * 3600_000);
      free--; changed = true;
    }
  }
  if (changed) saveState(st());
}

function publicCard(b) {
  return {
    id: b.id,
    name: b.name,
    text: b.text,
    image: b.image,
    href: "/api/promo/r/" + b.id,
    mint: b.mint || null,
    liveAt: b.liveAt,
    endsAt: b.endsAt,
    clicks: b.clicks || 0,
    uniqueClicks: b.uniqueClicks || 0,
    network: b.network,
    sponsorizzato: true,
  };
}

const buckets = new Map();
function limited(ip, bucket, n, win = 60_000) {
  const k = bucket + ":" + ip;
  const t = nowMs();
  const arr = (buckets.get(k) || []).filter((x) => t - x < win);
  if (arr.length >= n) { buckets.set(k, arr); return true; }
  arr.push(t); buckets.set(k, arr); return false;
}

async function firmaSession(req) {
  try {
    const r = await fetch(firmaUrl() + "/api/firma/session", {
      headers: {
        cookie: req.headers.cookie || "",
        host: String(req.headers["x-forwarded-host"] || req.headers.host || ""),
        "x-real-ip": "127.0.0.1",
        authorization: req.headers.authorization || "",
      },
      signal: AbortSignal.timeout(5000),
    });
    return await r.json();
  } catch { return null; }
}

function corsFor(req) {
  const origin = String(req.headers.origin || "");
  if (!origin) return {};
  try {
    const o = new URL(origin);
    if (o.protocol === "https:" && (o.hostname === "x-zdos.it" || o.hostname.endsWith(".x-zdos.it"))) {
      return {
        "access-control-allow-origin": origin,
        "access-control-allow-credentials": "true",
        "access-control-allow-headers": "content-type, authorization",
        "access-control-allow-methods": "GET,POST,OPTIONS",
        vary: "Origin",
      };
    }
  } catch {}
  return {};
}

export function createHandler() {
  return async function handle(req, res) {
    const cors = corsFor(req);
    res._cors = cors;
    let u;
    try { u = new URL(req.url, "http://127.0.0.1"); } catch { return send(res, 400, { ok: false, errore: "url non valido" }); }
    const p = u.pathname.replace(/\/+$/, "") || "/";
    if (req.method === "OPTIONS") {
      res.writeHead(204, { ...cors, "access-control-max-age": "600" });
      return res.end();
    }
    let conf;
    try { conf = loadConf(); } catch (e) { return send(res, 500, { ok: false, errore: "configurazione non leggibile" }); }
    promote(conf);
    const ip = clientIp(req);

    if (req.method === "GET" && (p === "/api/promo/health" || p === "/health")) {
      return send(res, 200, { ok: true, servizio: "zdos-promo", versione: 1 });
    }
    if (req.method === "GET" && p === "/api/promo/config") {
      const mainOn = paymentsOn(netOf(conf, "mainnet-beta"));
      const devOn = paymentsOn(netOf(conf, "devnet"));
      return send(res, 200, {
        ok: true,
        priceSol: conf.priceSol,
        durationHours: conf.durationHours,
        maxLive: conf.maxLive,
        live: st().bookings.filter((b) => b.status === "live").length,
        queued: st().bookings.filter((b) => b.status === "queued").length,
        paymentsEnabled: mainOn,
        devnetEnabled: devOn,
        recipientSet: mainOn,
        lsdMint: conf.lsdMint,
        notaLsd: "paga in SOL; L$D in arrivo",
        contatto: "zdos.system@proton.me",
        regole: "/launcher/promo/regole/",
      });
    }
    if (req.method === "GET" && p === "/api/promo/live") {
      const list = st().bookings.filter((b) => b.status === "live").sort((a, b) => Date.parse(a.liveAt) - Date.parse(b.liveAt));
      return send(res, 200, { ok: true, sponsorizzato: true, slots: list.map(publicCard) });
    }
    if (req.method === "GET" && p.startsWith("/api/promo/slot/")) {
      const id = p.slice("/api/promo/slot/".length);
      const b = st().bookings.find((x) => x.id === id);
      if (!b || (b.status !== "live" && b.status !== "ended" && b.status !== "queued")) return send(res, 404, { ok: false, errore: "spazio non trovato" });
      return send(res, 200, { ok: true, ...publicCard(b), status: b.status });
    }
    if (req.method === "GET" && p.startsWith("/api/promo/r/")) {
      if (limited(ip, "click", 60, 60_000)) return send(res, 429, { ok: false, errore: "troppe richieste" });
      const id = p.slice("/api/promo/r/".length);
      const b = st().bookings.find((x) => x.id === id && x.status === "live");
      if (!b) return send(res, 404, { ok: false, errore: "spazio non attivo" });
      const day = dayRome();
      const h = ipHash(ip, day);
      const key = b.id + ":" + h + ":" + day;
      if (!st().clicks[key]) {
        st().clicks[key] = iso();
        b.uniqueClicks = (b.uniqueClicks || 0) + 1;
      }
      b.clicks = (b.clicks || 0) + 1;
      pruneClicks();
      saveState(st());
      res.writeHead(302, { location: b.url, "cache-control": "no-store", "referrer-policy": "no-referrer", ...cors });
      return res.end();
    }
    if (req.method === "POST" && p === "/api/promo/check") {
      if (limited(ip, "check", 30)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra un minuto" });
      let body; try { body = await readJson(req); } catch (e) { return send(res, e.code || 400, { ok: false, errore: e.message }); }
      const mod = moderate(body);
      const network = body.network === "devnet" ? "devnet" : "mainnet-beta";
      const n = netOf(conf, network);
      let kira = null;
      const mint = String(body.mint || "").trim();
      if (mint) kira = await kiraMint(n.rpc, mint);
      const ok = mod.ok && (!mint || (kira && kira.ok));
      return send(res, 200, { ok, moderazione: mod, kira, network });
    }
    if (req.method === "GET" && p === "/api/promo/session") {
      const s = await firmaSession(req);
      if (!s || !s.autenticato) return send(res, 200, { ok: true, autenticato: false });
      return send(res, 200, { ok: true, autenticato: true, address: s.address });
    }
    if (req.method === "GET" && p === "/api/promo/mine") {
      const s = await firmaSession(req);
      if (!s || !s.autenticato) return send(res, 401, { ok: false, errore: "collega prima Phantom (firma di accesso, nessuna spesa)" });
      const list = st().bookings.filter((b) => b.wallet === s.address).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return send(res, 200, { ok: true, bookings: list.map((b) => ({ ...publicCard(b), status: b.status, reference: b.reference, payUrl: b.payUrl, sig: b.sig || null, payBy: b.payBy })) });
    }
    if (req.method === "POST" && p === "/api/promo/book") {
      if (limited(ip, "book", 10)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra un minuto" });
      const s = await firmaSession(req);
      if (!s || !s.autenticato || !isPubkey(s.address)) return send(res, 401, { ok: false, errore: "collega prima Phantom (firma di accesso, nessuna spesa)" });
      let body; try { body = await readJson(req); } catch (e) { return send(res, e.code || 400, { ok: false, errore: e.message }); }
      const network = body.network === "devnet" ? "devnet" : "mainnet-beta";
      const n = netOf(conf, network);
      if (!paymentsOn(n)) return send(res, 503, { ok: false, errore: "Pagamenti in attivazione", code: "payments_off" });
      const mod = moderate(body);
      if (!mod.ok) return send(res, 400, { ok: false, errore: mod.errori.join("; "), moderazione: mod });
      const mint = String(body.mint || "").trim() || null;
      let kira = null;
      if (mint) {
        kira = await kiraMint(n.rpc, mint);
        if (!kira.ok) return send(res, 400, { ok: false, errore: kira.errore, kira });
      }
      const open = st().bookings.filter((b) => b.wallet === s.address && (b.status === "pending_payment" || b.status === "queued" || b.status === "live") && b.network === n.network);
      if (open.length >= 3) return send(res, 400, { ok: false, errore: "hai già tre spazi aperti su questa rete" });
      const reference = newRef();
      const lamports = Math.round(conf.priceSol * 1_000_000_000);
      const id = crypto.randomBytes(16).toString("hex");
      const payUrl = "solana:" + n.recipient +
        "?amount=" + String(conf.priceSol) +
        "&reference=" + reference +
        "&label=" + encodeURIComponent("ZDOS Promo 24h") +
        "&message=" + encodeURIComponent("Spazio sponsorizzato 24h · " + mod.name);
      const rec = {
        id, name: mod.name, text: mod.text, url: mod.url, image: mod.image, mint, kira,
        wallet: s.address, network: n.network, recipient: n.recipient, reference,
        amountLamports: lamports, priceSol: conf.priceSol,
        status: "pending_payment", createdAt: iso(), payBy: iso(nowMs() + 45 * 60_000),
        payUrl, clicks: 0, uniqueClicks: 0,
      };
      st().bookings.push(rec);
      saveState(st());
      return send(res, 200, {
        ok: true, id, reference, payUrl, amountLamports: lamports, priceSol: conf.priceSol,
        recipient: n.recipient, network: n.network, payBy: rec.payBy,
        nota: n.network === "devnet" ? "Pagamento di prova su devnet (nessun fondo reale)." : "Paghi " + String(conf.priceSol).replace(".", ",") + " SOL reali. Lo spazio va in onda solo dopo la conferma sulla chain.",
      });
    }
    if (req.method === "POST" && p === "/api/promo/confirm") {
      if (limited(ip, "confirm", 20)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra un minuto" });
      let body; try { body = await readJson(req); } catch (e) { return send(res, e.code || 400, { ok: false, errore: e.message }); }
      const b = st().bookings.find((x) => x.id === String(body.id || ""));
      if (!b) return send(res, 404, { ok: false, errore: "prenotazione non trovata" });
      if (b.status === "live" || b.status === "queued") return send(res, 200, { ok: true, status: b.status, liveAt: b.liveAt, endsAt: b.endsAt, sig: b.sig, card: publicCard(b) });
      if (b.status !== "pending_payment") return send(res, 400, { ok: false, errore: "prenotazione non in attesa di pagamento", status: b.status });
      const n = netOf(conf, b.network === "devnet" ? "devnet" : "mainnet-beta");
      let found;
      try { found = await findPayment(n.rpc, { recipient: b.recipient, lamports: b.amountLamports, reference: b.reference }); }
      catch (e) { return send(res, 503, { ok: false, errore: "verifica sulla chain non disponibile, riprova" }); }
      if (!found.ok) return send(res, 202, { ok: false, inAttesa: true, errore: found.errore });
      if (!found.finalized) return send(res, 202, { ok: false, inAttesa: true, errore: "transazione vista, in attesa di finalizzazione" });
      b.sig = found.signature;
      b.paidAt = iso();
      b.payer = found.source;
      const liveN = st().bookings.filter((x) => x.status === "live").length;
      if (liveN < conf.maxLive) {
        b.status = "live";
        b.liveAt = b.paidAt;
        b.endsAt = iso(nowMs() + conf.durationHours * 3600_000);
      } else {
        b.status = "queued";
      }
      saveState(st());
      return send(res, 200, { ok: true, status: b.status, liveAt: b.liveAt, endsAt: b.endsAt, sig: b.sig, card: publicCard(b) });
    }
    return send(res, 404, { ok: false, errore: "non trovato" });
  };
}

if (process.argv[1] && path.basename(process.argv[1]) === "server.mjs") {
  fs.mkdirSync(stateDir(), { recursive: true });
  const handle = createHandler();
  http.createServer(handle).listen(PORT, HOST, () => console.log("[zdos-promo] in ascolto su " + HOST + ":" + PORT));
}
