import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb } from "../server/lib/db.mjs";
import { createApp, romeMonth } from "../server/lib/app.mjs";

const W1 = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const W2 = "7EcDhSYGxXyscszYEp35KHN8vvw3svAuLKTzXwCFLtV";
const KEY = "k".repeat(40);

function setup(cfg = {}, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "premi-"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify(cfg));
  fs.writeFileSync(path.join(dir, "admin.key"), KEY);
  for (const [k, v] of Object.entries(extra.secrets || {})) fs.writeFileSync(path.join(dir, k), v);
  const clock = { t: Date.parse("2026-12-10T10:00:00Z") };
  const db = openDb(":memory:");
  const app = createApp({
    db, confDir: dir, now: () => clock.t, log: () => {}, fetchImpl: extra.fetchImpl,
    firmaSession: async (req) => { const w = req.headers["x-test-wallet"]; return w ? { autenticato: true, address: w } : { autenticato: false }; },
  });
  const server = http.createServer(app.handle);
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => {
    const port = server.address().port;
    const call = async (method, p, body, headers = {}) => {
      const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, headers: { "content-type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
      return { s: r.status, j: await r.json() };
    };
    const admin = (method, p, body) => call(method, "/api/premi/admin" + p, body, { "x-premi-admin": KEY, "x-staff-user": "tester", "x-real-ip": "1.2.3.4" });
    ok({ app, db, clock, call, admin, close: () => server.close() });
  }));
}
const as = (w) => ({ "x-test-wallet": w, "x-real-ip": "1.2.3.4" });
const claim = { premio: "amazon-it-2", email: "Mario@Example.com", maggiorenne: true, regole: true };

test("stato pubblico: anteprima, nessun premio erogato, catalogo con 4 premi (2 attivi)", async () => {
  const t = await setup();
  const { j } = await t.call("GET", "/api/premi/stato", null, { "x-real-ip": "1.1.1.1" });
  assert.equal(j.programma, "preview"); assert.equal(j.erogazione, "nessun premio ancora erogato");
  assert.equal(j.premi.length, 4); assert.equal(j.premi.filter((p) => p.attivo).length, 2);
  assert.ok(j.premi.every((p) => p.consegna === false));
  assert.equal(j.budget.mensile_eur, 50); assert.equal(j.budget.residuo_eur, 50);
  t.close();
});

test("senza accesso: login richiesto, nessun dato personale", async () => {
  const t = await setup();
  assert.equal((await t.call("POST", "/api/premi/richiedi", claim, { "x-real-ip": "1.1.1.1" })).s, 401);
  assert.equal((await t.call("GET", "/api/premi/me", null, { "x-real-ip": "1.1.1.1" })).j.autenticato, false);
  t.close();
});

test("regole di idoneità: anzianità, punti, conferme, email, premio non attivo", async () => {
  const t = await setup();
  assert.equal((await t.call("POST", "/api/premi/richiedi", claim, as(W1))).j.codice, "anzianita");
  await t.admin("POST", "/punti", { wallet: W1, punti: 30, motivo: "contributo verificato" });
  assert.equal((await t.call("POST", "/api/premi/richiedi", claim, as(W1))).j.codice, "anzianita"); // prima attività oggi
  t.clock.t += 8 * 86400000;
  assert.equal((await t.call("POST", "/api/premi/richiedi", claim, as(W1))).j.codice, "punti");
  await t.admin("POST", "/punti", { wallet: W1, punti: 20, motivo: "secondo contributo" });
  assert.equal((await t.call("POST", "/api/premi/richiedi", { ...claim, maggiorenne: false }, as(W1))).j.codice, "conferme");
  assert.equal((await t.call("POST", "/api/premi/richiedi", { ...claim, email: "no" }, as(W1))).j.codice, "email");
  assert.equal((await t.call("POST", "/api/premi/richiedi", { ...claim, premio: "paypal-5" }, as(W1))).j.codice, "non_attivo");
  t.close();
});

