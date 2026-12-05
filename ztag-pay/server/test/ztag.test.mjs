// ZTag Pay · prova end-to-end del servizio con chiavi usa e getta.
// Rete: devnet per i pagamenti veri (airdrop), mainnet solo simulazione (nessun invio).
// Uso: node --test tests/ztag.test.mjs   (variabili: ZTAG_SKIP_NET=1 per saltare la rete)
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { Keypair, Connection, Transaction, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { openDb } from "../lib/db.mjs";
import { createApp } from "../lib/app.mjs";
import * as S from "../lib/solana.mjs";
import * as R from "../lib/rules.mjs";

const NET = !process.env.ZTAG_SKIP_NET;
const ORIGIN = "http://ztag.test";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ztag-"));
const db = openDb(path.join(dir, "t.db"));
const conf = { site: "x-zdos.it", rpc_mainnet: process.env.RPC_MAINNET || "https://api.mainnet-beta.solana.com", rpc_devnet: process.env.RPC_DEVNET || "https://api.devnet.solana.com", devnet_enabled: true, test_origins: [ORIGIN], max_claims_per_ip_day: 3, salt: "t", history_cache_ms: 0 };
const handle = createApp({
  db, conf,
  firmaSession: async (req) => req.headers["x-test-wallet"] || null,
  xSession: async (req) => (req.headers["x-test-x"] ? { id: req.headers["x-test-x"], username: "tester" + req.headers["x-test-x"], name: "Tester", avatar: "https://pbs.twimg.com/profile_images/1/x.jpg" } : null),
});
const server = http.createServer((q, s) => handle(q, s).catch((e) => { console.error(e); s.writeHead(500); s.end("{}"); }));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });

async function call(p, { body, wallet, x, ip = "1.1.1.1" } = {}) {
  const h = { "x-real-ip": ip, origin: ORIGIN };
  if (wallet) h["x-test-wallet"] = wallet;
  if (x) h["x-test-x"] = x;
  if (body !== undefined) h["content-type"] = "application/json";
  const r = await fetch(base + p, { method: body !== undefined ? "POST" : "GET", headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  return { status: r.status, j: await r.json() };
}
function signB64(kp, msg) { return Buffer.from(crypto.sign(null, Buffer.from(msg, "utf8"), crypto.createPrivateKey({ key: Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), Buffer.from(kp.secretKey.slice(0, 32))]), format: "der", type: "pkcs8" }))).toString("base64"); }
async function claim(kp, tag, { useWallet = true, x, ip } = {}) {
  const a = kp.publicKey.toBase58();
  const s = await call("/api/tag/claim/start", { body: { tag, wallet: a }, wallet: useWallet ? a : null, x, ip });
  if (!s.j.ok) return s;
  return call("/api/tag/claim", { body: { messaggio: s.j.messaggio, firma: signB64(kp, s.j.messaggio), nome: "Prova " + tag }, wallet: useWallet ? a : null, x, ip });
}

const A = Keypair.generate(), B = Keypair.generate(), C = Keypair.generate();
const sfx = crypto.randomBytes(2).toString("hex");
const tA = "prova_a" + sfx, tB = "prova_b" + sfx, tC = "prova_c" + sfx;

test("regole: formato, riservati, importi", () => {
  assert.equal(R.tagProblem("ab"), "Il $tag deve avere da 3 a 20 caratteri.");
  for (const t of ["zdos", "zdos13", "admin", "support", "velvet", "doc", "zdos_fan"]) assert.match(R.tagProblem(t), /riservato/);
  assert.ok(R.tagProblem("_abc")); assert.ok(R.tagProblem("Abc".toLowerCase()) === null);
  assert.equal(R.toAtomic("1.5", 6), 1500000n); assert.equal(R.toAtomic("0,000001", 6), 1n); assert.equal(R.toAtomic("1.0000001", 6), null);
  assert.equal(R.fromAtomic(1500000n, 6), "1.5");
  assert.ok(R.amountProblem("USDC", "50001").err); assert.ok(R.amountProblem("SOL", "0").err);
  assert.ok(R.blockedReason("1nc1nerator11111111111111111111111111111111"));
});

