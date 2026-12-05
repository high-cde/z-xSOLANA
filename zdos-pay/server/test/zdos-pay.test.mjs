import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { verifySignature, parseHeader, signForTest } from "../lib/stripesig.mjs";
import { openDb } from "../lib/db.mjs";
import { createHandler, LINK_IDS } from "../lib/app.mjs";

const SECRET = "whsec_TESTfinto1234567890abcdef"; // segreto finto, solo per i test
const RK = "rk_test_FINTA1234567890abcdef";
const WALLET = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"; // indirizzo pubblico di esempio, solo per forma
const T0 = 1_800_000_000;

// ---------- firma ----------
test("firma: valida", () => {
  const body = '{"id":"evt_1","type":"x"}';
  const h = signForTest(body, SECRET, T0);
  assert.equal(verifySignature(body, h, SECRET, { nowS: T0 + 10 }).ok, true);
});
test("firma: Buffer e stringa equivalenti", () => {
  const body = '{"a":"è"}';
  const h = signForTest(body, SECRET, T0);
  assert.equal(verifySignature(Buffer.from(body), h, SECRET, { nowS: T0 }).ok, true);
});
test("firma: segreto sbagliato", () => {
  const body = "{}"; const h = signForTest(body, "whsec_ALTRO_segreto_xxxxxxxxxx", T0);
  assert.deepEqual(verifySignature(body, h, SECRET, { nowS: T0 }), { ok: false, motivo: "firma_non_valida" });
});
test("firma: corpo alterato", () => {
  const h = signForTest('{"a":1}', SECRET, T0);
  assert.equal(verifySignature('{"a":2}', h, SECRET, { nowS: T0 }).motivo, "firma_non_valida");
});
test("firma: timestamp alterato", () => {
  const h = signForTest("{}", SECRET, T0).replace(`t=${T0}`, `t=${T0 + 1}`);
  assert.equal(verifySignature("{}", h, SECRET, { nowS: T0 }).motivo, "firma_non_valida");
});
test("firma: fuori tolleranza (301 s) e dentro (300 s)", () => {
  const h = signForTest("{}", SECRET, T0);
  assert.equal(verifySignature("{}", h, SECRET, { nowS: T0 + 301 }).motivo, "timestamp_fuori_tolleranza");
  assert.equal(verifySignature("{}", h, SECRET, { nowS: T0 + 300 }).ok, true);
  assert.equal(verifySignature("{}", h, SECRET, { nowS: T0 - 301 }).motivo, "timestamp_fuori_tolleranza");
});
test("firma: tolleranza 0 rifiutata", () => {
  const h = signForTest("{}", SECRET, T0);
  assert.equal(verifySignature("{}", h, SECRET, { toleranceS: 0, nowS: T0 }).ok, false);
});
test("firma: intestazione mancante o malformata", () => {
  for (const h of [undefined, "", "t=abc,v1=zz", `t=${T0}`, `v1=${"a".repeat(64)}`]) assert.equal(verifySignature("{}", h, SECRET, { nowS: T0 }).ok, false);
});
test("firma: più v1, basta una valida (rotazione segreto)", () => {
  const good = signForTest("{}", SECRET, T0).split("v1=")[1];
  const h = `t=${T0},v1=${"0".repeat(64)},v1=${good}`;
  assert.equal(parseHeader(h).v1.length, 2);
  assert.equal(verifySignature("{}", h, SECRET, { nowS: T0 }).ok, true);
});
test("firma: segreto mancante", () => {
  assert.equal(verifySignature("{}", signForTest("{}", SECRET, T0), "", { nowS: T0 }).motivo, "segreto_mancante");
});