test("flusso anteprima: richiesta in coda, punti riservati, attesa 72h, mai erogata", async () => {
  const t = await setup();
  await t.admin("POST", "/punti", { wallet: W1, punti: 100, motivo: "contributi verificati" });
  t.clock.t += 8 * 86400000;
  const r = await t.call("POST", "/api/premi/richiedi", claim, as(W1));
  assert.equal(r.s, 200); assert.equal(r.j.richiesta.demo, true); assert.match(r.j.messaggio, /nessun premio viene erogato/);
  const id = r.j.richiesta.id;
  const me = (await t.call("GET", "/api/premi/me", null, as(W1))).j;
  assert.equal(me.saldo.disponibili, 60); assert.equal(me.richieste[0].stato, "in_coda");
  assert.equal(JSON.stringify(me).includes("example.com"), false); // l'email non torna al client
  assert.equal((await t.call("POST", "/api/premi/richiedi", claim, as(W1))).j.codice, "aperta");
  assert.equal((await t.admin("POST", `/richieste/${id}/approva`, {})).s, 409); // attesa
  t.clock.t += 73 * 3600000;
  assert.equal((await t.admin("POST", `/richieste/${id}/approva`, {})).s, 200);
  const e = await t.admin("POST", `/richieste/${id}/eroga`, { rif: "ORD-1" });
  assert.equal(e.s, 409); assert.equal(e.j.errore.includes("anteprima"), true);
  const ov = (await t.admin("GET", "/overview")).j;
  assert.equal(ov.budget.usato_eur, 0); // le richieste di anteprima non consumano budget
  assert.equal(ov.coda[0].email, "mario@example.com");
  t.close();
});

test("rifiuto: serve il motivo, libera i punti e cancella l'email", async () => {
  const t = await setup();
  await t.admin("POST", "/punti", { wallet: W1, punti: 100, motivo: "contributi verificati" });
  t.clock.t += 8 * 86400000;
  const id = (await t.call("POST", "/api/premi/richiedi", claim, as(W1))).j.richiesta.id;
  assert.equal((await t.admin("POST", `/richieste/${id}/rifiuta`, {})).s, 400);
  assert.equal((await t.admin("POST", `/richieste/${id}/rifiuta`, { nota: "account duplicato" })).s, 200);
  assert.equal((await t.call("GET", "/api/premi/me", null, as(W1))).j.saldo.disponibili, 100);
  assert.equal(t.db.prepare("SELECT email FROM richieste WHERE id=?").get(id).email, null);
  t.close();
});

test("programma attivo: budget mensile e tetto per persona", async () => {
  const t = await setup({ programma: "attivo", budget_mensile_eur: 6, tetto_utente_mensile_eur: 5, attesa_ore: 0, anzianita_giorni: 0 });
  for (const w of [W1, W2]) await t.admin("POST", "/punti", { wallet: w, punti: 400, motivo: "contributi verificati" });
  const a = await t.call("POST", "/api/premi/richiedi", { ...claim, premio: "amazon-it-5" }, as(W1));
  assert.equal(a.s, 200); assert.equal(a.j.richiesta.demo, false);
  await t.admin("POST", `/richieste/${a.j.richiesta.id}/rifiuta`, { nota: "test chiusura" });
  const b = await t.call("POST", "/api/premi/richiedi", { ...claim, premio: "amazon-it-5" }, as(W1));
  assert.equal(b.s, 200);
  await t.admin("POST", `/richieste/${b.j.richiesta.id}/approva`, {});
  // W1 ha già 5 € nel mese: il tetto per persona blocca un secondo buono
  const c = await t.call("POST", "/api/premi/richiedi", claim, as(W1));
  assert.equal(c.j.codice, "aperta");
  // W2: 5 € ma restano solo 1 € di budget
  const d = await t.call("POST", "/api/premi/richiedi", { ...claim, premio: "amazon-it-5" }, as(W2));
  assert.equal(d.j.codice, "budget");
  t.close();
});

test("erogazione: attivo ma fornitore senza chiave → bloccata; manuale → registra solo il riferimento", async () => {
  const t = await setup({ programma: "attivo", attesa_ore: 0, anzianita_giorni: 0, provider: "tremendous" });
  await t.admin("POST", "/punti", { wallet: W1, punti: 100, motivo: "contributi verificati" });
  const id = (await t.call("POST", "/api/premi/richiedi", claim, as(W1))).j.richiesta.id;
  await t.admin("POST", `/richieste/${id}/approva`, {});
  const e = await t.admin("POST", `/richieste/${id}/eroga`, {});
  assert.equal(e.s, 409); assert.match(e.j.errore, /Fornitore non pronto/);
  t.close();
  const m = await setup({ programma: "attivo", attesa_ore: 0, anzianita_giorni: 0 });
  await m.admin("POST", "/punti", { wallet: W1, punti: 100, motivo: "contributi verificati" });
  const id2 = (await m.call("POST", "/api/premi/richiedi", claim, as(W1))).j.richiesta.id;
  await m.admin("POST", `/richieste/${id2}/approva`, {});
  assert.equal((await m.admin("POST", `/richieste/${id2}/eroga`, {})).s, 502); // serve il riferimento
  const ok = await m.admin("POST", `/richieste/${id2}/eroga`, { rif: "ORD-77" });
  assert.equal(ok.s, 200);
  const row = m.db.prepare("SELECT stato,email,rif_fornitore FROM richieste WHERE id=?").get(id2);
  assert.deepEqual({ ...row }, { stato: "erogato", email: null, rif_fornitore: "ORD-77" });
  assert.equal((await m.admin("GET", "/overview")).j.budget.usato_eur, 2);
  m.close();
});

