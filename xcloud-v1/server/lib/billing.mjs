// xCLOUD · piani, diritti e pagamenti.
//  - Carta: sessioni Checkout create da zdos-pay (la chiave Stripe non è mai qui); lo stato si legge da zdos-pay su 127.0.0.1.
//  - USDC/SOL: richiesta Solana Pay non custodial verso la tesoreria ZDOS1.3; l'attivazione avviene quando il server
//    trova sulla blockchain (RPC pubblico, sola lettura) una transazione finalizzata che contiene la reference dell'ordine
//    e accredita la tesoreria. Il server non ha chiavi e non firma né invia nulla: firma l'utente nel proprio wallet.
import crypto from "node:crypto";
import * as E from "../../shared/engine.mjs";

export const MB = 1024 * 1024, GB = 1024 * MB;
export const TREASURY = process.env.XCLOUD_TREASURY || "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ"; // tesoreria ZDOS1.3 (indirizzo pubblico)
const PAY = process.env.XCLOUD_PAY_URL || "http://127.0.0.1:8921";
const PRICES = process.env.XCLOUD_PRICES_URL || "http://127.0.0.1:8935";
const RPCS = (process.env.XCLOUD_RPC || "https://api.mainnet-beta.solana.com,https://solana-rpc.publicnode.com").split(",").map((s) => s.trim()).filter(Boolean);
const SOL_MINT = "So11111111111111111111111111111111111111112";
const QUOTE_MS = 45 * 60_000;      // validità del cambio fissato nell'ordine
const LATE_MS = 60 * 60_000;       // si continua a cercare il pagamento per un'ora dopo la scadenza (la transazione resta valida se è stata inviata in tempo)
const DAY = 86_400_000;

// piani: null = nessun limite tecnico (restano i controlli anti-abuso: rate limit, dimensione di file e operazioni)
export const PLANS = {
  free: { id: "free", tier: 0, cents: 0, members: 25, storage: 200 * MB, automations: 50, runsPerDay: 1000, forms: 20, rotation: false, exportLog: false, access: false },
  pro: { id: "pro", tier: 1, cents: 700, members: null, storage: 5 * GB, automations: null, runsPerDay: null, forms: 100, rotation: true, exportLog: false, access: false },
  team: { id: "team", tier: 2, cents: 1200, members: null, storage: 20 * GB, automations: null, runsPerDay: null, forms: 100, rotation: true, exportLog: true, access: true },
};
export const MAX_SEATS = 100, MAX_MONTHS = 12;
export const planOut = (p) => ({ id: p.id, eurMonthPerUser: p.cents / 100, members: p.members, storageMB: Math.round(p.storage / MB), automations: p.automations, runsPerDay: p.runsPerDay, forms: p.forms, rotation: p.rotation, exportLog: p.exportLog, access: p.access });