// ---------- servizio ----------
function setup({ keys = true, links } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zp-"));
  if (keys) { fs.writeFileSync(path.join(dir, "stripe.restricted"), RK + "\n"); fs.writeFileSync(path.join(dir, "stripe.webhook"), SECRET + "\n"); }
  if (links) fs.writeFileSync(path.join(dir, "links.json"), JSON.stringify(links));
  const db = openDb(":memory:");
  const calls = [];
  let n = 0;
  const stripe = async (key, p, params) => {
    calls.push({ key, p, params });
    if (p === "/v1/customers") return { id: "cus_TEST" + (++n), livemode: false };
    if (p === "/v1/checkout/sessions") return { id: "cs_test_SESSIONE" + (++n) + "abcdefghij", url: "https://checkout.stripe.com/c/pay/cs_test_x" };
    if (p === "/v1/billing_portal/sessions") return { id: "bps_TEST", url: "https://billing.stripe.com/p/session/test_x" };
    if (/^\/v1\/checkout\/sessions\/cs_[\w]+\/expire$/.test(p)) return { id: p.split("/")[4], status: "expired" };
    throw new Error("inatteso");
  };
  const state = { session: { autenticato: true, address: WALLET } };
  const clock = { t: T0 * 1000 };
  const handler = createHandler({ db, confDir: dir, stripe, firmaSession: async () => state.session, now: () => clock.t, log: () => {} });
  const srv = http.createServer(handler);
  return new Promise((resolve) => srv.listen(0, "127.0.0.1", () => resolve({ srv, db, calls, state, clock, dir, port: srv.address().port, close: () => { srv.closeAllConnections(); srv.close(); } })));
}
async function req(ctx, method, p, { headers = {}, body } = {}) {
  const r = await fetch(`http://127.0.0.1:${ctx.port}${p}`, { method, headers, body });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, json: j, headers: r.headers };
}
const ORIGIN = { Origin: "https://x-zdos.it" };
const evt = (type, obj, id = "evt_" + Math.random().toString(36).slice(2)) => JSON.stringify({ id, type, livemode: false, data: { object: obj } });
const hook = (ctx, body, secret = SECRET, t = T0) => req(ctx, "POST", "/api/pay/stripe/webhook", { headers: { "Stripe-Signature": signForTest(body, secret, t), "Content-Type": "application/json" }, body });