test("claim: serve accesso, firma valida, unicità, X + wallet", async () => {
  const a = A.publicKey.toBase58();
  let r = await call("/api/tag/claim/start", { body: { tag: tA, wallet: a } });
  assert.equal(r.status, 401);
  r = await call("/api/tag/claim/start", { body: { tag: "admin", wallet: a }, wallet: a });
  assert.equal(r.status, 400);
  // firma di un altro wallet: rifiutata
  const s = await call("/api/tag/claim/start", { body: { tag: tA, wallet: a }, wallet: a });
  assert.ok(s.j.ok, JSON.stringify(s.j));
  r = await call("/api/tag/claim", { body: { messaggio: s.j.messaggio, firma: signB64(B, s.j.messaggio) }, wallet: a });
  assert.equal(r.status, 401);
  // nonce consumato
  r = await call("/api/tag/claim", { body: { messaggio: s.j.messaggio, firma: signB64(A, s.j.messaggio) }, wallet: a });
  assert.equal(r.status, 400);
  r = await claim(A, tA);
  assert.ok(r.j.ok, JSON.stringify(r.j));
  assert.equal(r.j.tag.via, "wallet");
  r = await claim(C, tA); assert.equal(r.status, 409);           // tag preso
  r = await claim(B, tB, { useWallet: false, x: "1001" });      // solo X + firma wallet
  assert.ok(r.j.ok, JSON.stringify(r.j)); assert.equal(r.j.tag.via, "x"); assert.equal(r.j.tag.x, "tester1001");
  r = await claim(C, tC, { ip: "2.2.2.2" }); assert.ok(r.j.ok);
  r = await call("/api/tag/check?tag=" + tA); assert.equal(r.j.libero, false);
  r = await call("/api/tag/u/" + tB); assert.equal(r.j.tag.avatar, "https://pbs.twimg.com/profile_images/1/x.jpg");
  // la prova pubblica si verifica con la sola chiave pubblica
  assert.ok(R.verifyEd25519(r.j.tag.prova.messaggio, Buffer.from(r.j.tag.prova.firma, "base64"), B.publicKey.toBytes()));
});

test("freno: massimo 3 nuovi $tag al giorno per IP", async () => {
  const ip = "9.9.9.9"; let last;
  for (let i = 0; i < 4; i++) { const k = Keypair.generate(); last = await claim(k, "freno" + sfx + i, { ip }); if (i < 3) assert.ok(last.j.ok, JSON.stringify(last.j)); }
  assert.equal(last.status, 429);
  const rows = db.prepare("SELECT tag FROM tags WHERE tag LIKE ?").all("freno" + sfx + "%");
  for (const r of rows) db.prepare("DELETE FROM tags WHERE tag = ?").run(r.tag);
});

