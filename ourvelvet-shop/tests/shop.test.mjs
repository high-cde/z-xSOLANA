// Test Velvet Shop (servizio isolato: firma, zdos-pay e Solana simulati). © 2026 ZDOS1.3
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { openDb } from "../server/lib/db.mjs";
import { createApp } from "../server/lib/app.mjs";
import * as sol from "../server/lib/solana.mjs";
import { Keypair } from "@solana/web3.js";

const OFF = Keypair.generate().publicKey.toBase58();   // wallet "ufficiale" di prova
const CRE = Keypair.generate().publicKey.toBase58();   // creator terzo di prova
const BUY = Keypair.generate().publicKey.toBase58();   // acquirente di prova
const FEE = Keypair.generate().publicKey.toBase58();

async function setup(cfg = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shop-"));
  const conf = path.join(dir, "conf"); fs.mkdirSync(conf);
  fs.writeFileSync(path.join(conf, "config.json"), JSON.stringify({ fee_bps: 500, fee_wallet: "", solana_pay: "in_attesa", stripe: "attivo", official_wallets: [OFF], ...cfg }));
  fs.writeFileSync(path.join(conf, "admin.key"), "k".repeat(40));
  fs.writeFileSync(path.join(conf, "dl.secret"), "s".repeat(48));
  const db = openDb(":memory:");
  const state = { wallet: null, pay: {}, solPaid: null };
  const payInternal = {
    async session(b) { state.lastSession = b; state.pay[b.order] = { session_id: "cs_test_" + b.order, importo_cent: b.importo_cent, stato: "in_attesa" }; return { ok: true, url: "https://checkout.stripe.com/c/pay/x", session_id: "cs_test_" + b.order }; },
    async status(o) { return state.pay[o] || { stato: "sconosciuto" }; },
  };
  const fakeSol = { ...sol, findPayment: async () => state.solPaid, buildTransaction: async () => "BASE64TX" };
  const app = createApp({ db, dataDir: path.join(dir, "data"), confDir: conf, firmaSession: async () => (state.wallet ? { autenticato: true, address: state.wallet } : { autenticato: false }), payInternal, sol: fakeSol, eurPrices: async () => ({ SOL: 200, USDC: 0.95, il: "x" }), makeConnection: () => ({}), log: () => {} });
  const srv = http.createServer(app.handle);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const H = { "x-real-ip": "10.0.0.1", origin: "https://ourvelvet.online" };
  const call = async (method, p, body, extra = {}) => {
    const init = { method, headers: { ...H, ...extra } };
    if (body !== undefined) { if (Buffer.isBuffer(body)) init.body = body; else { init.body = JSON.stringify(body); init.headers["content-type"] = "application/json"; } }
    const r = await fetch(base + p, init);
    const ct = r.headers.get("content-type") || "";
    return { status: r.status, j: ct.includes("json") ? await r.json() : null, r };
  };
  const adm = (method, p, body) => call(method, p, body, { "x-shop-admin": "k".repeat(40), "x-staff-user": "doc" });
  return { dir, db, state, app, call, adm, conf, close: () => { srv.closeAllConnections(); srv.close(); } };
}
const WAV = () => { const b = Buffer.alloc(64); b.write("RIFF", 0); b.write("WAVE", 8); return b; };
const PNG = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);

async function makeProduct(t, wallet, handle, body) {
  t.state.wallet = wallet;
  let r = await t.call("POST", "/api/shop/creator", { handle, nome: handle, bio: "bio", regole: true });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await t.call("POST", "/api/shop/products", body);
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const id = r.j.prodotto.id;
  r = await t.call("PUT", `/api/shop/products/${id}/file`, WAV(), { "x-file-name": "suono.wav" });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await t.call("PUT", `/api/shop/products/${id}/cover`, PNG(), { "x-file-name": "c.png" });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await t.call("POST", `/api/shop/products/${id}/submit`, {});
  assert.equal(r.j.stato, "in_revisione");
  r = await t.adm("POST", `/admin/products/${id}/approva`, {});
  assert.equal(r.j.stato, "approvato");
  return id;
}