test("adattatore Tremendous (server finto): ordine idempotente, chiave solo nell'header, mai nei log", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return { status: 201, json: async () => ({ order: { id: "OR123", status: "EXECUTED" } }) }; };
  const logs = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "premi-"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ programma: "attivo", attesa_ore: 0, anzianita_giorni: 0, provider: "tremendous", provider_prodotti: { "amazon-it-2": "PRODX" } }));
  fs.writeFileSync(path.join(dir, "admin.key"), KEY); fs.writeFileSync(path.join(dir, "provider.key"), "TEST_KEY_ABCDEFGHIJKLMNOP");
  const clock = { t: Date.parse("2026-12-10T10:00:00Z") };
  const app = createApp({ db: openDb(":memory:"), confDir: dir, now: () => clock.t, log: (...a) => logs.push(JSON.stringify(a)), fetchImpl, firmaSession: async () => ({ autenticato: true, address: W1 }) });
  const I = app._internals;
  I.addPoints(W1, "staff", 100, "contributi verificati", "t");
  const r = I.richiedi(W1, claim); assert.equal(r.code, 200);
  assert.equal(I.decide(r.richiesta.id, "approva", "t", {}).code, 200);
  const e = await I.eroga(r.richiesta.id, "t", {});
  assert.equal(e.code, 200); assert.equal(e.rif, "OR123");
  const b = JSON.parse(calls[0].init.body);
  assert.equal(calls[0].url, "https://api.tremendous.com/api/v2/orders");
  assert.equal(calls[0].init.headers.Authorization, "Bearer TEST_KEY_ABCDEFGHIJKLMNOP");
  assert.equal(b.external_id, "ovpremi-" + r.richiesta.id); assert.equal(b.payment.funding_source_id, "BALANCE");
  assert.deepEqual(b.reward.products, ["PRODX"]); assert.equal(b.reward.value.denomination, 2); assert.equal(b.reward.value.currency_code, "EUR");
  assert.equal(logs.join("").includes("TEST_KEY_ABCDEFGHIJKLMNOP"), false);
  assert.equal(logs.join("").includes("example.com"), false);
});

test("sicurezza: admin senza chiave vietato, interno vietato da fuori, wallet non valido", async () => {
  const t = await setup();
  assert.equal((await t.call("GET", "/api/premi/admin/overview", null, { "x-real-ip": "1.2.3.4" })).s, 403);
  assert.equal((await t.call("GET", "/api/premi/admin/overview", null, { "x-premi-admin": "x".repeat(40), "x-real-ip": "1.2.3.4" })).s, 403);
  assert.equal((await t.call("POST", "/api/premi/internal/punti", { wallet: W1, fonte: "radar", punti: 5, motivo: "radar attivo" }, { "x-real-ip": "1.2.3.4" })).s, 403);
  assert.equal((await t.call("POST", "/api/premi/internal/punti", { wallet: W1, fonte: "radar", punti: 5, motivo: "radar attivo" })).s, 200); // locale
  assert.equal((await t.admin("POST", "/punti", { wallet: "abc", punti: 5, motivo: "motivo valido" })).s, 400);
  assert.equal((await t.admin("POST", "/punti", { wallet: W1, punti: -50, motivo: "correzione saldo" })).s, 409);
  assert.equal((await t.call("POST", "/api/premi/richiedi", claim, { ...as(W1), origin: "https://evil.example" })).s, 403);
  t.close();
});

test("mese di Roma", () => { assert.equal(romeMonth(Date.parse("2026-12-31T23:30:00Z")), "2027-01"); assert.equal(romeMonth(Date.parse("2026-12-05T10:00:00Z")), "2026-12"); });
