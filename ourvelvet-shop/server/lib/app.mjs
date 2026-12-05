// Velvet Shop · gestore HTTP. © 2026 ZDOS1.3 · P.IVA 11040550961
// Ascolta solo su 127.0.0.1. Identità: sessione della firma wallet OurVelvet (zdos-firma).
// Pagamenti: Stripe tramite zdos-pay (solo prodotti ZDOS1.3 finché Stripe Connect non è attivo)
// e Solana Pay non custodial (chi compra paga direttamente il creator e, nella stessa transazione, la commissione ZDOS1.3).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pipeline } from "node:stream/promises";
import QRCode from "qrcode";
import * as sol from "./solana.mjs";
import { checkText, RULES } from "./rules.mjs";

const WALLET_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const HANDLE_RE = /^[a-z0-9_]{3,24}$/;
const ID_RE = /^[a-z0-9]{10}$/;
const RESERVED = new Set(["admin", "staff", "shop", "api", "vendi", "libreria", "termini", "ourvelvet", "velvet", "zdos", "zdos13", "zdos1_3", "support", "help", "root", "moderazione", "ufficiale", "official"]);
const TIPI = {
  audio: ["mp3", "wav", "ogg", "flac", "m4a"],
  immagine: ["png", "jpg", "jpeg", "webp"],
  pdf: ["pdf"],
  preset: ["cube", "xmp", "lrtemplate", "fxp", "fxb", "vstpreset", "syx", "json", "txt"],
  zip: ["zip"],
};
const EXT_TIPO = Object.fromEntries(Object.entries(TIPI).flatMap(([t, l]) => l.map((e) => [e, t])));
const MIME = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", flac: "audio/flac", m4a: "audio/mp4", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", pdf: "application/pdf", zip: "application/zip" };
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const rid = (n = 10) => { const a = "abcdefghijkmnpqrstuvwxyz23456789"; const b = crypto.randomBytes(n); let s = ""; for (let i = 0; i < n; i++) s += a[b[i] % a.length]; return s; };
const clean = (s, max) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);

function magicOk(ext, head) {
  const h = head, s = (a, b) => h.subarray(a, b).toString("latin1");
  switch (ext) {
    case "png": return h[0] === 0x89 && s(1, 4) === "PNG";
    case "jpg": case "jpeg": return h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
    case "webp": return s(0, 4) === "RIFF" && s(8, 12) === "WEBP";
    case "pdf": return s(0, 5) === "%PDF-";
    case "zip": return h[0] === 0x50 && h[1] === 0x4b && (h[2] === 3 || h[2] === 5) ;
    case "wav": return s(0, 4) === "RIFF" && s(8, 12) === "WAVE";
    case "ogg": return s(0, 4) === "OggS";
    case "flac": return s(0, 4) === "fLaC";
    case "m4a": return s(4, 8) === "ftyp";
    case "mp3": return s(0, 3) === "ID3" || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0);
    default: // preset: niente eseguibili né script
      return !(s(0, 2) === "MZ" || s(0, 4) === "\x7fELF" || s(0, 2) === "#!" || (h[0] === 0xcf && h[1] === 0xfa));
  }
}