test("onboarding, regole, moderazione, vetrina", async () => {
  const t = await setup();
  t.state.wallet = CRE;
  let r = await t.call("POST", "/api/shop/creator", { handle: "nuovo_creator", regole: false });
  assert.equal(r.status, 400);
  r = await t.call("POST", "/api/shop/creator", { handle: "admin", regole: true });
  assert.equal(r.status, 400);
  r = await t.call("POST", "/api/shop/creator", { handle: "nuovo_creator", nome: "Nuovo", regole: true });
  assert.equal(r.status, 200);
  r = await t.call("POST", "/api/shop/products", { titolo: "Servizio escort a domicilio" });
  assert.equal(r.status, 400); assert.match(r.j.errore, /escort/);
  r = await t.call("POST", "/api/shop/products", { titolo: "Pack teen", descrizione: "x" });
  assert.equal(r.status, 400); assert.match(r.j.errore, /minori/);
  r = await t.call("POST", "/api/shop/products", { titolo: "Preset 100x garantito", descrizione: "rendimento garantito" });
  assert.equal(r.status, 400);
  r = await t.call("POST", "/api/shop/products", { titolo: "Loop ambient", prezzo_cent: 50 });
  assert.equal(r.status, 400); // minimo 1 €
  r = await t.call("POST", "/api/shop/products", { titolo: "Loop ambient", prezzo_cent: 300, tags: "ambient, loop" });
  const id = r.j.prodotto.id;
  r = await t.call("PUT", `/api/shop/products/${id}/file`, Buffer.from("MZ....."), { "x-file-name": "x.exe" });
  assert.equal(r.status, 415);
  r = await t.call("PUT", `/api/shop/products/${id}/file`, Buffer.from("non sono un wav"), { "x-file-name": "x.wav" });
  assert.equal(r.status, 415);
  r = await t.call("POST", `/api/shop/products/${id}/submit`, {});
  assert.equal(r.status, 400); // manca il file
  r = await t.call("PUT", `/api/shop/products/${id}/file`, WAV(), { "x-file-name": "loop.wav" });
  assert.equal(r.j.prodotto.tipo, "audio");
  r = await t.call("POST", `/api/shop/products/${id}/submit`, {});
  // non pubblico finché in revisione
  t.state.wallet = null;
  r = await t.call("GET", "/api/shop/products");
  assert.equal(r.j.prodotti.length, 0);
  r = await t.call("GET", `/api/shop/p/${id}`);
  assert.equal(r.status, 404);
  // staff: senza chiave 404
  r = await t.call("GET", "/admin/queue");
  assert.equal(r.status, 404);
  r = await t.adm("GET", "/admin/queue");
  assert.equal(r.j.coda.length, 1);
  r = await t.adm("POST", `/admin/products/${id}/rifiuta`, {});
  assert.equal(r.status, 400); // serve il motivo
  r = await t.adm("POST", `/admin/products/${id}/approva`, {});
  r = await t.call("GET", "/api/shop/products?tipo=audio&tag=ambient");
  assert.equal(r.j.prodotti.length, 1);
  const pp = r.j.prodotti[0];
  assert.equal(pp.vendibile, false); // creator terzo, Connect e Solana non attivi
  assert.equal(pp.metodi.solana_in_attesa, true);
  r = await t.call("GET", "/api/shop/c/nuovo_creator");
  assert.equal(r.j.prodotti.length, 1);
  // modifica di un approvato -> torna bozza
  t.state.wallet = CRE;
  r = await t.call("PATCH", `/api/shop/products/${id}`, { prezzo_cent: 400 });
  assert.equal(r.j.prodotto.stato, "bozza");
  // origine estranea
  r = await t.call("PATCH", `/api/shop/products/${id}`, { prezzo_cent: 500 }, { origin: "https://evil.example" });
  assert.equal(r.status, 403);
  t.close();
});

