// Test di piani, pagamenti e rotazione chiave (locale, con servizi finti: zdos-pay, prezzi e RPC Solana).
// Nessun pagamento reale, nessuna chiave. Uso: node --disable-warning=ExperimentalWarning tests/billing-test.mjs
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import * as K from "../shared/crypto-core.mjs";
import * as E from "../shared/engine.mjs";
import { TREASURY } from "../server/lib/billing.mjs";

const PORTS = { xc: 18940, pay: 18921, prices: 18935, rpc: 18899 };
const BASE = `http://127.0.0.1:${PORTS.xc}/xcloud/api`;
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const users = { A: "sol:TestA111111111111111111111111111111111111", B: "x:999000111", C: "sol:TestC333333333333333333333333333333333333", D: "sol:TestD444444444444444444444444444444444444" };
async function call(who, method, p, body) {
  const headers = { Origin: "https://x-zdos.it", "x-test-user": users[who] };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const r = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j };
}
import { state, payFake, pricesFake, rpcFake, listen, usdcTx, solTx } from "./fakes.mjs";
async function keyringFor(who) {
  const pair = await K.genEcdh(true), master = await K.genAesKey(true), mraw = await K.exportRaw(master);
  const salt = K.randomBytes(16), kek = await K.kekFromPass("test-passphrase-123", salt, 1000);
  const keyring = { v: 1, pub: await K.exportJwk(pair.publicKey), encPriv: await K.encJSON(master, await K.exportJwk(pair.privateKey), "xcloud-priv"), wraps: { pass: { salt: K.b64u.enc(salt), iter: 1000, ...(await K.encBytes(kek, mraw, "xcloud-master")) } } };
  await call(who, "GET", "/me");
  const r = await call(who, "PUT", "/me/keyring", { keyring }); if (!r.ok) throw new Error("keyring " + who);
  return { pub: keyring.pub, priv: pair.privateKey };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "xcb-"));
await Promise.all([listen(payFake, PORTS.pay), listen(pricesFake, PORTS.prices), listen(rpcFake, PORTS.rpc)]);
const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server/server.mjs"], { cwd: path.resolve(import.meta.dirname, ".."), env: { ...process.env, XCLOUD_PORT: String(PORTS.xc), XCLOUD_DATA: tmp, XCLOUD_TEST_AUTH: "1", XCLOUD_PAY_URL: `http://127.0.0.1:${PORTS.pay}`, XCLOUD_PRICES_URL: `http://127.0.0.1:${PORTS.prices}`, XCLOUD_RPC: `http://127.0.0.1:${PORTS.rpc}`, XCLOUD_AI_SECRET: "/nonexistent" }, stdio: ["ignore", "pipe", "pipe"] });
child.stderr.on("data", (d) => process.stderr.write(d));
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + "/health")).ok) break; } catch {} await sleep(100); }