export function createApp(deps) {
  const { db, dataDir, confDir, firmaSession, payInternal } = deps;
  const now = deps.now || (() => Date.now());
  const log = deps.log || ((...a) => console.log("[zdos-shop]", ...a));
  const solImpl = deps.sol || sol;
  const filesDir = path.join(dataDir, "files"), coversDir = path.join(dataDir, "covers"), tmpDir = path.join(dataDir, "tmp");
  for (const d of [filesDir, coversDir, tmpDir]) fs.mkdirSync(d, { recursive: true });

  // ---- configurazione (riletta quando cambia il file) ----
  const cache = new Map();
  function readCached(name, parse, fallback) {
    const f = path.join(confDir, name);
    try { const st = fs.statSync(f); const c = cache.get(f); if (c && c.m === st.mtimeMs) return c.v; const v = parse(fs.readFileSync(f, "utf8")); cache.set(f, { m: st.mtimeMs, v }); return v; }
    catch { return fallback; }
  }
  function conf() {
    return readCached("config.json", (t) => {
      const j = JSON.parse(t);
      const fee = Number.isInteger(j.fee_bps) && j.fee_bps >= 0 && j.fee_bps <= 3000 ? j.fee_bps : 500;
      return {
        site: typeof j.site === "string" ? j.site : "ourvelvet.online",
        fee_bps: fee,
        fee_wallet: sol.isPubkey(j.fee_wallet) ? j.fee_wallet : "",
        solana_pay: j.solana_pay === "attivo" ? "attivo" : "in_attesa",
        stripe: j.stripe === "attivo" ? "attivo" : "spento",
        connect: j.connect === true,
        official_wallets: Array.isArray(j.official_wallets) ? j.official_wallets.filter((w) => WALLET_RE.test(w)) : [],
        rpc_url: typeof j.rpc_url === "string" && /^https:\/\//.test(j.rpc_url) ? j.rpc_url : "https://api.mainnet-beta.solana.com",
        max_file_mb: Number.isInteger(j.max_file_mb) && j.max_file_mb > 0 && j.max_file_mb <= 200 ? j.max_file_mb : 50,
      };
    }, { site: "ourvelvet.online", fee_bps: 500, fee_wallet: "", solana_pay: "in_attesa", stripe: "spento", connect: false, official_wallets: [], rpc_url: "https://api.mainnet-beta.solana.com", max_file_mb: 50 });
  }
  const secret = (name) => readCached(name, (t) => { const v = t.trim(); if (v.length < 32) throw new Error("corto"); return v; }, null);
  let conn = null, connUrl = "";
  const connection = () => { const u = conf().rpc_url; if (!conn || connUrl !== u) { conn = (deps.makeConnection || sol.makeConnection)(u); connUrl = u; } return conn; };
  const solanaReady = (c = conf()) => c.solana_pay === "attivo" && !!c.fee_wallet;

  // ---- HTTP util ----
  const H = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Type": "application/json; charset=utf-8" };
  function send(res, code, obj, extra = {}) { res.writeHead(code, { ...H, ...extra }); res.end(JSON.stringify(obj)); }
  const fail = (res, code, errore, extra) => send(res, code, { ok: false, errore }, extra);
  const buckets = new Map();
  function limited(key, max, win = 60000) { const t = now(); const b = buckets.get(key); if (!b || b.r < t) { buckets.set(key, { n: 1, r: t + win }); return false; } return ++b.n > max; }
  setInterval(() => { const t = now(); for (const [k, v] of buckets) if (v.r < t) buckets.delete(k); }, 60000).unref?.();
  const ipOf = (req) => String(req.headers["x-real-ip"] || req.socket.remoteAddress || "?");
  const isInternal = (req) => !req.headers["x-real-ip"] && !req.headers["x-forwarded-for"];
  function readBody(req, max) {
    return new Promise((resolve, reject) => {
      const chunks = []; let n = 0;
      req.on("data", (c) => { n += c.length; if (n > max) { reject(Object.assign(new Error("corpo troppo grande"), { code: 413 })); req.destroy(); } else chunks.push(c); });
      req.on("end", () => resolve(Buffer.concat(chunks))); req.on("error", reject);
    });
  }
  async function readJson(req, max = 16384) { const b = await readBody(req, max); try { return JSON.parse(b.toString("utf8") || "{}"); } catch { throw Object.assign(new Error("JSON non valido"), { code: 400 }); } }
  function originOk(req) { const o = req.headers.origin; if (!o) return true; const s = conf().site; return o === "https://" + s || o === "https://www." + s; }

  // ---- modelli ----
  const creatorOf = (w) => db.prepare("SELECT * FROM creators WHERE wallet=?").get(w);
  const productRow = (id) => db.prepare("SELECT * FROM products WHERE id=?").get(id);
  function soldOrHeld(pid) {
    return Number(db.prepare("SELECT COUNT(*) n FROM orders WHERE product_id=? AND (stato='pagato' OR (stato='in_attesa' AND scade_il>?))").get(pid, iso(now())).n);
  }
  function methodsFor(p, c, cf = conf()) {
    const free = p.prezzo_cent === 0;
    const stripe = !free || p.pwyw ? (cf.stripe === "attivo" && (c.ufficiale === 1 || (cf.connect && /^acct_/.test(c.stripe_account || "")))) : false;
    const payout = c.payout_wallet && sol.isPubkey(c.payout_wallet);
    const paid = !free || !!p.pwyw;
    const solana = paid && solanaReady(cf) && !!payout;
    return { gratis: free, stripe: !!stripe, solana, solana_in_attesa: paid && !solanaReady(cf) };
  }
  function publicProduct(p, c, opts = {}) {
    const m = methodsFor(p, c);
    const left = p.quantita == null ? null : Math.max(0, p.quantita - soldOrHeld(p.id));
    return {
      id: p.id, titolo: p.titolo, descrizione: p.descrizione, tipo: p.tipo, tags: JSON.parse(p.tags || "[]"),
      prezzo_cent: p.prezzo_cent, pwyw: !!p.pwyw, quantita: p.quantita, rimasti: left, esaurito: left === 0,
      cover: p.cover ? "/api/shop/cover/" + p.id + "?v=" + encodeURIComponent(p.aggiornato_il) : null,
      file: p.file_nome ? { nome: p.file_nome, size: p.file_size, ext: path.extname(p.file_nome).slice(1).toLowerCase() } : null,
      demo: !!p.demo, stato: opts.owner ? p.stato : undefined, nota_mod: opts.owner ? p.nota_mod : undefined,
      creator: { handle: c.handle, nome: c.nome, ufficiale: !!c.ufficiale },
      metodi: m, vendibile: m.gratis || m.stripe || m.solana,
      aggiornato_il: p.aggiornato_il,
    };
  }
  const publicCreator = (c) => ({ handle: c.handle, nome: c.nome, bio: c.bio, ufficiale: !!c.ufficiale, dal: c.creato_il.slice(0, 10) });

  async function me(req) {
    const s = await firmaSession(req);
    if (!s || !s.autenticato || !WALLET_RE.test(String(s.address || ""))) return null;
    return s.address;
  }

  // ---- ordini ----
  function expireOld() {
    db.prepare("UPDATE orders SET stato='scaduto' WHERE stato='in_attesa' AND scade_il<?").run(iso(now() - 10 * 60000)); // 10 min di tolleranza per conferme tardive
  }
  function markPaid(o, extra = {}) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const r = db.prepare("UPDATE orders SET stato='pagato', pagato_il=?, sol_sig=COALESCE(?, sol_sig) WHERE id=? AND stato IN ('in_attesa','scaduto')").run(iso(now()), extra.sig || null, o.id);
      if (Number(r.changes) === 1) {
        if (o.codice) db.prepare("UPDATE codes SET usi=usi+1 WHERE creator_wallet=? AND codice=?").run(o.creator_wallet, o.codice);
        const c = creatorOf(o.creator_wallet);
        const stato = o.metodo === "gratis" ? null : c && c.ufficiale ? "piattaforma" : o.metodo === "solana" ? "pagato_onchain" : "in_preparazione";
        if (stato) db.prepare("INSERT OR IGNORE INTO ledger (order_id, creator_wallet, metodo, lordo_cent, fee_cent, netto_cent, stato, nota, creato_il) VALUES (?,?,?,?,?,?,?,?,?)")
          .run(o.id, o.creator_wallet, o.metodo, o.importo_cent, o.fee_cent, o.importo_cent - o.fee_cent, stato,
            stato === "pagato_onchain" ? "pagato direttamente al wallet del creator: " + (extra.sig || "") : stato === "in_preparazione" ? "pagamento al creator tramite Stripe Connect" : "vendita ZDOS1.3", iso(now()));
      }
      db.exec("COMMIT");
    } catch (e) { try { db.exec("ROLLBACK"); } catch {} throw e; }
  }
  async function refreshOrder(o) {
    if (o.stato !== "in_attesa" && o.stato !== "scaduto") return o;
    if (o.metodo === "stripe" && payInternal) {
      try {
        const st = await payInternal.status(o.id);
        if (st && st.stato === "pagato" && Number(st.importo_cent) === o.importo_cent && st.session_id === o.stripe_session) markPaid(o);
      } catch (e) { log("stato stripe non disponibile:", String(e.message).slice(0, 120)); }
    } else if (o.metodo === "solana" && o.sol_quote) {
      try {
        const q = JSON.parse(o.sol_quote);
        const sig = await solImpl.findPayment(connection(), q);
        if (sig) markPaid(o, { sig });
      } catch (e) { log("verifica solana non riuscita:", String(e.message).slice(0, 120)); }
    }
    return db.prepare("SELECT * FROM orders WHERE id=?").get(o.id);
  }
  function orderOut(o) {
    const p = productRow(o.product_id);
    return { id: o.id, stato: o.stato, metodo: o.metodo, importo_cent: o.importo_cent, sconto_cent: o.sconto_cent, creato_il: o.creato_il, pagato_il: o.pagato_il, scade_il: o.scade_il,
      prodotto: p ? { id: p.id, titolo: p.titolo, tipo: p.tipo, file: p.file_nome } : null,
      solana: o.metodo === "solana" && o.sol_quote ? (() => { const q = JSON.parse(o.sol_quote); return { token: q.token, totale: q.total, decimali: sol.TOKENS[q.token].decimals, reference: q.reference, firma: o.sol_sig || null }; })() : undefined };
  }

  // ---- download firmati ----
  function signDl(orderId, ttlMs = 10 * 60000) {
    const exp = Math.floor((now() + ttlMs) / 1000);
    const body = Buffer.from(JSON.stringify({ o: orderId, e: exp })).toString("base64url");
    const mac = crypto.createHmac("sha256", secret("dl.secret") || "").update(body).digest("base64url");
    return body + "." + mac;
  }
  function verifyDl(t) {
    const k = secret("dl.secret"); if (!k) return null;
    const [body, mac] = String(t || "").split(".");
    if (!body || !mac) return null;
    const exp = crypto.createHmac("sha256", k).update(body).digest("base64url");
    const a = Buffer.from(exp), b = Buffer.from(mac);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try { const j = JSON.parse(Buffer.from(body, "base64url")); if (!ID_RE.test(j.o) || j.e * 1000 < now()) return null; return j; } catch { return null; }
  }
  function streamFile(res, p, attachment = true) {
    const st = fs.statSync(p.file_path);
    const safe = p.file_nome.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 100) || "file";
    res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": st.size, "Content-Disposition": (attachment ? "attachment" : "inline") + `; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(p.file_nome)}`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" });
    fs.createReadStream(p.file_path).pipe(res);
  }

  // ---- upload grezzo (PUT, corpo = file) ----
  async function receiveUpload(req, maxBytes, allowExt) {
    const name = clean(decodeURIComponent(String(req.headers["x-file-name"] || "")), 120);
    const ext = path.extname(name).slice(1).toLowerCase();
    if (!name || !allowExt.includes(ext)) throw Object.assign(new Error("tipo di file non ammesso (" + (allowExt.join(", ")) + ")"), { code: 415 });
    const len = Number(req.headers["content-length"] || 0);
    if (!len) throw Object.assign(new Error("file vuoto o dimensione mancante"), { code: 411 });
    if (len > maxBytes) throw Object.assign(new Error("file troppo grande (max " + Math.round(maxBytes / 1048576) + " MB)"), { code: 413 });
    const tmp = path.join(tmpDir, rid(16));
    const hash = crypto.createHash("sha256"); let n = 0; let head = null;
    const out = fs.createWriteStream(tmp, { mode: 0o600 });
    try {
      await pipeline(req, async function* (src) { for await (const c of src) { n += c.length; if (n > maxBytes) throw Object.assign(new Error("file troppo grande"), { code: 413 }); if (!head) head = Buffer.from(c.subarray(0, 16)); else if (head.length < 16) head = Buffer.concat([head, c.subarray(0, 16 - head.length)]); hash.update(c); yield c; } }, out);
    } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
    if (!head || !magicOk(ext, head)) { try { fs.unlinkSync(tmp); } catch {} throw Object.assign(new Error("il contenuto non corrisponde all'estensione ." + ext), { code: 415 }); }
    return { tmp, name, ext, size: n, sha256: hash.digest("hex") };
  }

  // ---- validazione prodotto ----
  function parseProductInput(b, cur) {
    const out = {};
    if (b.titolo !== undefined) { out.titolo = clean(b.titolo, 80); if (out.titolo.length < 3) throw new Error("titolo: almeno 3 caratteri"); }
    if (b.descrizione !== undefined) out.descrizione = clean(b.descrizione, 2000);
    if (b.tags !== undefined) {
      const t = (Array.isArray(b.tags) ? b.tags : String(b.tags).split(",")).map((x) => clean(x, 24).toLowerCase().replace(/[^a-z0-9àèéìòù _-]/g, "")).filter(Boolean);
      out.tags = JSON.stringify([...new Set(t)].slice(0, 8));
    }
    if (b.prezzo_cent !== undefined) {
      const v = Number(b.prezzo_cent);
      if (!Number.isInteger(v) || v < 0 || v > 50000) throw new Error("prezzo tra 0 e 500 €");
      if (v > 0 && v < 100) throw new Error("prezzo minimo 1 € (oppure gratis)");
      out.prezzo_cent = v;
    }
    if (b.pwyw !== undefined) out.pwyw = b.pwyw ? 1 : 0;
    if (b.quantita !== undefined) {
      if (b.quantita === null || b.quantita === "") out.quantita = null;
      else { const q = Number(b.quantita); if (!Number.isInteger(q) || q < 1 || q > 100000) throw new Error("quantità tra 1 e 100000, oppure illimitata"); out.quantita = q; }
    }
    const why = checkText(out.titolo ?? cur?.titolo, out.descrizione ?? cur?.descrizione, out.tags ?? cur?.tags);
    if (why) throw new Error("Non pubblicabile: " + why + ".");
    return out;
  }

  // ---- Stripe via zdos-pay ----
  async function stripeStart(o, p, c) {
    const cf = conf();
    const connect = cf.connect && !c.ufficiale && /^acct_/.test(c.stripe_account || "") ? { destination: c.stripe_account, application_fee_cent: o.fee_cent } : null;
    return payInternal.session({ order: o.id, nome: p.titolo, importo_cent: o.importo_cent, connect });
  }

  // ======================= ROUTER =======================
  async function api(req, res, url, p, m) {
    const ip = ipOf(req);
    if (limited("ip:" + ip, 240)) return fail(res, 429, "troppe richieste, riprova tra un minuto");
    const mutating = m !== "GET" && m !== "HEAD";
    if (mutating && !originOk(req)) return fail(res, 403, "origine non ammessa");

    if (m === "GET" && p === "/api/shop/health") return send(res, 200, { ok: true, servizio: "zdos-shop", versione: 1 });
    if (m === "GET" && p === "/api/shop/config") {
      const cf = conf();
      return send(res, 200, { ok: true, nome: "Velvet Shop", fee_percento: cf.fee_bps / 100, stripe: cf.stripe, connect: cf.connect ? "attivo" : "in_preparazione", solana_pay: solanaReady(cf) ? "attivo" : "in_attesa_conferma", max_file_mb: cf.max_file_mb, tipi: TIPI, regole: RULES });
    }
    if (m === "GET" && p === "/api/shop/products") {
      const tipo = url.searchParams.get("tipo") || "", q = clean(url.searchParams.get("q"), 60).toLowerCase(), tag = clean(url.searchParams.get("tag"), 24).toLowerCase();
      let rows = db.prepare("SELECT p.*, c.handle, c.nome, c.ufficiale, c.payout_wallet, c.stripe_account, c.bio, c.creato_il AS c_creato, c.stato AS c_stato FROM products p JOIN creators c ON c.wallet=p.creator_wallet WHERE p.stato='approvato' AND c.stato='attivo' ORDER BY p.demo ASC, p.aggiornato_il DESC LIMIT 200").all();
      if (TIPI[tipo]) rows = rows.filter((r) => r.tipo === tipo);
      if (tag) rows = rows.filter((r) => JSON.parse(r.tags).includes(tag));
      if (q) rows = rows.filter((r) => (r.titolo + " " + r.descrizione + " " + r.tags + " " + r.handle).toLowerCase().includes(q));
      return send(res, 200, { ok: true, prodotti: rows.map((r) => publicProduct(r, { handle: r.handle, nome: r.nome, ufficiale: r.ufficiale, payout_wallet: r.payout_wallet, stripe_account: r.stripe_account })) });
    }
    let mm;
    if (m === "GET" && (mm = /^\/api\/shop\/p\/([a-z0-9]{10})$/.exec(p))) {
      const pr = productRow(mm[1]); if (!pr) return fail(res, 404, "prodotto non trovato");
      const c = creatorOf(pr.creator_wallet);
      const w = await me(req);
      const owner = w && w === pr.creator_wallet;
      if (!owner && (pr.stato !== "approvato" || c.stato !== "attivo")) return fail(res, 404, "prodotto non trovato");
      return send(res, 200, { ok: true, prodotto: publicProduct(pr, c, { owner }), creator: publicCreator(c), anteprima: owner && pr.stato !== "approvato" });
    }
    if (m === "GET" && (mm = /^\/api\/shop\/c\/([a-z0-9_]{3,24})$/.exec(p))) {
      const c = db.prepare("SELECT * FROM creators WHERE handle=? AND stato='attivo'").get(mm[1]);
      if (!c) return fail(res, 404, "creator non trovato");
      const rows = db.prepare("SELECT * FROM products WHERE creator_wallet=? AND stato='approvato' ORDER BY aggiornato_il DESC").all(c.wallet);
      return send(res, 200, { ok: true, creator: publicCreator(c), prodotti: rows.map((r) => publicProduct(r, c)) });
    }
    if (m === "GET" && (mm = /^\/api\/shop\/cover\/([a-z0-9]{10})$/.exec(p))) {
      const pr = productRow(mm[1]); if (!pr || !pr.cover) return fail(res, 404, "nessuna copertina");
      if (pr.stato !== "approvato") { const w = await me(req); if (w !== pr.creator_wallet) return fail(res, 404, "nessuna copertina"); }
      const f = path.join(coversDir, pr.cover); const ext = path.extname(f).slice(1);
      try { const st = fs.statSync(f); res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Content-Length": st.size, "Cache-Control": pr.stato === "approvato" ? "public, max-age=86400" : "private, no-store", "X-Content-Type-Options": "nosniff" }); fs.createReadStream(f).pipe(res); }
      catch { fail(res, 404, "nessuna copertina"); }
      return;
    }
    // Solana Pay transaction request (chiamato dal wallet, senza cookie)
    if (p === "/api/shop/solana/tx") {
      const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
      const o = db.prepare("SELECT * FROM orders WHERE id=? AND metodo='solana'").get(String(url.searchParams.get("o") || ""));
      if (m === "GET") return send(res, 200, { label: "Velvet Shop · ZDOS1.3", icon: "https://" + conf().site + "/assets/vz-ov.png" }, cors);
      if (m !== "POST") return fail(res, 405, "metodo non ammesso", cors);
      if (!o || o.stato !== "in_attesa" || Date.parse(o.scade_il) < now()) return fail(res, 400, "ordine non valido o scaduto", cors);
      if (!solanaReady()) return fail(res, 503, "Solana Pay in attesa di conferma", cors);
      let b; try { b = await readJson(req, 2048); } catch (e) { return fail(res, e.code || 400, e.message, cors); }
      if (!sol.isPubkey(b.account)) return fail(res, 400, "account non valido", cors);
      if (limited("soltx:" + o.id, 20)) return fail(res, 429, "troppe richieste", cors);
      try {
        const tx = await solImpl.buildTransaction(connection(), b.account, JSON.parse(o.sol_quote), o.id);
        const pr = productRow(o.product_id);
        return send(res, 200, { transaction: tx, message: "Velvet Shop: " + (pr ? pr.titolo.slice(0, 60) : "ordine " + o.id) }, cors);
      } catch (e) { log("tx solana:", String(e.message).slice(0, 160)); return fail(res, 502, "transazione non costruita, riprova", cors); }
    }
    if (m === "GET" && p === "/api/shop/solana/qr") {
      const o = db.prepare("SELECT id, stato FROM orders WHERE id=? AND metodo='solana'").get(String(url.searchParams.get("o") || ""));
      if (!o) return fail(res, 404, "ordine non trovato");
      const link = "solana:" + encodeURIComponent("https://" + conf().site + "/api/shop/solana/tx?o=" + o.id);
      const svg = await QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#14060d", light: "#ffffff" } });
      res.writeHead(200, { "Content-Type": "image/svg+xml", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }); return res.end(svg);
    }
    if (m === "GET" && p === "/api/shop/dl") {
      const t = verifyDl(url.searchParams.get("t"));
      if (!t) return fail(res, 403, "link scaduto o non valido: torna alla libreria e generane uno nuovo");
      const o = db.prepare("SELECT * FROM orders WHERE id=? AND stato='pagato'").get(t.o);
      const pr = o && productRow(o.product_id);
      if (!pr || !pr.file_path || !fs.existsSync(pr.file_path)) return fail(res, 404, "file non disponibile");
      if (limited("dl:" + o.id, 30, 3600000)) return fail(res, 429, "troppi download per questo ordine, riprova tra un'ora");
      return streamFile(res, pr);
    }

    // ---------- da qui serve la firma ----------
    const w = await me(req);
    if (m === "GET" && p === "/api/shop/me") {
      if (!w) return send(res, 200, { ok: true, autenticato: false });
      const c = creatorOf(w);
      return send(res, 200, { ok: true, autenticato: true, wallet: w, ufficiale_ammesso: conf().official_wallets.includes(w),
        creator: c ? { ...publicCreator(c), payout_wallet: c.payout_wallet, stripe_account: c.stripe_account ? "collegato" : null, stato: c.stato } : null });
    }
    if (!w) return fail(res, 401, "Accedi con il wallet (firma, nessuna spesa).");
    if (mutating && limited("w:" + w, 120)) return fail(res, 429, "troppe operazioni, riprova tra un minuto");

    if (m === "POST" && p === "/api/shop/creator") {
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const cur = creatorOf(w);
      if (cur && cur.stato === "sospeso") return fail(res, 403, "profilo sospeso dallo staff");
      if (!cur && b.regole !== true) return fail(res, 400, "Per vendere devi accettare le regole dello Shop e dichiarare di avere 18 anni o più.");
      const handle = cur ? cur.handle : clean(b.handle, 24).toLowerCase();
      if (!cur && (!HANDLE_RE.test(handle) || RESERVED.has(handle))) return fail(res, 400, "handle: 3-24 caratteri a-z, 0-9, _ (alcuni nomi sono riservati)");
      if (!cur && db.prepare("SELECT 1 FROM creators WHERE handle=?").get(handle)) return fail(res, 409, "handle già in uso");
      const nome = clean(b.nome ?? cur?.nome ?? handle, 40) || handle;
      const bio = clean(b.bio ?? cur?.bio ?? "", 400);
      const why = checkText(nome, bio); if (why) return fail(res, 400, "Non pubblicabile: " + why + ".");
      let payout = b.payout_wallet === undefined ? (cur ? cur.payout_wallet : w) : clean(b.payout_wallet, 44);
      if (payout && !sol.isPubkey(payout)) return fail(res, 400, "wallet per i pagamenti non valido (indirizzo Solana)");
      const t = iso(now());
      if (cur) db.prepare("UPDATE creators SET nome=?, bio=?, payout_wallet=?, aggiornato_il=? WHERE wallet=?").run(nome, bio, payout || null, t, w);
      else db.prepare("INSERT INTO creators (wallet, handle, nome, bio, payout_wallet, ufficiale, regole_ok_il, creato_il, aggiornato_il) VALUES (?,?,?,?,?,?,?,?,?)")
        .run(w, handle, nome, bio, payout || null, conf().official_wallets.includes(w) ? 1 : 0, t, t, t);
      return send(res, 200, { ok: true, creator: publicCreator(creatorOf(w)) });
    }
    if (m === "GET" && p === "/api/shop/mine") {
      const c = creatorOf(w); if (!c) return send(res, 200, { ok: true, creator: null, prodotti: [] });
      const rows = db.prepare("SELECT * FROM products WHERE creator_wallet=? AND stato!='ritirato' ORDER BY aggiornato_il DESC").all(w);
      const codes = db.prepare("SELECT id, product_id, codice, percento, max_usi, usi, attivo FROM codes WHERE creator_wallet=? ORDER BY creato_il DESC").all(w);
      const vendite = db.prepare("SELECT o.id, o.product_id, p.titolo, o.importo_cent, o.fee_cent, o.metodo, o.pagato_il, l.stato AS pagamento, l.netto_cent FROM orders o JOIN products p ON p.id=o.product_id LEFT JOIN ledger l ON l.order_id=o.id WHERE o.creator_wallet=? AND o.stato='pagato' ORDER BY o.pagato_il DESC LIMIT 100").all(w);
      const tot = db.prepare("SELECT stato, SUM(netto_cent) n, COUNT(*) k FROM ledger WHERE creator_wallet=? GROUP BY stato").all(w);
      return send(res, 200, { ok: true, creator: publicCreator(c), prodotti: rows.map((r) => publicProduct(r, c, { owner: true })), codici: codes, vendite, totali: tot });
    }
    if (m === "POST" && p === "/api/shop/products") {
      const c = creatorOf(w); if (!c) return fail(res, 403, "Crea prima il tuo profilo creator.");
      if (c.stato !== "attivo") return fail(res, 403, "profilo sospeso dallo staff");
      if (Number(db.prepare("SELECT COUNT(*) n FROM products WHERE creator_wallet=? AND creato_il>?").get(w, iso(now() - DAY)).n) >= 20) return fail(res, 429, "massimo 20 prodotti nuovi al giorno");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      let v; try { v = parseProductInput({ titolo: b.titolo ?? "", descrizione: b.descrizione ?? "", tags: b.tags ?? [], prezzo_cent: b.prezzo_cent ?? 0, pwyw: b.pwyw ?? false, quantita: b.quantita ?? null }); } catch (e) { return fail(res, 400, e.message); }
      const id = rid(10), t = iso(now());
      db.prepare("INSERT INTO products (id, creator_wallet, titolo, descrizione, tags, prezzo_cent, pwyw, quantita, stato, creato_il, aggiornato_il) VALUES (?,?,?,?,?,?,?,?, 'bozza', ?, ?)")
        .run(id, w, v.titolo, v.descrizione, v.tags, v.prezzo_cent, v.pwyw, v.quantita, t, t);
      return send(res, 200, { ok: true, prodotto: publicProduct(productRow(id), c, { owner: true }) });
    }
    if ((mm = /^\/api\/shop\/products\/([a-z0-9]{10})(?:\/(file|cover|submit|ritira))?$/.exec(p))) {
      const pr = productRow(mm[1]);
      if (!pr || pr.creator_wallet !== w) return fail(res, 404, "prodotto non trovato");
      const c = creatorOf(w);
      if (c.stato !== "attivo") return fail(res, 403, "profilo sospeso dallo staff");
      const act = mm[2] || "";
      const editable = pr.stato === "bozza" || pr.stato === "rifiutato" || pr.stato === "approvato" || pr.stato === "in_revisione";
      if (m === "PATCH" && !act) {
        if (!editable) return fail(res, 409, "prodotto non modificabile");
        let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
        let v; try { v = parseProductInput(b, pr); } catch (e) { return fail(res, 400, e.message); }
        const keys = Object.keys(v); if (!keys.length) return fail(res, 400, "niente da aggiornare");
        // ogni modifica a un prodotto approvato lo rimanda in revisione
        const stato = pr.stato === "approvato" || pr.stato === "rifiutato" ? "bozza" : pr.stato;
        db.prepare("UPDATE products SET " + keys.map((k) => k + "=?").join(", ") + ", stato=?, aggiornato_il=? WHERE id=?").run(...keys.map((k) => v[k]), stato, iso(now()), pr.id);
        return send(res, 200, { ok: true, prodotto: publicProduct(productRow(pr.id), c, { owner: true }), nota: stato !== pr.stato ? "Modificato: torna in bozza, invialo di nuovo in revisione." : undefined });
      }
      if (m === "PUT" && (act === "file" || act === "cover")) {
        if (!editable) return fail(res, 409, "prodotto non modificabile");
        if (limited("up:" + w, 30, 3600000)) return fail(res, 429, "troppi caricamenti, riprova tra un'ora");
        let u;
        try { u = await receiveUpload(req, act === "file" ? conf().max_file_mb * 1048576 : 2 * 1048576, act === "file" ? Object.keys(EXT_TIPO) : ["png", "jpg", "jpeg", "webp"]); }
        catch (e) { return fail(res, e.code || 400, e.message); }
        const t = iso(now());
        const stato = pr.stato === "approvato" || pr.stato === "rifiutato" ? "bozza" : pr.stato;
        if (act === "file") {
          const dir = path.join(filesDir, pr.id); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
          const dest = path.join(dir, rid(12) + "." + u.ext);
          fs.renameSync(u.tmp, dest);
          if (pr.file_path && pr.file_path !== dest) { try { fs.unlinkSync(pr.file_path); } catch {} }
          db.prepare("UPDATE products SET file_nome=?, file_path=?, file_size=?, file_mime=?, file_sha256=?, tipo=?, stato=?, aggiornato_il=? WHERE id=?")
            .run(u.name, dest, u.size, MIME[u.ext] || "application/octet-stream", u.sha256, EXT_TIPO[u.ext], stato, t, pr.id);
        } else {
          const name = pr.id + "-" + rid(6) + "." + (u.ext === "jpeg" ? "jpg" : u.ext);
          fs.renameSync(u.tmp, path.join(coversDir, name));
          if (pr.cover) { try { fs.unlinkSync(path.join(coversDir, pr.cover)); } catch {} }
          db.prepare("UPDATE products SET cover=?, stato=?, aggiornato_il=? WHERE id=?").run(name, stato, t, pr.id);
        }
        return send(res, 200, { ok: true, prodotto: publicProduct(productRow(pr.id), c, { owner: true }) });
      }
      if (m === "POST" && act === "submit") {
        if (!(pr.stato === "bozza" || pr.stato === "rifiutato")) return fail(res, 409, pr.stato === "in_revisione" ? "già in revisione" : "già approvato");
        if (!pr.file_path) return fail(res, 400, "carica prima il file da vendere");
        const why = checkText(pr.titolo, pr.descrizione, pr.tags); if (why) return fail(res, 400, "Non pubblicabile: " + why + ".");
        db.prepare("UPDATE products SET stato='in_revisione', nota_mod=NULL, aggiornato_il=? WHERE id=?").run(iso(now()), pr.id);
        db.prepare("INSERT INTO modlog (product_id, staff, azione, il) VALUES (?, NULL, 'inviato', ?)").run(pr.id, iso(now()));
        return send(res, 200, { ok: true, stato: "in_revisione" });
      }
      if (m === "POST" && act === "ritira") {
        db.prepare("UPDATE products SET stato='ritirato', aggiornato_il=? WHERE id=?").run(iso(now()), pr.id);
        return send(res, 200, { ok: true, stato: "ritirato", nota: "Chi lo ha già acquistato continua a trovarlo nella libreria." });
      }
      return fail(res, 405, "operazione non ammessa");
    }
    if (m === "POST" && p === "/api/shop/codes") {
      const c = creatorOf(w); if (!c) return fail(res, 403, "Crea prima il tuo profilo creator.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const codice = clean(b.codice, 20).toUpperCase();
      if (!/^[A-Z0-9_-]{3,20}$/.test(codice)) return fail(res, 400, "codice: 3-20 caratteri A-Z, 0-9, - o _");
      const pc = Number(b.percento); if (!Number.isInteger(pc) || pc < 1 || pc > 100) return fail(res, 400, "sconto tra 1 e 100%");
      const max = b.max_usi == null || b.max_usi === "" ? null : Number(b.max_usi);
      if (max !== null && (!Number.isInteger(max) || max < 1 || max > 100000)) return fail(res, 400, "utilizzi massimi non validi");
      let pid = b.product_id ? String(b.product_id) : null;
      if (pid) { const pr = productRow(pid); if (!pr || pr.creator_wallet !== w) return fail(res, 400, "prodotto non tuo"); }
      if (Number(db.prepare("SELECT COUNT(*) n FROM codes WHERE creator_wallet=?").get(w).n) >= 50) return fail(res, 400, "massimo 50 codici");
      try { db.prepare("INSERT INTO codes (id, creator_wallet, product_id, codice, percento, max_usi, creato_il) VALUES (?,?,?,?,?,?,?)").run(rid(10), w, pid, codice, pc, max, iso(now())); }
      catch { return fail(res, 409, "codice già esistente"); }
      return send(res, 200, { ok: true });
    }
    if (m === "DELETE" && (mm = /^\/api\/shop\/codes\/([a-z0-9]{10})$/.exec(p))) {
      const r = db.prepare("UPDATE codes SET attivo=0 WHERE id=? AND creator_wallet=?").run(mm[1], w);
      return Number(r.changes) ? send(res, 200, { ok: true }) : fail(res, 404, "codice non trovato");
    }
    if (m === "POST" && p === "/api/shop/checkout") {
      if (limited("co:" + w, 12, 600000)) return fail(res, 429, "troppi tentativi di acquisto, riprova tra qualche minuto");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      if (b.maggiorenne !== true) return fail(res, 400, "Conferma di avere 18 anni o più.");
      const pr = productRow(String(b.product_id || ""));
      if (!pr || pr.stato !== "approvato") return fail(res, 404, "prodotto non disponibile");
      const c = creatorOf(pr.creator_wallet); if (!c || c.stato !== "attivo") return fail(res, 404, "prodotto non disponibile");
      if (!pr.file_path) return fail(res, 409, "file non disponibile");
      if (pr.creator_wallet === w && !c.ufficiale) return fail(res, 400, "non puoi acquistare un tuo prodotto");
      expireOld();
      const owned = db.prepare("SELECT id FROM orders WHERE product_id=? AND buyer_wallet=? AND stato='pagato'").get(pr.id, w);
      if (owned) return send(res, 200, { ok: true, gia_acquistato: true, ordine: owned.id });
      if (pr.quantita != null && soldOrHeld(pr.id) >= pr.quantita) return fail(res, 409, "esaurito");
      let prezzo = pr.prezzo_cent;
      if (pr.pwyw) {
        const v = Number(b.importo_cent ?? pr.prezzo_cent);
        if (!Number.isInteger(v) || v < pr.prezzo_cent || v > 50000) return fail(res, 400, "importo non valido (minimo " + (pr.prezzo_cent / 100).toFixed(2).replace(".", ",") + " €, massimo 500 €)");
        prezzo = v;
      }
      let sconto = 0, codice = null;
      if (b.codice) {
        codice = clean(b.codice, 20).toUpperCase();
        const cd = db.prepare("SELECT * FROM codes WHERE creator_wallet=? AND codice=? AND attivo=1").get(pr.creator_wallet, codice);
        if (!cd || (cd.product_id && cd.product_id !== pr.id) || (cd.max_usi != null && cd.usi >= cd.max_usi)) return fail(res, 400, "codice sconto non valido o esaurito");
        if (pr.pwyw) return fail(res, 400, "i codici sconto non valgono sui prodotti a prezzo libero");
        sconto = Math.round(prezzo * cd.percento / 100);
      }
      const importo = Math.max(0, prezzo - sconto);
      const mth = methodsFor(pr, c);
      let metodo = importo === 0 ? "gratis" : String(b.metodo || "");
      if (metodo !== "gratis" && b.rinuncia_recesso !== true) return fail(res, 400, "Per i contenuti digitali serve il consenso alla consegna immediata (con perdita del diritto di recesso).");
      if (metodo === "stripe" && !mth.stripe) return fail(res, 409, c.ufficiale ? "Pagamento con carta non attivo ora." : "Questo creator non può ancora ricevere pagamenti con carta (Stripe Connect in preparazione).");
      if (metodo === "stripe" && importo < 50) return fail(res, 400, "con la carta l'importo minimo è 0,50 €");
      if (metodo === "solana" && !mth.solana) return fail(res, 409, "Solana Pay è in attesa di conferma: non ancora attivo.");
      if (!["gratis", "stripe", "solana"].includes(metodo)) return fail(res, 400, "metodo di pagamento non valido");
      const fee = c.ufficiale ? 0 : Math.round(importo * conf().fee_bps / 10000);
      const id = rid(10), t = now();
      const o = { id, product_id: pr.id, buyer_wallet: w, creator_wallet: pr.creator_wallet, prezzo_cent: prezzo, sconto_cent: sconto, importo_cent: importo, fee_cent: fee, codice: sconto ? codice : null, metodo, stato: "in_attesa", consenso_il: iso(t), creato_il: iso(t), scade_il: iso(t + 30 * 60000) };
      let solOut = null;
      if (metodo === "solana") {
        const cf = conf();
        const token = b.token === "SOL" ? "SOL" : "USDC";
        let prices; try { prices = await (deps.eurPrices || sol.eurPrices)(); } catch (e) { return fail(res, 502, "prezzo SOL/USDC non disponibile, riprova"); }
        const total = sol.quoteAtomic(importo, prices[token], sol.TOKENS[token].decimals);
        const split = sol.splitFee(total, cf.fee_bps, !!c.ufficiale);
        const q = { token, total: String(total), creator: String(split.creator), fee: String(split.fee), creatorWallet: c.payout_wallet, feeWallet: cf.fee_wallet, reference: sol.newReference(), eur_per_token: prices[token], prezzo_il: prices.il };
        o.sol_quote = JSON.stringify(q); o.sol_reference = q.reference;
        solOut = { link: "solana:" + encodeURIComponent("https://" + cf.site + "/api/shop/solana/tx?o=" + id), qr: "/api/shop/solana/qr?o=" + id, token, totale: q.total, decimali: sol.TOKENS[token].decimals };
      }
      db.prepare("INSERT INTO orders (id, product_id, buyer_wallet, creator_wallet, prezzo_cent, sconto_cent, importo_cent, fee_cent, codice, metodo, stato, sol_reference, sol_quote, consenso_il, creato_il, scade_il) VALUES (?,?,?,?,?,?,?,?,?,?, 'in_attesa', ?,?,?,?,?)")
        .run(o.id, o.product_id, o.buyer_wallet, o.creator_wallet, o.prezzo_cent, o.sconto_cent, o.importo_cent, o.fee_cent, o.codice, o.metodo, o.sol_reference || null, o.sol_quote || null, o.consenso_il, o.creato_il, o.scade_il);
      if (metodo === "gratis") { markPaid(o); return send(res, 200, { ok: true, ordine: id, stato: "pagato" }); }
      if (metodo === "stripe") {
        try {
          const s = await stripeStart(o, pr, c);
          db.prepare("UPDATE orders SET stripe_session=?, scade_il=? WHERE id=?").run(s.session_id, iso(now() + 35 * 60000), id);
          return send(res, 200, { ok: true, ordine: id, stato: "in_attesa", url: s.url });
        } catch (e) {
          db.prepare("UPDATE orders SET stato='annullato' WHERE id=?").run(id);
          log("checkout stripe:", String(e.message).slice(0, 160));
          return fail(res, 502, "Il pagamento con carta non è disponibile ora. Riprova più tardi.");
        }
      }
      return send(res, 200, { ok: true, ordine: id, stato: "in_attesa", solana: solOut });
    }
    if (m === "GET" && (mm = /^\/api\/shop\/order\/([a-z0-9]{10})$/.exec(p))) {
      let o = db.prepare("SELECT * FROM orders WHERE id=? AND buyer_wallet=?").get(mm[1], w);
      if (!o) return fail(res, 404, "ordine non trovato");
      if (limited("os:" + o.id, 40)) return send(res, 200, { ok: true, ordine: orderOut(o) });
      o = await refreshOrder(o);
      return send(res, 200, { ok: true, ordine: orderOut(o) });
    }
    if (m === "GET" && p === "/api/shop/library") {
      const rows = db.prepare("SELECT o.*, p.titolo, p.tipo, p.file_nome, p.file_size, p.cover, p.aggiornato_il AS p_agg, p.stato AS p_stato, c.handle, c.nome FROM orders o JOIN products p ON p.id=o.product_id JOIN creators c ON c.wallet=o.creator_wallet WHERE o.buyer_wallet=? AND o.stato='pagato' ORDER BY o.pagato_il DESC").all(w);
      return send(res, 200, { ok: true, wallet: w, acquisti: rows.map((r) => ({ ordine: r.id, prodotto: r.product_id, titolo: r.titolo, tipo: r.tipo, file: r.file_nome, size: r.file_size, importo_cent: r.importo_cent, metodo: r.metodo, pagato_il: r.pagato_il, creator: { handle: r.handle, nome: r.nome },
        cover: r.cover && r.p_stato === "approvato" ? "/api/shop/cover/" + r.product_id + "?v=" + encodeURIComponent(r.p_agg) : null })) });
    }
    if (m === "POST" && (mm = /^\/api\/shop\/download\/([a-z0-9]{10})$/.exec(p))) {
      const o = db.prepare("SELECT * FROM orders WHERE id=? AND buyer_wallet=? AND stato='pagato'").get(mm[1], w);
      if (!o) return fail(res, 404, "acquisto non trovato");
      if (!secret("dl.secret")) return fail(res, 503, "download non configurato");
      return send(res, 200, { ok: true, url: "/api/shop/dl?t=" + signDl(o.id), scade_tra_min: 10 });
    }
    return fail(res, 404, "non trovato");
  }

  // ---------- staff (solo tramite nginx con htpasswd + chiave) ----------
  async function admin(req, res, url, p, m) {
    const key = secret("admin.key");
    const got = String(req.headers["x-shop-admin"] || "");
    if (!key || !got || got.length !== key.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(key))) return fail(res, 404, "non trovato");
    const staff = clean(req.headers["x-staff-user"], 40) || "staff";
    if (m === "GET" && p === "/admin/queue") {
      const rows = db.prepare("SELECT p.*, c.handle, c.nome, c.ufficiale, c.wallet AS cw FROM products p JOIN creators c ON c.wallet=p.creator_wallet WHERE p.stato='in_revisione' ORDER BY p.aggiornato_il ASC").all();
      const recent = db.prepare("SELECT p.id, p.titolo, p.stato, p.nota_mod, p.aggiornato_il, c.handle FROM products p JOIN creators c ON c.wallet=p.creator_wallet WHERE p.stato IN ('approvato','rifiutato') ORDER BY p.aggiornato_il DESC LIMIT 30").all();
      return send(res, 200, { ok: true, coda: rows.map((r) => ({ id: r.id, titolo: r.titolo, descrizione: r.descrizione, tipo: r.tipo, tags: JSON.parse(r.tags), prezzo_cent: r.prezzo_cent, pwyw: !!r.pwyw, quantita: r.quantita,
        file: r.file_nome, size: r.file_size, sha256: r.file_sha256, cover: !!r.cover, creator: { handle: r.handle, nome: r.nome, ufficiale: !!r.ufficiale, wallet: r.cw }, inviato_il: r.aggiornato_il })), recenti: recent });
    }
    let mm;
    if (m === "GET" && (mm = /^\/admin\/(file|cover)\/([a-z0-9]{10})$/.exec(p))) {
      const pr = productRow(mm[2]); if (!pr) return fail(res, 404, "non trovato");
      if (mm[1] === "file") { if (!pr.file_path) return fail(res, 404, "nessun file"); return streamFile(res, pr); }
      if (!pr.cover) return fail(res, 404, "nessuna copertina");
      const f = path.join(coversDir, pr.cover); const st = fs.statSync(f);
      res.writeHead(200, { "Content-Type": MIME[path.extname(f).slice(1)] || "application/octet-stream", "Content-Length": st.size, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      return fs.createReadStream(f).pipe(res);
    }
    if (m === "POST" && (mm = /^\/admin\/products\/([a-z0-9]{10})\/(approva|rifiuta|ritira)$/.exec(p))) {
      const pr = productRow(mm[1]); if (!pr) return fail(res, 404, "non trovato");
      let b = {}; try { b = await readJson(req, 4096); } catch {}
      const nota = clean(b.nota, 300) || null;
      if (mm[2] === "rifiuta" && !nota) return fail(res, 400, "scrivi il motivo del rifiuto (lo vede il creator)");
      const stato = mm[2] === "approva" ? "approvato" : mm[2] === "rifiuta" ? "rifiutato" : "ritirato";
      if (stato === "approvato" && pr.stato !== "in_revisione") return fail(res, 409, "il prodotto non è in revisione");
      db.prepare("UPDATE products SET stato=?, nota_mod=?, aggiornato_il=? WHERE id=?").run(stato, nota, iso(now()), pr.id);
      db.prepare("INSERT INTO modlog (product_id, staff, azione, nota, il) VALUES (?,?,?,?,?)").run(pr.id, staff, stato, nota, iso(now()));
      return send(res, 200, { ok: true, stato });
    }
    if (m === "POST" && (mm = /^\/admin\/creators\/([a-z0-9_]{3,24})\/(sospendi|riattiva)$/.exec(p))) {
      const r = db.prepare("UPDATE creators SET stato=?, aggiornato_il=? WHERE handle=?").run(mm[2] === "sospendi" ? "sospeso" : "attivo", iso(now()), mm[1]);
      return Number(r.changes) ? send(res, 200, { ok: true }) : fail(res, 404, "creator non trovato");
    }
    if (m === "GET" && p === "/admin/overview") {
      const ordini = db.prepare("SELECT o.id, o.metodo, o.stato, o.importo_cent, o.fee_cent, o.creato_il, o.pagato_il, p.titolo, c.handle FROM orders o JOIN products p ON p.id=o.product_id JOIN creators c ON c.wallet=o.creator_wallet ORDER BY o.creato_il DESC LIMIT 100").all();
      const ledger = db.prepare("SELECT l.stato, l.metodo, c.handle, COUNT(*) k, SUM(l.lordo_cent) lordo, SUM(l.fee_cent) fee, SUM(l.netto_cent) netto FROM ledger l JOIN creators c ON c.wallet=l.creator_wallet GROUP BY l.stato, l.metodo, c.handle").all();
      const creators = db.prepare("SELECT handle, nome, ufficiale, stato, creato_il, (SELECT COUNT(*) FROM products WHERE creator_wallet=creators.wallet AND stato='approvato') prodotti FROM creators ORDER BY creato_il DESC LIMIT 200").all();
      const cf = conf();
      return send(res, 200, { ok: true, config: { fee_bps: cf.fee_bps, fee_wallet: cf.fee_wallet || "(da confermare)", solana_pay: solanaReady(cf) ? "attivo" : "in attesa di conferma", stripe: cf.stripe, connect: cf.connect }, ordini, ledger, creators });
    }
    return fail(res, 404, "non trovato");
  }

  // ---------- interno (solo localhost: notifica di zdos-pay) ----------
  async function internal(req, res, url, p, m) {
    if (!isInternal(req)) return fail(res, 404, "non trovato");
    if (m === "POST" && p === "/internal/stripe-paid") {
      let b; try { b = await readJson(req, 4096); } catch (e) { return fail(res, 400, e.message); }
      const o = db.prepare("SELECT * FROM orders WHERE id=? AND metodo='stripe'").get(String(b.order || ""));
      if (!o) return fail(res, 404, "ordine sconosciuto");
      await refreshOrder(o); // ricontrolla su zdos-pay: la notifica da sola non basta
      return send(res, 200, { ok: true });
    }
    return fail(res, 404, "non trovato");
  }

  // sweeper: ordini Solana in attesa (verifica on-chain) e scadenze
  async function sweep() {
    try {
      expireOld();
      if (!solanaReady()) return;
      const rows = db.prepare("SELECT * FROM orders WHERE metodo='solana' AND stato='in_attesa' AND scade_il>? LIMIT 20").all(iso(now() - 10 * 60000));
      for (const o of rows) await refreshOrder(o);
    } catch (e) { log("sweep:", String(e.message).slice(0, 120)); }
  }

  async function handle(req, res) {
    try {
      const url = new URL(req.url, "http://x");
      const p = url.pathname.replace(/\/+$/, "") || "/";
      const m = req.method;
      if (m === "OPTIONS" && p === "/api/shop/solana/tx") { res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" }); return res.end(); }
      if (p.startsWith("/api/shop/")) return await api(req, res, url, p, m);
      if (p.startsWith("/admin/")) return await admin(req, res, url, p, m);
      if (p.startsWith("/internal/")) return await internal(req, res, url, p, m);
      return fail(res, 404, "non trovato");
    } catch (e) {
      log("errore:", String(e && e.stack || e).slice(0, 300));
      try { if (!res.headersSent) fail(res, 500, "errore interno"); else res.end(); } catch {}
    }
  }
  return { handle, sweep, markPaid, signDl, conf };
}