test("stato: senza chiavi = 'chiave mancante'", async () => {
  const c = await setup({ keys: false });
  const r = await req(c, "GET", "/api/pay/status");
  assert.equal(r.status, 200);
  assert.equal(r.json.stato, "chiave mancante");
  assert.deepEqual(r.json.chiavi, { restricted: false, webhook: false });
  assert.equal(r.json.pagamenti_link, "in attivazione");
  assert.equal(JSON.stringify(r.json).includes("rk_"), false);
  c.close();
});
test("stato: con chiavi = attivo, modalita test, la chiave non compare mai", async () => {
  const c = await setup();
  const r = await req(c, "GET", "/api/pay/status");
  assert.equal(r.json.stato, "attivo"); assert.equal(r.json.modalita, "test");
  assert.equal(JSON.stringify(r.json).includes(RK), false);
  c.close();
});
test("chiave in formato sbagliato = come mancante", async () => {
  const c = await setup({ keys: false });
  fs.writeFileSync(path.join(c.dir, "stripe.restricted"), "sk_live_NONRESTRICTED1234567890\n");
  fs.writeFileSync(path.join(c.dir, "stripe.webhook"), SECRET);
  assert.equal((await req(c, "GET", "/api/pay/status")).json.stato, "chiave mancante");
  c.close();
});
test("verify/start senza chiavi: 503 chiave mancante, nessuna chiamata a Stripe", async () => {
  const c = await setup({ keys: false });
  const r = await req(c, "POST", "/api/pay/verify/start", { headers: ORIGIN });
  assert.equal(r.status, 503); assert.equal(r.json.stato, "chiave mancante"); assert.equal(c.calls.length, 0);
  c.close();
});
test("verify/start: origine non ammessa, senza sessione wallet", async () => {
  const c = await setup();
  assert.equal((await req(c, "POST", "/api/pay/verify/start", { headers: { Origin: "https://evil.example" } })).status, 403);
  assert.equal((await req(c, "POST", "/api/pay/verify/start", { headers: { Origin: "https://ourvelvet.online" } })).status, 403);
  assert.equal((await req(c, "POST", "/api/pay/verify/start")).status, 403);
  c.state.session = { autenticato: false };
  assert.equal((await req(c, "POST", "/api/pay/verify/start", { headers: ORIGIN })).status, 401);
  assert.equal(c.calls.length, 0);
  c.close();
});
test("verify/start: crea cliente e sessione mode=setup con card+sepa_debit, nessun importo", async () => {
  const c = await setup();
  const r = await req(c, "POST", "/api/pay/verify/start", { headers: ORIGIN });
  assert.equal(r.status, 200); assert.match(r.json.url, /^https:\/\/checkout\.stripe\.com\//);
  const s = c.calls.find((x) => x.p === "/v1/checkout/sessions").params;
  assert.equal(s.mode, "setup"); assert.equal(s.currency, "eur");
  assert.deepEqual(s.payment_method_types, ["card", "sepa_debit"]);
  assert.equal(s.metadata.wallet, WALLET);
  assert.ok(s.success_url.startsWith("https://x-zdos.it/verifica-metodo/"));
  assert.equal("line_items" in s, false); assert.equal("amount" in s, false);
  assert.equal(c.calls.every((x) => x.key === RK), true);
  const row = c.db.prepare("SELECT * FROM verifiche WHERE wallet=?").get(WALLET);
  assert.equal(row.stato, "in_attesa");
  c.close();
});
test("webhook: senza segreto 503; firma sbagliata 400; timestamp vecchio 400", async () => {
  const c0 = await setup({ keys: false });
  assert.equal((await hook(c0, evt("x", {}))).status, 503); c0.close();
  const c = await setup();
  const b = evt("x", {});
  assert.equal((await hook(c, b, "whsec_SBAGLIATO_segreto_1234567890")).status, 400);
  assert.equal((await hook(c, b, SECRET, T0 - 400)).status, 400);
  assert.equal((await req(c, "POST", "/api/pay/stripe/webhook", { body: b })).status, 400);
  c.close();
});
test("webhook: checkout.session.completed (setup) marca verificato; poi duplicato idempotente", async () => {
  const c = await setup();
  const st = await req(c, "POST", "/api/pay/verify/start", { headers: ORIGIN });
  const sid = c.calls.length && c.db.prepare("SELECT session_id FROM sessioni").get().session_id;
  const cus = c.db.prepare("SELECT customer_id FROM verifiche").get().customer_id;
  const b = evt("checkout.session.completed", { id: sid, mode: "setup", status: "complete", customer: cus }, "evt_UNO");
  const r1 = await hook(c, b); assert.equal(r1.status, 200); assert.equal(r1.json.esito, "verificato");
  const row = c.db.prepare("SELECT * FROM verifiche WHERE wallet=?").get(WALLET);
  assert.equal(row.stato, "verificato"); assert.ok(row.verificato_il);
  const r2 = await hook(c, b); assert.equal(r2.json.duplicato, true);
  assert.equal(c.db.prepare("SELECT COUNT(*) n FROM eventi_stripe").get().n, 1);
  // lo stato per la pagina di ritorno non espone il wallet
  const s = await req(c, "GET", "/api/pay/verify/status?s=" + sid);
  assert.equal(s.json.stato, "verificato"); assert.equal(JSON.stringify(s.json).includes(WALLET), false);
  // lo stato del wallet in sessione
  const m = await req(c, "GET", "/api/pay/verify/status");
  assert.equal(m.json.verificato, true);
  c.close();
});
test("webhook: setup_intent.succeeded marca verificato", async () => {
  const c = await setup();
  await req(c, "POST", "/api/pay/verify/start", { headers: ORIGIN });
  const cus = c.db.prepare("SELECT customer_id FROM verifiche").get().customer_id;
  const r = await hook(c, evt("setup_intent.succeeded", { id: "seti_1", customer: cus }));
  assert.equal(r.json.esito, "verificato");
  c.close();
});
test("webhook: sessione o cliente sconosciuti non verificano nessuno", async () => {
  const c = await setup();
  await req(c, "POST", "/api/pay/verify/start", { headers: ORIGIN });
  const r1 = await hook(c, evt("checkout.session.completed", { id: "cs_test_SCONOSCIUTA1234", mode: "setup", status: "complete", customer: "cus_X" }));
  assert.equal(r1.json.esito, "sessione_sconosciuta");
  const r2 = await hook(c, evt("setup_intent.succeeded", { id: "seti_2", customer: "cus_ALTRO" }));
  assert.equal(r2.json.esito, "cliente_sconosciuto");
  const sid = c.db.prepare("SELECT session_id FROM sessioni").get().session_id;
  const r3 = await hook(c, evt("checkout.session.completed", { id: sid, mode: "setup", status: "complete", customer: "cus_DIVERSO" }));
  assert.equal(r3.json.esito, "cliente_non_corrispondente");
  assert.equal(c.db.prepare("SELECT stato FROM verifiche").get().stato, "in_attesa");
  c.close();
});
test("webhook: eventi di acquisto (Payment Link) ignorati, 200", async () => {
  const c = await setup();
  const r = await hook(c, evt("checkout.session.completed", { id: "cs_live_PAGAMENTO1234", mode: "payment", status: "complete" }));
  assert.equal(r.status, 200); assert.equal(r.json.esito, "ignorato");
  c.close();
});
test("links: active=false non espone nessun URL", async () => {
  const links = Object.fromEntries(LINK_IDS.map((id, i) => [id, "https://buy.stripe.com/test" + String(i).padStart(8, "0")]));
  const c = await setup({ links: { active: false, contact_email: "", links } });
  const r = await req(c, "GET", "/api/pay/links");
  assert.equal(r.json.active, false); assert.deepEqual(r.json.links, {});
  c.close();
});
test("links: active=true espone solo URL buy.stripe.com validi", async () => {
  const c = await setup({ links: { active: true, contact_email: "ciao@example.org", links: { zdesk_pass7: "https://buy.stripe.com/5kQ9ANbYYal4g2G3Fu1gs00", zdesk_pro: "https://evil.example/x", zdesk_mensile: "http://buy.stripe.com/abcdefgh12", social_pro: "https://buy.stripe.com/eVq7sF1kkal42bQ2Bq1gs09" } } });
  const r = await req(c, "GET", "/api/pay/links", { headers: { Origin: "https://zdesk.x-zdos.it" } });
  assert.deepEqual(Object.keys(r.json.links).sort(), ["social_pro", "zdesk_pass7"]);
  assert.equal(r.json.contact_email, "ciao@example.org");
  assert.equal(r.headers.get("access-control-allow-origin"), "https://zdesk.x-zdos.it");
  c.close();
});
test("links: file mancante o rotto = inattivo", async () => {
  const c = await setup();
  assert.equal((await req(c, "GET", "/api/pay/links")).json.active, false);
  fs.writeFileSync(path.join(c.dir, "links.json"), "{rotto");
  assert.equal((await req(c, "GET", "/api/pay/links")).json.active, false);
  c.close();
});
test("internal/eligible: 404 se passa da nginx (x-real-ip), ok da localhost", async () => {
  const c = await setup();
  assert.equal((await req(c, "GET", "/api/pay/internal/eligible?wallet=" + WALLET, { headers: { "X-Real-IP": "1.2.3.4" } })).status, 404);
  const r = await req(c, "GET", "/api/pay/internal/eligible?wallet=" + WALLET);
  assert.equal(r.status, 200); assert.equal(r.json.verificato, false);
  c.close();
});

// ---------- ZDESK Pro (Payment Link -> wallet) ----------
test("pro: checkout.session.completed su link Pro con wallet attiva il Pro; duplicato ignorato; altri link ignorati", async () => {
  const { PRO_PLANS } = await import("../lib/app.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zp-pro-"));
  fs.writeFileSync(path.join(dir, "stripe.webhook"), SECRET);
  const db = openDb(path.join(dir, "pay.db"));
  let nowMs = T0 * 1000;
  const h = createHandler({ db, confDir: dir, stripe: async () => ({}), firmaSession: async () => ({ autenticato: true, address: WALLET }), now: () => nowMs, log: () => {} });
  const srv = http.createServer(h); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;
  async function post(ev) {
    const body = JSON.stringify(ev);
    const r = await fetch(`http://127.0.0.1:${port}/api/pay/stripe/webhook`, { method: "POST", headers: { "stripe-signature": signForTest(body, SECRET, T0), "content-type": "application/json" }, body });
    return { status: r.status, j: await r.json() };
  }
  const plink = Object.keys(PRO_PLANS).find((k) => PRO_PLANS[k].id === "zdesk_mensile");
  const base = { type: "checkout.session.completed", livemode: false, data: { object: { id: "cs_test_aaaaaaaaaaaa1", mode: "subscription", payment_status: "paid", payment_link: plink, client_reference_id: WALLET, customer: "cus_x", subscription: "sub_x" } } };
  let r = await post({ ...base, id: "evt_pro1" });
  assert.equal(r.j.esito, "pro_attivato");
  r = await post({ ...base, id: "evt_pro1" });
  assert.equal(r.j.duplicato, true);
  r = await post({ ...base, id: "evt_pro2", data: { object: { ...base.data.object, id: "cs_test_bbbbbbbbbbbb2", payment_link: "plink_altro" } } });
  assert.equal(r.j.esito, "ignorato");
  r = await post({ ...base, id: "evt_pro3", data: { object: { ...base.data.object, id: "cs_test_cccccccccccc3", client_reference_id: null } } });
  assert.equal(r.j.esito, "pro_senza_wallet");
  let s = await (await fetch(`http://127.0.0.1:${port}/api/pay/pro/status`)).json();
  assert.equal(s.pro, true); assert.equal(s.piano, "zdesk_mensile");
  r = await post({ id: "evt_pro4", type: "customer.subscription.deleted", livemode: false, data: { object: { id: "sub_x", current_period_end: T0 + 10 } } });
  assert.equal(r.j.esito, "pro_disdetto");
  nowMs = (T0 + 11) * 1000;
  s = await (await fetch(`http://127.0.0.1:${port}/api/pay/pro/status`)).json();
  assert.equal(s.pro, false);
  // senza firma: 400
  const bad = await fetch(`http://127.0.0.1:${port}/api/pay/stripe/webhook`, { method: "POST", body: "{}" });
  assert.equal(bad.status, 400);
  srv.close();
});