export function createBilling({ db, now = () => Date.now(), log = () => {}, fetchImpl = fetch }) {
  db.exec(`
CREATE TABLE IF NOT EXISTS pay_orders(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, uid TEXT NOT NULL, plan TEXT NOT NULL, seats INTEGER NOT NULL, months INTEGER NOT NULL, asset TEXT NOT NULL, amount INTEGER NOT NULL, eur_cents INTEGER NOT NULL, rate TEXT NOT NULL, reference TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', sig TEXT UNIQUE, paid_at INTEGER, checked INTEGER);
CREATE INDEX IF NOT EXISTS pay_orders_ws ON pay_orders(ws, created);
CREATE TABLE IF NOT EXISTS pay_grants(id INTEGER PRIMARY KEY AUTOINCREMENT, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, plan TEXT NOT NULL, seats INTEGER NOT NULL, from_ts INTEGER NOT NULL, until_ts INTEGER NOT NULL, order_id TEXT NOT NULL UNIQUE);
CREATE INDEX IF NOT EXISTS pay_grants_ws ON pay_grants(ws);
`);

  // ---------- diritti ----------
  const cardCache = new Map(); // ws -> {at, subs}
  async function cardSubs(ws, fresh = false) {
    const c = cardCache.get(ws);
    if (c && !fresh && now() - c.at < 60_000) return c.subs;
    try {
      const r = await fetchImpl(PAY + "/api/pay/internal/xcloud?ws=" + encodeURIComponent(ws), { signal: AbortSignal.timeout(4000) });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error("zdos-pay " + r.status);
      cardCache.set(ws, { at: now(), subs: j.subs });
      return j.subs;
    } catch (e) { log("zdos-pay non raggiungibile:", e.message); return c ? c.subs : []; }
  }
  const grantRows = (ws) => db.prepare("SELECT plan, seats, from_ts, until_ts FROM pay_grants WHERE ws=? AND until_ts>? ORDER BY until_ts DESC").all(ws, now());
  // piano effettivo = il più alto tra i periodi attivi; i posti sono la somma dei posti di quel livello
  async function entitlement(ws, fresh = false) {
    const card = (await cardSubs(ws, fresh)).filter((s) => PLANS[s.piano]).map((s) => ({ src: "card", plan: s.piano, seats: s.posti, until: Date.parse(s.fino_al), stato: s.stato }));
    const crypto_ = grantRows(ws).map((g) => ({ src: "crypto", plan: g.plan, seats: g.seats, until: g.until_ts, stato: "attivo" }));
    const all = [...card, ...crypto_].filter((g) => g.until > now());
    if (!all.length) return { plan: "free", seats: 0, until: null, periods: [], limits: PLANS.free };
    const top = Math.max(...all.map((g) => PLANS[g.plan].tier));
    const plan = Object.values(PLANS).find((p) => p.tier === top);
    const same = all.filter((g) => PLANS[g.plan].tier === top);
    return { plan: plan.id, seats: same.reduce((a, g) => a + g.seats, 0), until: Math.max(...same.map((g) => g.until)), periods: all, limits: plan };
  }

  // ---------- quotazione ----------
  let fxCache = null;
  async function rates() {
    if (fxCache && now() - fxCache.at < 60_000) return fxCache.v;
    const jget = async (p) => { const r = await fetchImpl(PRICES + p, { signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error("prezzi " + r.status); return r.json(); };
    const eur = await jget("/api/prices/eur");
    const usdEur = eur && eur.cambio && eur.cambio.usdEur; // euro per 1 USD (BCE)
    if (!(usdEur > 0.3 && usdEur < 3)) throw new Error("cambio non disponibile");
    let solUsd = null, solNote = "";
    try {
      const s = await jget("/api/prices/" + SOL_MINT);
      const dia = s.fonti && s.fonti.dia;
      if (s.divergenza) solNote = "prezzi SOL divergenti tra le fonti";
      else if (!dia || dia.stato !== "ok" || dia.obsoleto || !(dia.priceUsd > 0)) solNote = "prezzo SOL non aggiornato";
      else solUsd = dia.priceUsd;
    } catch (e) { solNote = "prezzo SOL non disponibile"; }
    const v = { usdEur, solUsd, solNote, fonte: "BCE (cambio EUR/USD) e DIA (SOL), via zdos-prices" };
    fxCache = { at: now(), v };
    return v;
  }
  // USDC: 1 USDC = 1 USD (cambio BCE); SOL: prezzo DIA in USD. Importi arrotondati per eccesso. Il cambio resta fissato per 45 minuti.
  async function quote(plan, seats, months, asset) {
    const eurCents = PLANS[plan].cents * seats * months;
    const r = await rates();
    const usd = eurCents / 100 / r.usdEur;
    if (asset === "usdc") { const cents = Math.ceil(usd * 100 - 1e-9); return { amount: cents * 10_000, eurCents, rate: "USDC=1USD;EURUSD=" + (1 / r.usdEur).toFixed(5), src: r.fonte }; }
    if (asset === "sol") {
      if (!r.solUsd) throw Object.assign(new Error("pagamento in SOL non disponibile ora (" + r.solNote + "): usa USDC"), { code: 503 });
      const lam = Math.ceil((usd / r.solUsd) * 1e9 / 100_000) * 100_000;
      return { amount: lam, eurCents, rate: "SOLUSD=" + r.solUsd.toFixed(4) + ";EURUSD=" + (1 / r.usdEur).toFixed(5), src: r.fonte };
    }
    throw new Error("asset non valido");
  }
  const display = (o) => (o.asset === "usdc" ? o.amount / 1e6 : o.amount / 1e9);

  // ---------- ordini ----------
  function orderOut(o) {
    const amount = display(o);
    const url = E.solanaPayUrl({ recipient: TREASURY, amount, token: o.asset === "usdc" ? "USDC" : "SOL", reference: o.reference, label: "xCLOUD " + PLANS[o.plan].id.toUpperCase() + " · ZDOS1.3", message: o.seats + " utenti · " + o.months + " mese/i · " + o.ws.slice(0, 12) });
    return { id: o.id, plan: o.plan, seats: o.seats, months: o.months, asset: o.asset, amount, eurCents: o.eur_cents, status: o.status, expires: o.expires, created: o.created, treasury: TREASURY, reference: o.reference, url, paidAt: o.paid_at || null, sig: o.sig || null, rate: o.rate };
  }
  async function createOrder(ws, uid, { plan, seats, months, asset }) {
    const q = await quote(plan, seats, months, asset);
    const ref = E.b58enc(crypto.randomBytes(32));
    const id = "o_" + crypto.randomBytes(9).toString("base64url");
    const t = now();
    db.prepare("INSERT INTO pay_orders(id,ws,uid,plan,seats,months,asset,amount,eur_cents,rate,reference,created,expires) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id, ws, uid, plan, seats, months, asset, q.amount, q.eurCents, q.rate, ref, t, t + QUOTE_MS);
    return { ...orderOut(db.prepare("SELECT * FROM pay_orders WHERE id=?").get(id)), source: q.src };
  }

  // ---------- verifica on-chain ----------
  async function rpc(method, params) {
    let last;
    for (const u of RPCS) {
      try {
        const r = await fetchImpl(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(10_000) });
        const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
      } catch (e) { last = e; }
    }
    throw last || new Error("rpc non disponibile");
  }
  // Funzione pura: la transazione paga davvero questo ordine? (testata con transazioni reali e simulate)
  function checkTx(tx, o) {
    if (!tx || !tx.meta || tx.meta.err) return { ok: false, why: "transazione fallita o assente" };
    const keys = (tx.transaction.message.accountKeys || []).map((k) => (typeof k === "string" ? k : k.pubkey));
    if (!keys.includes(o.reference)) return { ok: false, why: "reference assente" };
    const bt = (tx.blockTime || 0) * 1000;
    if (!bt || bt < o.created - 120_000 || bt > o.expires + LATE_MS) return { ok: false, why: "fuori dalla finestra dell'ordine" };
    if (o.asset === "sol") {
      const i = keys.indexOf(TREASURY);
      if (i < 0) return { ok: false, why: "tesoreria non coinvolta" };
      const delta = tx.meta.postBalances[i] - tx.meta.preBalances[i];
      return delta >= o.amount ? { ok: true, delta } : { ok: false, why: "importo inferiore" };
    }
    const pre = tx.meta.preTokenBalances || [], post = tx.meta.postTokenBalances || [];
    const sum = (arr) => arr.filter((b) => b.owner === TREASURY && b.mint === E.USDC_MINT).reduce((a, b) => a + BigInt(b.uiTokenAmount.amount), 0n);
    const delta = sum(post) - sum(pre);
    return delta >= BigInt(o.amount) ? { ok: true, delta: Number(delta) } : { ok: false, why: "importo inferiore o token diverso" };
  }
  function grant(o, sigStr) {
    const t = now();
    db.exec("BEGIN IMMEDIATE");
    try {
      const cur = db.prepare("SELECT status FROM pay_orders WHERE id=?").get(o.id);
      if (cur.status === "paid") { db.exec("COMMIT"); return; }
      db.prepare("UPDATE pay_orders SET status='paid', sig=?, paid_at=? WHERE id=?").run(sigStr, t, o.id);
      const addMonths = (ms, n) => { const d = new Date(ms); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime(); };
      // stesso piano e stessi posti ancora attivi: il periodo si allunga; altrimenti è un periodo nuovo e i posti si sommano
      const ext = db.prepare("SELECT id, until_ts FROM pay_grants WHERE ws=? AND plan=? AND seats=? AND until_ts>? ORDER BY until_ts DESC LIMIT 1").get(o.ws, o.plan, o.seats, t);
      if (ext) db.prepare("UPDATE pay_grants SET until_ts=? WHERE id=?").run(addMonths(ext.until_ts, o.months), ext.id);
      else db.prepare("INSERT INTO pay_grants(ws,plan,seats,from_ts,until_ts,order_id) VALUES(?,?,?,?,?,?)").run(o.ws, o.plan, o.seats, t, addMonths(t, o.months), o.id);
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw e; }
  }
  async function verifyOrder(o) {
    if (o.status === "paid") return o;
    db.prepare("UPDATE pay_orders SET checked=? WHERE id=?").run(now(), o.id);
    const sigs = await rpc("getSignaturesForAddress", [o.reference, { limit: 5, commitment: "finalized" }]);
    for (const s of sigs || []) {
      if (s.err) continue;
      const used = db.prepare("SELECT 1 FROM pay_orders WHERE sig=?").get(s.signature);
      if (used) continue;
      const tx = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "finalized" }]);
      const r = checkTx(tx, o);
      if (r.ok) { grant(o, s.signature); log("ordine pagato", o.id, o.plan, o.seats, o.asset); break; }
    }
    return db.prepare("SELECT * FROM pay_orders WHERE id=?").get(o.id);
  }
  function expireOld() {
    db.prepare("UPDATE pay_orders SET status='expired' WHERE status='pending' AND expires+?<?").run(LATE_MS, now());
  }
  async function pollPending(max = 15) {
    expireOld();
    const rows = db.prepare("SELECT * FROM pay_orders WHERE status='pending' AND created<? AND (checked IS NULL OR checked<?) ORDER BY created LIMIT ?").all(now() - 8000, now() - 20_000, max);
    for (const o of rows) { try { await verifyOrder(o); } catch (e) { log("verifica ordine", o.id, e.message); } }
    return rows.length;
  }
  return { entitlement, cardSubs, quote, rates, createOrder, orderOut, verifyOrder, pollPending, checkTx, grantRows, expireOld, TREASURY };
}