test("gratis: acquisto, libreria, download firmato e scadenza", async () => {
  const t = await setup();
  const id = await makeProduct(t, OFF, "zdos_shop", { titolo: "Starter gratis", prezzo_cent: 0 });
  t.state.wallet = BUY;
  let r = await t.call("POST", "/api/shop/checkout", { product_id: id });
  assert.equal(r.status, 400); // conferma 18+
  r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true });
  assert.equal(r.j.stato, "pagato");
  const oid = r.j.ordine;
  r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true });
  assert.equal(r.j.gia_acquistato, true);
  r = await t.call("GET", "/api/shop/library");
  assert.equal(r.j.acquisti.length, 1);
  r = await t.call("POST", `/api/shop/download/${oid}`, {});
  const url = r.j.url;
  const d = await t.call("GET", url);
  assert.equal(d.status, 200);
  assert.match(d.r.headers.get("content-disposition"), /attachment/);
  // link manomesso
  const bad = await t.call("GET", url.slice(0, -2) + "xx");
  assert.equal(bad.status, 403);
  // un altro wallet non vede l'ordine
  t.state.wallet = CRE;
  r = await t.call("POST", `/api/shop/download/${oid}`, {});
  assert.equal(r.status, 404);
  t.close();
});

test("stripe: solo prodotti ZDOS1.3; importo e sessione verificati; codice sconto; quantità", async () => {
  const t = await setup();
  const id = await makeProduct(t, OFF, "zdos_shop", { titolo: "Pack ufficiale", prezzo_cent: 500, quantita: 1 });
  let r = await t.call("POST", "/api/shop/codes", { codice: "lancio", percento: 20, max_usi: 1 });
  assert.equal(r.status, 200);
  t.state.wallet = BUY;
  r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true, metodo: "stripe" });
  assert.equal(r.status, 400); // manca il consenso al recesso
  r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true, rinuncia_recesso: true, metodo: "stripe", codice: "LANCIO" });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(t.state.lastSession.importo_cent, 400);
  assert.equal(t.state.lastSession.connect, null);
  const oid = r.j.ordine;
  // quantità 1: riservata dall'ordine in attesa
  const B2 = Keypair.generate().publicKey.toBase58();
  t.state.wallet = B2;
  r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true, rinuncia_recesso: true, metodo: "stripe" });
  assert.equal(r.status, 409);
  t.state.wallet = BUY;
  r = await t.call("GET", `/api/shop/order/${oid}`);
  assert.equal(r.j.ordine.stato, "in_attesa");
  // pagamento confermato da zdos-pay con importo sbagliato -> resta in attesa
  t.state.pay[oid].stato = "pagato"; t.state.pay[oid].importo_cent = 1;
  r = await t.call("GET", `/api/shop/order/${oid}`);
  assert.equal(r.j.ordine.stato, "in_attesa");
  t.state.pay[oid].importo_cent = 400;
  r = await t.call("GET", `/api/shop/order/${oid}`);
  assert.equal(r.j.ordine.stato, "pagato");
  const led = t.db.prepare("SELECT * FROM ledger WHERE order_id=?").get(oid);
  assert.equal(led.stato, "piattaforma");
  assert.equal(t.db.prepare("SELECT usi FROM codes WHERE codice='LANCIO'").get().usi, 1);
  // creator terzo: niente carta finché Connect non è attivo
  const id2 = await makeProduct(t, CRE, "terzo", { titolo: "Pack terzo", prezzo_cent: 500 });
  t.state.wallet = BUY;
  r = await t.call("POST", "/api/shop/checkout", { product_id: id2, maggiorenne: true, rinuncia_recesso: true, metodo: "stripe" });
  assert.equal(r.status, 409); assert.match(r.j.errore, /Connect/);
  r = await t.call("POST", "/api/shop/checkout", { product_id: id2, maggiorenne: true, rinuncia_recesso: true, metodo: "solana" });
  assert.equal(r.status, 409); assert.match(r.j.errore, /attesa/);
  t.close();
});