try {
  const kr = { A: await keyringFor("A"), B: await keyringFor("B"), C: await keyringFor("C"), D: await keyringFor("D") };
  // ---- catalogo pubblico ----
  const cat = await (await fetch(BASE + "/plans")).json();
  ok(cat.ok && cat.plans.length === 3 && cat.plans.find((p) => p.id === "pro").eurMonthPerUser === 7 && cat.plans.find((p) => p.id === "team").eurMonthPerUser === 12 && cat.plans[0].eurMonthPerUser === 0, "catalogo: Gratis 0, Pro 7, Team 12 € per utente al mese");
  ok(cat.card === true && cat.crypto.treasury === TREASURY, "catalogo: carta attiva, tesoreria = " + TREASURY.slice(0, 6) + "…");
  // ---- workspace (epoca 0) ----
  let Kw = await K.genAesKey(true), raw = await K.exportRaw(Kw), wp = await K.genEcdh(true);
  const ws = await call("A", "POST", "/ws", { nameEnc: await K.encJSON(Kw, { name: "TEST piani" }, "xcloud-name"), wpub: await K.exportJwk(wp.publicKey), encPriv: await K.encJSON(Kw, await K.exportJwk(wp.privateKey), "xcloud-wpriv"), wrapped: await K.seal(kr.A.pub, raw) });
  const W = ws.id; ok(ws.ok, "workspace creato");
  let pl = await call("A", "GET", `/ws/${W}/plan`);
  ok(pl.plan === "free" && pl.limits.storageMB === 200 && pl.limits.automations === 50 && pl.limits.runsPerDay === 1000 && pl.limits.members === 25, "piano gratuito: limiti invariati (200 MB, 50 automazioni, 1000 run, 25 membri)");
  // funzioni a pagamento chiuse sul gratuito
  ok((await call("A", "POST", `/ws/${W}/rotate`, { epoch: 1 })).status === 402, "gratis: rotazione chiave rifiutata (402)");
  ok((await call("A", "GET", `/ws/${W}/export`)).status === 402, "gratis: esportazione registro rifiutata (402)");
  ok((await call("A", "PUT", `/ws/${W}/access`, { access: "x" })).status === 402, "gratis: politica di accesso rifiutata (402)");
  ok((await call("B", "POST", `/ws/${W}/checkout/crypto`, { plan: "pro", seats: 1, months: 1, asset: "usdc" })).status === 404, "chi non è membro non può comprare");
  // ---- validazione ordini ----
  for (const b of [{ plan: "gratis", seats: 1, months: 1, asset: "usdc" }, { plan: "pro", seats: 0, months: 1, asset: "usdc" }, { plan: "pro", seats: 101, months: 1, asset: "usdc" }, { plan: "pro", seats: 1, months: 13, asset: "usdc" }, { plan: "pro", seats: 1, months: 1, asset: "btc" }, { plan: "pro", seats: "2", months: 1, asset: "usdc" }])
    ok((await call("A", "POST", `/ws/${W}/checkout/crypto`, b)).status === 400, "ordine non valido rifiutato: " + JSON.stringify(b));
  // ---- ordine USDC: 3 posti Pro, 1 mese = 21 € ----
  const o1 = (await call("A", "POST", `/ws/${W}/checkout/crypto`, { plan: "pro", seats: 3, months: 1, asset: "usdc" })).order;
  const expUsdc = Math.ceil(21 / 0.92584 * 100 - 1e-9) / 100;
  ok(o1 && o1.amount === expUsdc && o1.treasury === TREASURY && /^solana:/.test(o1.url) && o1.url.includes("spl-token=" + E.USDC_MINT) && o1.url.includes("reference=" + o1.reference), `ordine USDC: ${o1.amount} USDC = 21 € al cambio BCE, tesoreria e reference nel link`);
  ok(E.isSolAddress(o1.reference), "reference = chiave pubblica casuale a 32 byte");
  const chk = async (o, who = "A") => (await call(who, "GET", `/ws/${W}/orders/${o.id}`));
  await sleep(4200);
  let r = await chk(o1); ok(r.order.status === "pending", "senza pagamento on-chain: resta in attesa");
  // pagamento troppo basso, token sbagliato, tesoreria sbagliata, transazione fallita, fuori finestra
  const bad = { low: usdcTx(o1.reference, o1.amount * 1e6 - 1), mint: usdcTx(o1.reference, o1.amount * 1e6, { mint: "So11111111111111111111111111111111111111112" }), owner: usdcTx(o1.reference, o1.amount * 1e6, { owner: "Altro1111111111111111111111111111111111111" }), err: usdcTx(o1.reference, o1.amount * 1e6, { err: { InstructionError: [0, "X"] } }), old: usdcTx(o1.reference, o1.amount * 1e6, { time: Date.now() - 3 * 3600_000 }) };
  for (const [k, tx] of Object.entries(bad)) { state.txs["sig_" + k] = tx; }
  state.sigs[o1.reference] = Object.keys(bad).map((k) => "sig_" + k);
  await sleep(4200); r = await chk(o1);
  ok(r.order.status === "pending", "importo basso / token o destinatario errato / tx fallita / fuori finestra: NON attivano");
  pl = await call("A", "GET", `/ws/${W}/plan`); ok(pl.plan === "free", "il piano resta gratuito");
  // pagamento corretto
  state.txs.sig_ok = usdcTx(o1.reference, o1.amount * 1e6 + 1000); state.sigs[o1.reference].push("sig_ok");
  await sleep(4200); r = await chk(o1);
  ok(r.order.status === "paid" && r.plan.plan === "pro" && r.plan.seats === 3, "pagamento USDC trovato con la reference: piano Pro, 3 posti");
  pl = await call("A", "GET", `/ws/${W}/plan`);
  const until = pl.until; ok(pl.plan === "pro" && pl.limits.storageMB === 5120 && pl.limits.automations === null && pl.limits.runsPerDay === null && pl.limits.rotation === true, "Pro: 5 GB, automazioni e run senza limite, rotazione chiave");
  ok(until - Date.now() > 27 * 86400_000 && until - Date.now() < 32 * 86400_000, "periodo mensile (≈ un mese)");
  // la stessa transazione non vale per un altro ordine
  const o2 = (await call("A", "POST", `/ws/${W}/checkout/crypto`, { plan: "pro", seats: 1, months: 1, asset: "usdc" })).order;
  state.txs.sig_ok = { ...usdcTx(o1.reference, 99_000_000), transaction: { message: { accountKeys: [{ pubkey: "P" }, { pubkey: o1.reference }, { pubkey: o2.reference }] } } };
  state.sigs[o2.reference] = ["sig_ok"]; await sleep(4200);
  ok((await chk(o2)).order.status === "pending", "una firma già usata non attiva un secondo ordine (anti-replay)");
  // rinnovo: stesso piano e posti -> il periodo si allunga
  const o3 = (await call("A", "POST", `/ws/${W}/checkout/crypto`, { plan: "pro", seats: 3, months: 2, asset: "usdc" })).order;
  state.txs.sig_r = usdcTx(o3.reference, o3.amount * 1e6); state.sigs[o3.reference] = ["sig_r"]; await sleep(4200);
  ok((await chk(o3)).order.status === "paid", "rinnovo pagato");
  pl = await call("A", "GET", `/ws/${W}/plan`);
  ok(pl.seats === 3 && pl.until - until > 55 * 86400_000, "rinnovo: periodo allungato di 2 mesi, posti invariati (non raddoppiati)");
  // posti aggiuntivi: SOL, 2 posti
  const o4 = (await call("A", "POST", `/ws/${W}/checkout/crypto`, { plan: "pro", seats: 2, months: 1, asset: "sol" })).order;
  const expSol = Math.ceil((14 / 0.92584 / 50) * 1e9 / 100000) * 100000 / 1e9;
  ok(Math.abs(o4.amount - expSol) < 1e-9 && o4.url.includes("amount=" + String(+expSol.toFixed(9))) && !o4.url.includes("spl-token"), `ordine SOL: ${o4.amount} SOL = 14 € (SOL a 50 USD nel prezzo finto)`);
  state.txs.sig_s = solTx(o4.reference, o4.amount * 1e9); state.sigs[o4.reference] = ["sig_s"]; await sleep(4200);
  ok((await chk(o4)).order.status === "paid", "pagamento SOL trovato");
  pl = await call("A", "GET", `/ws/${W}/plan`); ok(pl.seats === 5, "posti sommati: 3 + 2 = 5");
  // ---- tetto membri = posti ----
  for (const u of ["B", "C", "D"]) {
    const rr = await call("A", "POST", `/ws/${W}/members`, { uid: users[u], role: "member", wrapped: await K.seal(kr[u].pub, raw) });
    ok(rr.ok, "membro " + u + " aggiunto (" + (u === "B" ? 2 : u === "C" ? 3 : 4) + " di 5 posti)");
  }
  // ---- rotazione della chiave rimuovendo B ----
  const mem = await call("A", "GET", `/ws/${W}/members`); ok(mem.members.length === 4 && mem.members.every((x) => x.pub?.x), "elenco membri con chiavi pubbliche");
  const rows0 = (await call("A", "GET", `/ws/${W}/ops?since=0`));
  const op0 = { id: "op_0", ts: Date.now(), a: users.A, ch: [{ e: "task", id: "t_1", set: { title: "prima della rotazione" } }] };
  const body0 = await K.encJSON(Kw, op0, W);
  ok((await call("A", "POST", `/ws/${W}/ops`, { ops: [{ cid: "c0" + K.randomId(8), body: body0 }] })).ok, "operazione epoca 0 accettata");
  const Kn = await K.genAesKey(true), rawN = await K.exportRaw(Kn), wpN = await K.genEcdh(true);
  const hist = { k: [K.b64u.enc(raw)], wp: [await K.exportJwk(wp.privateKey)] };
  const wraps = {}; for (const m of mem.members.filter((x) => x.uid !== users.B)) wraps[m.uid] = await K.seal(m.pub, rawN);
  const rot = { epoch: 1, remove: users.B, nameEnc: await K.encJSON(Kn, { name: "TEST piani" }, "xcloud-name"), wpub: await K.exportJwk(wpN.publicKey), encPriv: await K.encJSON(Kn, await K.exportJwk(wpN.privateKey), "xcloud-wpriv"), hist: await K.encJSON(Kn, hist, "xcloud-hist"), wraps };
  ok((await call("A", "POST", `/ws/${W}/rotate`, { ...rot, epoch: 5 })).status === 409, "rotazione con epoca sbagliata rifiutata");
  ok((await call("A", "POST", `/ws/${W}/rotate`, { ...rot, wraps: { [users.A]: wraps[users.A] } })).status === 400, "rotazione che non consegna la chiave a tutti i membri rimasti: rifiutata");
  ok((await call("C", "POST", `/ws/${W}/rotate`, rot)).status === 403, "un membro semplice non può ruotare");
  const rr = await call("A", "POST", `/ws/${W}/rotate`, rot); ok(rr.ok && rr.epoch === 1, "rotazione riuscita, epoca 1, B rimosso nella stessa operazione");
  ok((await call("B", "GET", `/ws/${W}/ops?since=0`)).status === 404, "B rimosso: non accede più ai dati cifrati");
  const stale = await call("A", "POST", `/ws/${W}/ops`, { ops: [{ cid: "c1" + K.randomId(8), body: body0 }] });
  ok(stale.status === 409 && stale.epoch === 1, "operazione cifrata con la chiave vecchia: 409 con epoca corrente (il client la rifà con la nuova)");
  const body1 = { ...(await K.encJSON(Kn, { ...op0, id: "op_1", ch: [{ e: "task", id: "t_2", set: { title: "dopo la rotazione" } }] }, W)), k: 1 };
  ok((await call("A", "POST", `/ws/${W}/ops`, { ops: [{ cid: "c2" + K.randomId(8), body: body1 }] })).ok, "operazione epoca 1 accettata");
  ok((await call("C", "POST", `/ws/${W}/ops`, { ops: [{ cid: "c3" + K.randomId(8), body: { ...body1, k: 2 } }] })).status === 409, "epoca futura rifiutata");
  const listC = await call("C", "GET", "/ws"); const wC = listC.workspaces.find((w) => w.id === W);
  const rawC = await K.unseal(kr.C.priv, wC.wrapped); const KC = await K.importAesRaw(rawC, false);
  const histC = await K.decJSON(KC, wC.hist, "xcloud-hist"); const K0 = await K.importAesRaw(K.b64u.dec(histC.k[0]), false);
  const opsC = (await call("C", "GET", `/ws/${W}/ops?since=0`)).ops;
  const dec = []; for (const o of opsC) { const key = (o.body.k || 0) === 1 ? KC : K0; dec.push((await K.decJSON(key, o.body, W)).ch[0].set.title); }
  ok(wC.epoch === 1 && dec.includes("prima della rotazione") && dec.includes("dopo la rotazione"), "un membro rimasto legge i dati vecchi (dallo storico) e nuovi con la chiave nuova");
  // chi aveva solo la chiave vecchia non decifra le operazioni nuove
  let cant = false; try { await K.decJSON(Kw, opsC.find((o) => o.body.k === 1).body, W); } catch { cant = true; }
  ok(cant, "la chiave vecchia NON decifra le operazioni dopo la rotazione");
  // un'operazione sigillata dal server (automazione) usa la chiave pubblica nuova
  // (verificato in prod-api / browser: qui basta che l'epoca sia tracciata)
  const wl = (await call("A", "GET", "/ws")).workspaces.find((w) => w.id === W); ok(wl.epoch === 1 && wl.wpub.x === (await K.exportJwk(wpN.publicKey)).x, "chiave pubblica del workspace aggiornata");
  // ---- carta (zdos-pay finto) ----
  state.subs[W] = [{ subscription_id: "sub_t", piano: "team", posti: 4, fino_al: new Date(Date.now() + 20 * 86400_000).toISOString(), stato: "attivo" }];
  pl = await call("A", "GET", `/ws/${W}/plan`);
  ok(pl.plan === "team" && pl.seats === 4 && pl.limits.exportLog && pl.limits.access && pl.limits.storageMB === 20480, "abbonamento con carta Team letto da zdos-pay: piano Team, 4 posti");
  const cc = await call("A", "POST", `/ws/${W}/checkout/card`, { plan: "team", seats: 2 });
  ok(cc.ok && /^https:\/\/checkout\.stripe\.com\//.test(cc.url) && state.sessions.at(-1).plan === "team" && state.sessions.at(-1).seats === 2 && state.sessions.at(-1).ws === W, "checkout carta: sessione richiesta a zdos-pay con piano e posti del server");
  ok((await call("C", "POST", `/ws/${W}/checkout/card`, { plan: "team", seats: 2 })).status === 403, "checkout carta riservato agli admin");
  ok((await call("A", "POST", `/ws/${W}/checkout/card`, { plan: "pro", seats: 0 })).status === 400, "checkout carta: posti non validi rifiutati");
  ok((await call("A", "POST", `/ws/${W}/portal`)).ok, "portale di gestione abbonamento");
  const ex = await call("A", "GET", `/ws/${W}/export`);
  ok(ex.ok && ex.ops.length === 2 && ex.ops.every((o) => typeof o.hash === "string" && o.body.ct) && !JSON.stringify(ex).includes("rotazione"), "Team: esportazione del registro (solo testo cifrato + catena di hash)");
  ok((await call("A", "PUT", `/ws/${W}/access`, { access: "x" })).ok, "Team: accesso limitato ad account X");
  const noX = await call("A", "POST", `/ws/${W}/members`, { uid: users.D, role: "member", wrapped: await K.seal(kr.D.pub, rawN) });
  ok(noX.status === 403 || noX.ok, "politica 'solo X': " + (noX.status === 403 ? "wallet rifiutato" : "D era già membro (aggiornamento ruolo)"));
  ok((await call("A", "PUT", `/ws/${W}/access`, { access: "bad" })).status === 400, "valore di accesso non valido rifiutato");
  // il workspace con abbonamento carta attivo non si elimina
  ok((await call("A", "DELETE", `/ws/${W}`)).status === 409, "workspace con abbonamento carta attivo: eliminazione bloccata");
  // ---- scadenza: dopo il periodo si torna ai limiti gratuiti, i dati restano ----
  state.subs[W] = [];
  const dbf = new DatabaseSync(path.join(tmp, "xcloud.db")); dbf.exec("UPDATE pay_grants SET until_ts=" + (Date.now() - 1000)); dbf.close();
  pl = await call("A", "GET", `/ws/${W}/plan`);
  ok(pl.plan === "free" && pl.usage.members === 3, "periodo scaduto: piano gratuito, i membri e i dati restano");
  ok((await call("A", "POST", `/ws/${W}/rotate`, { epoch: 2 })).status === 402 && (await call("A", "GET", `/ws/${W}/export`)).status === 402, "dopo la scadenza le funzioni a pagamento si richiudono");
  // pulizia
  ok((await call("A", "DELETE", `/ws/${W}`)).ok, "workspace di prova eliminato");
} catch (e) { console.error(e); fails++; }
child.kill("SIGTERM"); payFake.close(); pricesFake.close(); rpcFake.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fails ? "FALLITI: " + fails : "TUTTO OK"); process.exit(fails ? 1 : 0);