// ---------- Velvet Shop (sessioni interne + webhook) ----------
test("shop: sessione solo da localhost, importo verificato dal webhook, stato interno", async () => {
  const c = await setup();
  const base = `http://127.0.0.1:${c.port}`;
  // da nginx (x-real-ip) -> 404
  let r = await fetch(base + "/api/pay/internal/shop/session", { method: "POST", headers: { "x-real-ip": "1.2.3.4" }, body: JSON.stringify({ order: "abcdefghij", importo_cent: 500, nome: "x" }) });
  assert.equal(r.status, 404);
  // parametri non validi
  r = await fetch(base + "/api/pay/internal/shop/session", { method: "POST", body: JSON.stringify({ order: "abc", importo_cent: 10 }) });
  assert.equal(r.status, 400);
  r = await fetch(base + "/api/pay/internal/shop/session", { method: "POST", body: JSON.stringify({ order: "abcdefghij", importo_cent: 499, nome: "Pack suoni" }) });
  const j = await r.json();
  assert.equal(j.ok, true);
  const call = c.calls.at(-1);
  assert.equal(call.params.mode, "payment");
  assert.equal(call.params.client_reference_id, "abcdefghij");
  assert.equal(call.params.line_items[0].price_data.unit_amount, 499);
  assert.match(call.params.success_url, /^https:\/\/x-zdos\.it\/pagamenti\/esito\//);
  assert.equal(call.params.payment_intent_data.transfer_data, undefined);
  let st = await (await fetch(base + "/api/pay/internal/shop/status?order=abcdefghij")).json();
  assert.equal(st.stato, "in_attesa");
  async function post(ev) {
    const body = JSON.stringify(ev);
    const rr = await fetch(base + "/api/pay/stripe/webhook", { method: "POST", headers: { "stripe-signature": signForTest(body, SECRET, T0) }, body });
    return (await rr.json()).esito;
  }
  const obj = { id: j.session_id, mode: "payment", payment_status: "paid", amount_total: 400, currency: "eur", client_reference_id: "abcdefghij", metadata: { zdos_shop: "1", order: "abcdefghij" } };
  assert.equal(await post({ id: "evt_s1", type: "checkout.session.completed", livemode: false, data: { object: obj } }), "shop_importo_non_corrispondente");
  assert.equal(await post({ id: "evt_s2", type: "checkout.session.completed", livemode: false, data: { object: { ...obj, amount_total: 499 } } }), "shop_pagato");
  st = await (await fetch(base + "/api/pay/internal/shop/status?order=abcdefghij")).json();
  assert.equal(st.stato, "pagato");
  // connect: destination charge solo con acct_ valido e fee < importo
  r = await fetch(base + "/api/pay/internal/shop/session", { method: "POST", body: JSON.stringify({ order: "bbbbbbbbbb", importo_cent: 1000, nome: "x", connect: { destination: "acct_1234567890AB", application_fee_cent: 100 } }) });
  assert.equal((await r.json()).ok, true);
  assert.equal(c.calls.at(-1).params.payment_intent_data.transfer_data.destination, "acct_1234567890AB");
  assert.equal(c.calls.at(-1).params.payment_intent_data.application_fee_amount, 100);
  c.close();
});

// ---------- xCLOUD (abbonamenti Pro/Team con carta) ----------
const WSID = "ws_TESTxcloud01";
async function xcSession(c, body) { return req(c, "POST", "/api/pay/internal/xcloud/session", { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
test("xcloud: sessione subscription mensile, prezzo e posti decisi dal server, solo da localhost", async () => {
  const c = await setup();
  const r = await xcSession(c, { ws: WSID, plan: "pro", seats: 3 });
  assert.equal(r.status, 200); assert.match(r.json.url, /^https:\/\/checkout\.stripe\.com\//);
  const s = c.calls.find((x) => x.p === "/v1/checkout/sessions").params;
  assert.equal(s.mode, "subscription"); assert.equal(s.client_reference_id, WSID);
  const li = s.line_items[0];
  assert.equal(li.quantity, 3); assert.equal(li.price_data.unit_amount, 700); assert.equal(li.price_data.currency, "eur"); assert.equal(li.price_data.recurring.interval, "month");
  assert.equal(s.metadata.xcloud, "1"); assert.equal(s.subscription_data.metadata.ws, WSID);
  assert.match(s.custom_text.submit.message, /14 giorni/);
  assert.ok(s.success_url.startsWith("https://x-zdos.it/xcloud/app/"));
  assert.equal((await xcSession(c, { ws: WSID, plan: "team", seats: 2 })).status, 200);
  assert.equal(c.calls.filter((x) => x.p === "/v1/checkout/sessions").pop().params.line_items[0].price_data.unit_amount, 1200);
  // dall'esterno (nginx aggiunge x-real-ip) non esiste
  const ext = await req(c, "POST", "/api/pay/internal/xcloud/session", { headers: { "X-Real-IP": "1.2.3.4", "Content-Type": "application/json" }, body: JSON.stringify({ ws: WSID, plan: "pro", seats: 1 }) });
  assert.equal(ext.status, 404);
  c.close();
});
test("xcloud: parametri non validi (piano, posti, ws) rifiutati senza chiamare Stripe", async () => {
  const c = await setup();
  for (const b of [{ ws: WSID, plan: "gratis", seats: 1 }, { ws: WSID, plan: "pro", seats: 0 }, { ws: WSID, plan: "pro", seats: 101 }, { ws: WSID, plan: "pro", seats: 1.5 }, { ws: "x", plan: "pro", seats: 1 }, { ws: WSID, plan: "pro", seats: "3" }])
    assert.equal((await xcSession(c, b)).status, 400, JSON.stringify(b));
  assert.equal(c.calls.length, 0);
  c.close();
});
test("xcloud: webhook attiva, rinnova (anche API recente), disdice; importo errato rifiutato; eventi duplicati ignorati", async () => {
  const c = await setup();
  const s1 = (await xcSession(c, { ws: WSID, plan: "pro", seats: 2 })).json.session_id;
  const get = async () => (await req(c, "GET", "/api/pay/internal/xcloud?ws=" + WSID)).json.subs;
  assert.deepEqual(await get(), []);
  // importo non corrispondente: non attiva
  let r = await hook(c, evt("checkout.session.completed", { id: s1, mode: "subscription", payment_status: "paid", subscription: "sub_x1", customer: "cus_x1", amount_total: 700, currency: "eur", metadata: { xcloud: "1" } }));
  assert.equal(r.json.esito, "xcloud_importo_non_corrispondente"); assert.deepEqual(await get(), []);
  // sessione sconosciuta
  r = await hook(c, evt("checkout.session.completed", { id: "cs_test_ignota", mode: "subscription", payment_status: "paid", subscription: "sub_x9", amount_total: 1400, currency: "eur", metadata: { xcloud: "1" } }));
  assert.equal(r.json.esito, "xcloud_sessione_sconosciuta");
  // pagamento completato
  const id = "evt_dup1";
  r = await hook(c, evt("checkout.session.completed", { id: s1, mode: "subscription", payment_status: "paid", subscription: "sub_x1", customer: "cus_x1", amount_total: 1400, currency: "eur", metadata: { xcloud: "1" } }, id));
  assert.equal(r.json.esito, "xcloud_attivato");
  let subs = await get();
  assert.equal(subs.length, 1); assert.equal(subs[0].piano, "pro"); assert.equal(subs[0].posti, 2); assert.equal(subs[0].stato, "attivo");
  assert.equal((await hook(c, evt("checkout.session.completed", { id: s1, mode: "subscription" }, id))).json.duplicato, true);
  // rinnovo (campo classico) e rinnovo (campo API recente)
  const end = Math.floor(clockEnd(c) / 1000);
  r = await hook(c, evt("invoice.paid", { subscription: "sub_x1", lines: { data: [{ period: { end } }] } }));
  assert.equal(r.json.esito, "xcloud_rinnovato");
  r = await hook(c, evt("invoice.paid", { parent: { subscription_details: { subscription: "sub_x1" } }, lines: { data: [{ period: { end: end + 31 * 86400 } }] } }));
  assert.equal(r.json.esito, "xcloud_rinnovato");
  subs = await get(); assert.ok(Date.parse(subs[0].fino_al) >= (end + 31 * 86400) * 1000);
  // un abbonamento ZDESK non viene toccato da xCLOUD: invoice.paid di una sub sconosciuta segue il flusso esistente
  assert.equal((await hook(c, evt("invoice.paid", { subscription: "sub_zdesk", lines: { data: [] } }))).json.esito, "abbonamento_sconosciuto");
  // disdetta: l'accesso termina
  r = await hook(c, evt("customer.subscription.deleted", { id: "sub_x1", current_period_end: end + 99999 }));
  assert.equal(r.json.esito, "xcloud_disdetto"); assert.deepEqual(await get(), []);
  c.close();
});
test("xcloud: gli acquisti ZDESK Pro non sono toccati", async () => {
  const c = await setup();
  const r = await hook(c, evt("checkout.session.completed", { id: "cs_test_z1", mode: "subscription", payment_status: "paid", payment_link: "plink_1UgsOz8vAKyPRZKPwQjzMR1m", client_reference_id: WALLET, subscription: "sub_z1", customer: "cus_z1" }));
  assert.equal(r.json.esito, "pro_attivato");
  c.close();
});
test("xcloud: portale e scadenza sessione", async () => {
  const c = await setup();
  const s1 = (await xcSession(c, { ws: WSID, plan: "team", seats: 1 })).json.session_id;
  assert.equal((await req(c, "POST", "/api/pay/internal/xcloud/portal", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ws: WSID }) })).status, 404); // nessun abbonamento ancora
  await hook(c, evt("checkout.session.completed", { id: s1, mode: "subscription", payment_status: "paid", subscription: "sub_p1", customer: "cus_p1", amount_total: 1200, currency: "eur", metadata: { xcloud: "1" } }));
  const p = await req(c, "POST", "/api/pay/internal/xcloud/portal", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ws: WSID }) });
  assert.equal(p.status, 200); assert.match(p.json.url, /^https:\/\//);
  assert.equal(c.calls.find((x) => x.p === "/v1/billing_portal/sessions").params.customer, "cus_p1");
  assert.equal((await req(c, "POST", "/api/pay/internal/xcloud/expire", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: s1 }) })).status, 200);
  assert.equal((await req(c, "POST", "/api/pay/internal/xcloud/expire", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: "cs_test_nonmia" }) })).status, 404);
  c.close();
});
function clockEnd(c) { return c.clock.t + 31 * 86400000; }