test("blocco indirizzi di programma e burn", async () => {
  for (const a of ["1nc1nerator11111111111111111111111111111111", "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "11111111111111111111111111111111"]) {
    const r = await call("/api/tag/resolve?q=" + a); assert.equal(r.status, 400, a); assert.match(r.j.errore, /bloccato|programma/i);
  }
  if (NET) { const r = await call("/api/tag/resolve?q=JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"); assert.equal(r.status, 400); assert.match(r.j.errore, /programma/); }
});

let reqId, reqRef, splitId;
test("richiesta e divisione (devnet)", async () => {
  const a = A.publicKey.toBase58();
  let r = await call("/api/tag/requests", { body: { token: "SOL", importo: "0.01", memo: "prova richiesta", scadenza_ore: 1, cluster: "devnet" }, wallet: a });
  assert.ok(r.j.ok, JSON.stringify(r.j));
  reqId = r.j.richiesta.id; reqRef = r.j.richiesta.reference;
  assert.match(r.j.richiesta.solana_pay, new RegExp("^solana:" + a + "\\?amount=0.01&reference=" + reqRef));
  r = await call("/api/tag/requests", { body: { token: "USDC", importo: "2.5", cluster: "mainnet" }, x: "1001" }); // solo X con $tag -> wallet del $tag
  assert.ok(r.j.ok); assert.equal(r.j.richiesta.destinatario.wallet, B.publicKey.toBase58()); assert.match(r.j.richiesta.solana_pay, /spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/);
  r = await call("/api/tag/splits", { body: { titolo: "Cena di prova", token: "SOL", persone: [{ tag: tB, importo: "0.01" }, { tag: tC, importo: "0.02" }], cluster: "devnet" }, wallet: a });
  assert.ok(r.j.ok, JSON.stringify(r.j)); splitId = r.j.id;
  r = await call("/api/tag/splits", { body: { token: "SOL", persone: [{ tag: tA, importo: "1" }] }, wallet: a });
  assert.equal(r.status, 400);
  r = await call("/api/tag/splits/" + splitId);
  assert.equal(r.j.divisione.quote.length, 2); assert.equal(r.j.divisione.totale, "0.03");
  r = await call("/api/tag/my/requests", { wallet: a });
  assert.equal(r.j.richieste.length, 1); assert.equal(r.j.divisioni.length, 1);
  const q = await fetch(base + "/api/tag/qr?d=" + encodeURIComponent("solana:" + a + "?amount=1"));
  assert.equal(q.status, 200); assert.match(await q.text(), /^<svg/);
  const q2 = await fetch(base + "/api/tag/qr?d=" + encodeURIComponent("https://evil.example/"));
  assert.equal(q2.status, 400);
}, { skip: false });

test("POST senza Origin ammessa: rifiutato", async () => {
  const r = await fetch(base + "/api/tag/report", { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: "{}" });
  assert.equal(r.status, 403);
});

test("mainnet: transazione costruita e simulata, mai inviata", { skip: !NET }, async () => {
  // il pagante deve esistere on-chain per la simulazione: si usa un indirizzo pubblico con SOL (sola lettura, nessuna firma)
  const payer = process.env.SIM_PAYER || "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ";
  const conn = new Connection(conf.rpc_mainnet, "confirmed");
  const r = await call("/api/tag/tx", { body: { payer, a: "$" + tA, token: "SOL", importo: "0.001", cluster: "mainnet" } });
  assert.ok(r.j.ok, JSON.stringify(r.j));
  const tx = Transaction.from(Buffer.from(r.j.transazione, "base64"));
  assert.equal(tx.feePayer.toBase58(), payer);
  assert.ok(tx.instructions[0].keys.some((k) => k.pubkey.toBase58() === r.j.reference && !k.isSigner && !k.isWritable));
  const sim = await conn.simulateTransaction(tx.compileMessage ? new (await import("@solana/web3.js")).VersionedTransaction(tx.compileMessage()) : tx, { sigVerify: false, replaceRecentBlockhash: true });
  console.log("simulazione SOL mainnet:", sim.value.err ? JSON.stringify(sim.value.err) : "ok", (sim.value.logs || []).slice(0, 3).join(" | "));
  assert.equal(sim.value.err, null);
  if (process.env.SIM_USDC_PAYER) {
    const u = await call("/api/tag/tx", { body: { payer: process.env.SIM_USDC_PAYER, a: "$" + tA, token: "USDC", importo: "0.5", cluster: "mainnet" } });
    assert.ok(u.j.ok, JSON.stringify(u.j));
    const ut = Transaction.from(Buffer.from(u.j.transazione, "base64"));
    const us = await conn.simulateTransaction(new (await import("@solana/web3.js")).VersionedTransaction(ut.compileMessage()), { sigVerify: false, replaceRecentBlockhash: true });
    console.log("simulazione USDC mainnet:", us.value.err ? JSON.stringify(us.value.err) : "ok");
    assert.equal(us.value.err, null);
  }
});

test("devnet: pagamento vero della richiesta e riconoscimento per reference", { skip: !NET || process.env.ZTAG_SKIP_DEVNET_PAY }, async () => {
  const dn = new Connection(conf.rpc_devnet, "confirmed");
  let funded = false;
  for (let i = 0; i < 3 && !funded; i++) {
    try { const s = await dn.requestAirdrop(B.publicKey, 0.2 * LAMPORTS_PER_SOL); const bh = await dn.getLatestBlockhash(); await dn.confirmTransaction({ signature: s, ...bh }, "confirmed"); funded = true; }
    catch (e) { console.log("airdrop devnet non riuscito:", e.message.slice(0, 120)); await new Promise((r) => setTimeout(r, 3000)); }
  }
  if (!funded && process.env.DEVNET_FUNDER) {
    const f = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(process.env.DEVNET_FUNDER, "utf8"))));
    const { SystemProgram, sendAndConfirmTransaction } = await import("@solana/web3.js");
    await sendAndConfirmTransaction(dn, new Transaction().add(SystemProgram.transfer({ fromPubkey: f.publicKey, toPubkey: B.publicKey, lamports: 0.05 * LAMPORTS_PER_SOL })), [f]);
    funded = true;
  }
  if (!funded) { console.log("SALTATO: nessun SOL devnet per il pagante"); return; }
  let r = await call("/api/tag/requests/" + reqId); assert.equal(r.j.richiesta.stato, "aperta");
  r = await call("/api/tag/tx", { body: { payer: B.publicKey.toBase58(), richiesta: reqId, cluster: "devnet" } });
  assert.ok(r.j.ok, JSON.stringify(r.j)); assert.equal(r.j.reference, reqRef);
  const tx = Transaction.from(Buffer.from(r.j.transazione, "base64"));
  tx.sign(B);
  const sig = await dn.sendRawTransaction(tx.serialize());
  const bh = await dn.getLatestBlockhash(); await dn.confirmTransaction({ signature: sig, ...bh }, "confirmed");
  console.log("pagamento devnet:", sig);
  let st = "aperta";
  for (let i = 0; i < 10 && st !== "pagata"; i++) { await new Promise((x) => setTimeout(x, 2500)); r = await call("/api/tag/requests/" + reqId + "?verifica=1"); st = r.j.richiesta.stato; }
  assert.equal(st, "pagata"); assert.equal(r.j.richiesta.firma, sig); assert.equal(r.j.richiesta.pagante, B.publicKey.toBase58()); assert.equal(r.j.richiesta.pagante_tag, tB);
  // quota della divisione per B, pagata con un trasferimento Solana Pay "puro" costruito dal wallet (stessa reference)
  const sp = await call("/api/tag/splits/" + splitId);
  const q = sp.j.divisione.quote.find((x) => x.per_tag === tB);
  const { SystemProgram } = await import("@solana/web3.js");
  const ix = SystemProgram.transfer({ fromPubkey: B.publicKey, toPubkey: A.publicKey, lamports: BigInt(q.atomico) });
  ix.keys.push({ pubkey: new PublicKey(q.reference), isSigner: false, isWritable: false });
  const t2 = new Transaction().add(ix); t2.feePayer = B.publicKey; t2.recentBlockhash = (await dn.getLatestBlockhash()).blockhash; t2.sign(B);
  const sig2 = await dn.sendRawTransaction(t2.serialize()); await dn.confirmTransaction({ signature: sig2, ...(await dn.getLatestBlockhash()) }, "confirmed");
  let pagate = 0;
  for (let i = 0; i < 10 && pagate < 1; i++) { await new Promise((x) => setTimeout(x, 3000)); db.prepare("UPDATE requests SET checked_at = 0").run(); const z = await call("/api/tag/splits/" + splitId); pagate = z.j.divisione.pagate; }
  assert.equal(pagate, 1);
  // importo inferiore: non conta come pagata (reference giusta, importo sbagliato)
  const r3 = await call("/api/tag/requests", { body: { token: "SOL", importo: "0.02", cluster: "devnet" }, wallet: A.publicKey.toBase58() });
  const ix3 = SystemProgram.transfer({ fromPubkey: B.publicKey, toPubkey: A.publicKey, lamports: 1000n });
  ix3.keys.push({ pubkey: new PublicKey(r3.j.richiesta.reference), isSigner: false, isWritable: false });
  const t3 = new Transaction().add(ix3); t3.feePayer = B.publicKey; t3.recentBlockhash = (await dn.getLatestBlockhash()).blockhash; t3.sign(B);
  const sig3 = await dn.sendRawTransaction(t3.serialize()); await dn.confirmTransaction({ signature: sig3, ...(await dn.getLatestBlockhash()) }, "confirmed");
  await new Promise((x) => setTimeout(x, 4000));
  const z3 = await call("/api/tag/requests/" + r3.j.richiesta.id + "?verifica=1");
  assert.equal(z3.j.richiesta.stato, "aperta");
  // storico del destinatario: riconosce i pagamenti e il $tag del pagante
  const h = await call("/api/tag/history?cluster=devnet", { wallet: A.publicKey.toBase58() });
  assert.ok(h.j.ok, JSON.stringify(h.j));
  const m = h.j.movimenti.find((x) => x.firma === sig);
  assert.ok(m, "movimento presente"); assert.equal(m.segno_sol, 1); assert.equal(m.controparte_tag, tB); assert.equal(m.richiesta.id, reqId); assert.equal(m.ztag, true);
  // USDC (solo con validator locale e mint di prova sotto nostro controllo: LOCAL_MINT_AUTH)
  if (process.env.LOCAL_MINT_AUTH) {
    const { getOrCreateAssociatedTokenAccount, mintTo } = await import("@solana/spl-token");
    const auth = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(process.env.LOCAL_MINT_AUTH, "utf8"))));
    const mint = new PublicKey(S.MINTS.devnet.USDC);
    await dn.confirmTransaction({ signature: await dn.requestAirdrop(auth.publicKey, LAMPORTS_PER_SOL), ...(await dn.getLatestBlockhash()) }, "confirmed");
    const bAta = await getOrCreateAssociatedTokenAccount(dn, auth, mint, B.publicKey);
    await mintTo(dn, auth, mint, bAta.address, auth, 10_000_000n);
    const ru = await call("/api/tag/requests", { body: { token: "USDC", importo: "2.5", memo: "prova USDC", cluster: "devnet" }, wallet: A.publicKey.toBase58() });
    const tu = await call("/api/tag/tx", { body: { payer: B.publicKey.toBase58(), richiesta: ru.j.richiesta.id, cluster: "devnet" } });
    assert.ok(tu.j.ok, JSON.stringify(tu.j));
    const txu = Transaction.from(Buffer.from(tu.j.transazione, "base64")); txu.sign(B);
    const sigu = await dn.sendRawTransaction(txu.serialize()); await dn.confirmTransaction({ signature: sigu, ...(await dn.getLatestBlockhash()) }, "confirmed");
    let su = "aperta"; for (let i = 0; i < 8 && su !== "pagata"; i++) { await new Promise((x) => setTimeout(x, 1500)); su = (await call("/api/tag/requests/" + ru.j.richiesta.id + "?verifica=1")).j.richiesta.stato; }
    assert.equal(su, "pagata"); console.log("pagamento USDC di prova:", sigu);
    const hu = await call("/api/tag/history?cluster=devnet", { wallet: A.publicKey.toBase58(), ip: "3.3.3.3" });
    const mu = hu.j.movimenti.find((x) => x.firma === sigu);
    assert.ok(mu); assert.equal(mu.usdc, "2.5"); assert.equal(mu.segno_usdc, 1); assert.equal(mu.controparte_tag, tB);
  }
  // il pagante non può ripagare una richiesta chiusa
  r = await call("/api/tag/tx", { body: { payer: B.publicKey.toBase58(), richiesta: reqId, cluster: "devnet" } });
  assert.equal(r.status, 409);
});