test("solana pay: non custodial, commissione separata, sblocco solo dopo verifica on-chain", async () => {
  const t = await setup({ solana_pay: "attivo", fee_wallet: FEE });
  const id = await makeProduct(t, CRE, "terzo", { titolo: "Preset luce", prezzo_cent: 1000, pwyw: true });
  t.state.wallet = BUY;
  let r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true, rinuncia_recesso: true, metodo: "solana", importo_cent: 900 });
  assert.equal(r.status, 400); // sotto il minimo
  r = await t.call("POST", "/api/shop/checkout", { product_id: id, maggiorenne: true, rinuncia_recesso: true, metodo: "solana", token: "USDC", importo_cent: 1500 });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const oid = r.j.ordine;
  assert.match(r.j.solana.link, /^solana:https%3A%2F%2Fourvelvet\.online%2Fapi%2Fshop%2Fsolana%2Ftx%3Fo%3D/);
  const o = t.db.prepare("SELECT * FROM orders WHERE id=?").get(oid);
  const q = JSON.parse(o.sol_quote);
  assert.equal(q.creatorWallet, CRE); assert.equal(q.feeWallet, FEE);
  assert.equal(BigInt(q.total), sol.quoteAtomic(1500, 0.95, 6));
  assert.equal(BigInt(q.fee), (BigInt(q.total) * 500n) / 10000n);
  assert.equal(BigInt(q.creator) + BigInt(q.fee), BigInt(q.total));
  assert.equal(o.fee_cent, 75);
  // transaction request
  r = await t.call("GET", `/api/shop/solana/tx?o=${oid}`);
  assert.equal(r.j.label, "Velvet Shop · ZDOS1.3");
  r = await t.call("POST", `/api/shop/solana/tx?o=${oid}`, { account: BUY });
  assert.equal(r.j.transaction, "BASE64TX");
  r = await t.call("GET", `/api/shop/order/${oid}`);
  assert.equal(r.j.ordine.stato, "in_attesa");
  t.state.solPaid = "5ig";
  r = await t.call("GET", `/api/shop/order/${oid}`);
  assert.equal(r.j.ordine.stato, "pagato");
  const led = t.db.prepare("SELECT * FROM ledger WHERE order_id=?").get(oid);
  assert.equal(led.stato, "pagato_onchain"); assert.equal(led.netto_cent, 1425);
  r = await t.call("GET", "/api/shop/solana/qr?o=" + oid);
  assert.equal(r.status, 200);
  t.close();
});

test("solana: checkPaid sulle istruzioni parsate (SOL e USDC, commissione inclusa)", async () => {
  const { getAssociatedTokenAddressSync } = await import("@solana/spl-token");
  const { PublicKey } = await import("@solana/web3.js");
  const q = { token: "SOL", total: "1100", creator: "1000", fee: "100", creatorWallet: CRE, feeWallet: FEE, reference: OFF };
  const tx = (ixs, err = null) => ({ meta: { err, innerInstructions: [] }, transaction: { message: { instructions: ixs } } });
  const solT = (d, l) => ({ program: "system", parsed: { type: "transfer", info: { destination: d, lamports: l } } });
  assert.equal(sol.checkPaid(tx([solT(CRE, 1000), solT(FEE, 100)]), q), true);
  assert.equal(sol.checkPaid(tx([solT(CRE, 1000)]), q), false);
  assert.equal(sol.checkPaid(tx([solT(CRE, 999), solT(FEE, 100)]), q), false);
  assert.equal(sol.checkPaid(tx([solT(CRE, 1000), solT(FEE, 100)], { x: 1 }), q), false);
  const mint = new PublicKey(sol.USDC_MINT);
  const ata = (w) => getAssociatedTokenAddressSync(mint, new PublicKey(w), true).toBase58();
  const usd = (d, a, m = sol.USDC_MINT) => ({ program: "spl-token", parsed: { type: "transferChecked", info: { destination: d, mint: m, tokenAmount: { amount: String(a) } } } });
  const qu = { ...q, token: "USDC" };
  assert.equal(sol.checkPaid(tx([usd(ata(CRE), 1000), usd(ata(FEE), 100)]), qu), true);
  assert.equal(sol.checkPaid(tx([usd(ata(CRE), 1000, OFF), usd(ata(FEE), 100)]), qu), false); // mint sbagliato
  assert.equal(sol.checkPaid(tx([usd(CRE, 1000), usd(ata(FEE), 100)]), qu), false); // non all'ATA
});
