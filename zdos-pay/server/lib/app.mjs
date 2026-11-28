// zdos-pay: gestore HTTP (nessuna dipendenza esterna). © 2026 ZDOS1.3 · P.IVA 11040550961
// Ascolta solo su 127.0.0.1 (vedi server.mjs). Le chiavi Stripe sono lette da file, mai da variabili o dal codice.
import fs from "node:fs";
import path from "node:path";
import { verifySignature } from "./stripesig.mjs";

export const LINK_IDS = [
  "zdesk_pass7", "zdesk_mensile", "zdesk_annuale",
  "xcloud_starter", "xcloud_pro", "xcloud_business",
  "social_audit", "social_base", "social_plus", "social_pro", "social_grafiche",
];
const LINK_RE = /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_\-]{8,64}$/;
const EMAIL_RE = /^[^\s@<>"']{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,24}$/;
const WALLET_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CORS_ORIGINS = new Set(["https://x-zdos.it", "https://www.x-zdos.it", "https://zdesk.x-zdos.it", "https://ourvelvet.online"]);
const POST_ORIGINS = new Set(["https://x-zdos.it", "https://www.x-zdos.it"]); // Checkout solo da x-zdos.it, mai da ourvelvet.online
export const RETURN_BASE = "https://x-zdos.it/verifica-metodo/"; // pagina neutra, senza collegamenti a contenuti 18+
const MAX_WEBHOOK = 256 * 1024;

const iso = (ms) => new Date(ms).toISOString();

export function createHandler(deps) {
  const { db, confDir, stripe, firmaSession } = deps;
  const now = deps.now || (() => Date.now());
  const log = deps.log || ((...a) => console.log("[zdos-pay]", ...a));
  const cache = new Map(); // file -> {mtime, value}

  // ---- lettura file di configurazione/chiavi (rilettura se cambia mtime: nessun riavvio necessario) ----
  function readFileCached(name, parse) {
    const f = path.join(confDir, name);
    try {
      const st = fs.statSync(f);
      const c = cache.get(f);
      if (c && c.mtime === st.mtimeMs) return c.value;
      const v = parse(fs.readFileSync(f, "utf8"));
      cache.set(f, { mtime: st.mtimeMs, value: v });
      return v;
    } catch { cache.delete(f); return null; }
  }
  const secretFile = (name, re) => readFileCached(name, (t) => { const v = t.trim(); return re.test(v) ? v : null; });
  const restrictedKey = () => secretFile("stripe.restricted", /^rk_(live|test)_[A-Za-z0-9]{10,}$/);
  const webhookSecret = () => secretFile("stripe.webhook", /^whsec_[A-Za-z0-9+\/=_\-]{10,}$/);
  const modeOf = (k) => (k ? (k.startsWith("rk_live_") ? "live" : "test") : null);

  function loadLinks() {
    const v = readFileCached("links.json", (t) => {
      let j; try { j = JSON.parse(t); } catch { return { active: false, contact_email: "", links: {} }; }
      const links = {};
      for (const id of LINK_IDS) { const u = j && j.links && j.links[id]; if (typeof u === "string" && LINK_RE.test(u)) links[id] = u; }
      const em = typeof j.contact_email === "string" && EMAIL_RE.test(j.contact_email) ? j.contact_email : "";
      return { active: j.active === true, contact_email: em, links };
    });
    return v || { active: false, contact_email: "", links: {} };
  }

  // ---- utilita HTTP ----
  const BASE_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Type": "application/json; charset=utf-8" };
  function send(res, code, obj, extra = {}) {
    res.writeHead(code, { ...BASE_HEADERS, ...extra });
    res.end(JSON.stringify(obj));
  }
  function corsFor(req) {
    const o = req.headers.origin;
    return o && CORS_ORIGINS.has(o) ? { "Access-Control-Allow-Origin": o, Vary: "Origin" } : { Vary: "Origin" };
  }
  const buckets = new Map();
  function limited(key, max, windowMs) {
    const t = now(); const b = buckets.get(key);
    if (!b || b.reset < t) { buckets.set(key, { n: 1, reset: t + windowMs }); return false; }
    b.n++; return b.n > max;
  }
  setInterval(() => { const t = now(); for (const [k, v] of buckets) if (v.reset < t) buckets.delete(k); }, 60000).unref?.();
  const ipOf = (req) => String(req.headers["x-real-ip"] || req.socket.remoteAddress || "?");
  function readBody(req, max) {
    return new Promise((resolve, reject) => {
      const chunks = []; let n = 0;
      req.on("data", (c) => { n += c.length; if (n > max) { reject(Object.assign(new Error("corpo troppo grande"), { code: 413 })); req.destroy(); } else chunks.push(c); });
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  }
  const isInternal = (req) => !req.headers["x-real-ip"] && !req.headers["x-forwarded-for"]; // le richieste da nginx portano sempre x-real-ip

  // ---- stato servizio ----
  function statusObj() {
    const rk = restrictedKey(), wh = webhookSecret();
    const pronto = Boolean(rk && wh);
    const l = loadLinks();
    return {
      ok: true, servizio: "zdos-pay", versione: 1,
      stato: pronto ? "attivo" : "chiave mancante",
      chiavi: { restricted: Boolean(rk), webhook: Boolean(wh) },
      modalita: modeOf(rk),
      pagamenti_link: l.active ? "attivi" : "in attivazione",
      verifica_metodo: pronto ? "disponibile" : "non disponibile (chiave mancante)",
    };
  }

  // ---- verifica carta/IBAN (Checkout mode=setup, nessun addebito) ----
  async function verifyStart(req, res) {
    const rk = restrictedKey();
    const origin = req.headers.origin;
    if (!origin || !POST_ORIGINS.has(origin)) return send(res, 403, { ok: false, errore: "origine non ammessa" });
    if (!rk || !webhookSecret()) return send(res, 503, { ok: false, stato: "chiave mancante", errore: "La verifica non è ancora attiva: mancano le chiavi Stripe sul server." });
    if (limited("vs:" + ipOf(req), 8, 600000)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra qualche minuto" });
    const s = await firmaSession(req);
    if (!s || !s.autenticato || !WALLET_RE.test(String(s.address || ""))) return send(res, 401, { ok: false, errore: "Accedi prima con il wallet (firma di accesso, nessuna spesa)." });
    const wallet = s.address;
    if (limited("vw:" + wallet, 4, 3600000)) return send(res, 429, { ok: false, errore: "troppi tentativi per questo wallet, riprova più tardi" });
    const row = db.prepare("SELECT * FROM verifiche WHERE wallet=?").get(wallet);
    if (row && row.stato === "verificato") return send(res, 200, { ok: true, gia_verificato: true, verificato_il: row.verificato_il });
    try {
      let customer = row && row.customer_id;
      if (!customer) {
        const c = await stripe(rk, "/v1/customers", { description: "Merito ZDOS1.3 (nessun dato personale)", metadata: { wallet, origine: "zdos-merito" } }, "cust-" + wallet);
        customer = c.id;
        db.prepare("INSERT INTO verifiche (wallet, customer_id, stato, creato_il, livemode) VALUES (?,?, 'in_attesa', ?, ?) ON CONFLICT(wallet) DO UPDATE SET customer_id=excluded.customer_id")
          .run(wallet, customer, iso(now()), c.livemode ? 1 : 0);
      }
      const cs = await stripe(rk, "/v1/checkout/sessions", {
        mode: "setup", currency: "eur", customer, locale: "it",
        payment_method_types: ["card", "sepa_debit"],
        success_url: RETURN_BASE + "?s={CHECKOUT_SESSION_ID}&esito=ok",
        cancel_url: RETURN_BASE + "?esito=annullato",
        expires_at: Math.floor(now() / 1000) + 30 * 60,
        metadata: { wallet },
        setup_intent_data: { metadata: { wallet } },
      });
      db.prepare("INSERT OR REPLACE INTO sessioni (session_id, wallet, creato_il) VALUES (?,?,?)").run(cs.id, wallet, iso(now()));
      return send(res, 200, { ok: true, url: cs.url, nota: "Nessun addebito: serve solo a verificare il metodo di pagamento." });
    } catch (e) {
      log("verify/start errore:", e && e.message ? String(e.message).slice(0, 200) : "?");
      return send(res, 502, { ok: false, errore: "Stripe non ha accettato la richiesta. Riprova più tardi." });
    }
  }

  async function verifyStatus(req, res, url) {
    const cors = corsFor(req);
    if (limited("st:" + ipOf(req), 90, 60000)) return send(res, 429, { ok: false, errore: "troppe richieste" }, cors);
    const sid = url.searchParams.get("s");
    if (sid) { // pagina di ritorno: solo lo stato, mai il wallet
      if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sid)) return send(res, 400, { ok: false, errore: "sessione non valida" }, cors);
      const r = db.prepare("SELECT v.stato FROM sessioni s JOIN verifiche v ON v.wallet=s.wallet WHERE s.session_id=?").get(sid);
      return send(res, 200, { ok: true, stato: r ? r.stato : "sconosciuta" }, cors);
    }
    const s = await firmaSession(req);
    const servizio = statusObj().stato;
    if (!s || !s.autenticato) return send(res, 200, { ok: true, autenticato: false, servizio }, cors);
    const row = db.prepare("SELECT stato, verificato_il FROM verifiche WHERE wallet=?").get(s.address);
    return send(res, 200, { ok: true, autenticato: true, servizio, verificato: Boolean(row && row.stato === "verificato"), verificato_il: row ? row.verificato_il : null, nota: "La verifica segna solo l'idoneità: non attiva pagamenti." }, cors);
  }

  // ---- webhook ----
  function applyEvent(ev) {
    const obj = ev && ev.data && ev.data.object;
    if (!obj) return "ignorato";
    if (ev.type === "checkout.session.completed" && obj.mode === "setup") {
      if (obj.status && obj.status !== "complete") return "ignorato";
      const s = db.prepare("SELECT wallet FROM sessioni WHERE session_id=?").get(obj.id);
      if (!s) return "sessione_sconosciuta";
      const v = db.prepare("SELECT customer_id FROM verifiche WHERE wallet=?").get(s.wallet);
      if (!v || (obj.customer && v.customer_id !== obj.customer)) return "cliente_non_corrispondente";
      db.prepare("UPDATE verifiche SET stato='verificato', verificato_il=COALESCE(verificato_il, ?), livemode=? WHERE wallet=?").run(iso(now()), ev.livemode ? 1 : 0, s.wallet);
      return "verificato";
    }
    if (ev.type === "setup_intent.succeeded") {
      if (!obj.customer) return "ignorato";
      const v = db.prepare("SELECT wallet FROM verifiche WHERE customer_id=?").get(obj.customer);
      if (!v) return "cliente_sconosciuto";
      const has = db.prepare("SELECT 1 FROM sessioni WHERE wallet=? LIMIT 1").get(v.wallet);
      if (!has) return "senza_sessione";
      db.prepare("UPDATE verifiche SET stato='verificato', verificato_il=COALESCE(verificato_il, ?), livemode=? WHERE wallet=?").run(iso(now()), ev.livemode ? 1 : 0, v.wallet);
      return "verificato";
    }
    return "ignorato"; // altri eventi (es. acquisti da Payment Link) non toccano i dati di merito
  }

  async function webhook(req, res) {
    const secret = webhookSecret();
    if (!secret) return send(res, 503, { ok: false, stato: "chiave mancante" });
    let raw;
    try { raw = await readBody(req, MAX_WEBHOOK); } catch (e) { return send(res, e.code === 413 ? 413 : 400, { ok: false }); }
    const v = verifySignature(raw, req.headers["stripe-signature"], secret, { nowS: Math.floor(now() / 1000) });
    if (!v.ok) { log("webhook rifiutato:", v.motivo); return send(res, 400, { ok: false, errore: "firma non valida" }); }
    let ev;
    try { ev = JSON.parse(raw.toString("utf8")); } catch { return send(res, 400, { ok: false, errore: "json non valido" }); }
    if (!ev || typeof ev.id !== "string" || typeof ev.type !== "string") return send(res, 400, { ok: false, errore: "evento non valido" });
    try {
      db.exec("BEGIN IMMEDIATE");
      const ins = db.prepare("INSERT OR IGNORE INTO eventi_stripe (event_id, tipo, ricevuto_il) VALUES (?,?,?)").run(ev.id, ev.type, iso(now()));
      if (Number(ins.changes) === 0) { db.exec("COMMIT"); return send(res, 200, { ok: true, duplicato: true }); }
      const esito = applyEvent(ev);
      db.exec("COMMIT");
      return send(res, 200, { ok: true, esito });
    } catch (e) {
      try { db.exec("ROLLBACK"); } catch {}
      log("webhook errore:", String(e && e.message).slice(0, 200));
      return send(res, 500, { ok: false }); // Stripe ritenta
    }
  }

  // ---- router ----
  return async function handle(req, res) {
    try {
      const url = new URL(req.url, "http://x");
      const p = url.pathname.replace(/\/+$/, "") || "/";
      const m = req.method;
      if (m === "OPTIONS") { res.writeHead(204, { ...corsFor(req), "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" }); return res.end(); }
      if (m === "GET" && p === "/api/pay/status") return send(res, 200, statusObj(), corsFor(req));
      if (m === "GET" && p === "/api/pay/links") {
        const l = loadLinks();
        // Con il flag "active": false non si espone nessun URL: i pulsanti restano disattivati.
        return send(res, 200, { ok: true, active: l.active, contact_email: l.contact_email, links: l.active ? l.links : {} }, { ...corsFor(req), "Cache-Control": "no-store" });
      }
      if (m === "POST" && p === "/api/pay/verify/start") return await verifyStart(req, res);
      if (m === "GET" && p === "/api/pay/verify/status") return await verifyStatus(req, res, url);
      if (m === "POST" && p === "/api/pay/stripe/webhook") return await webhook(req, res);
      if (m === "GET" && p === "/api/pay/internal/eligible") { // solo da localhost (nginx non lo espone)
        if (!isInternal(req)) return send(res, 404, { ok: false });
        const w = url.searchParams.get("wallet") || "";
        if (!WALLET_RE.test(w)) return send(res, 400, { ok: false });
        const r = db.prepare("SELECT stato, verificato_il FROM verifiche WHERE wallet=?").get(w);
        return send(res, 200, { ok: true, wallet: w, verificato: Boolean(r && r.stato === "verificato"), verificato_il: r ? r.verificato_il : null });
      }
      return send(res, 404, { ok: false, errore: "non trovato" });
    } catch (e) {
      log("errore:", String(e && e.message).slice(0, 200));
      try { send(res, 500, { ok: false }); } catch {}
    }
  };
}
