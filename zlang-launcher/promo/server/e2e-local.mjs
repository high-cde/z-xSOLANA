import { createServer } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHandler } from "./server.mjs";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, LAMPORTS_PER_SOL, sendAndConfirmTransaction } from "/workspace/lsd-launcher/devnet/node_modules/@solana/web3.js/lib/index.cjs.js";

const RPC = process.env.PROMO_DEVNET_RPC || "http://127.0.0.1:8899";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "promo-e2e-"));
const confDir = path.join(tmp, "conf");
const stateDir = path.join(tmp, "state");
fs.mkdirSync(confDir); fs.mkdirSync(stateDir);
fs.writeFileSync(path.join(confDir, "click.salt"), "e2e-salt-e2e-salt-e2e-salt-e2e!!");

const recipient = Keypair.generate();
const payer = Keypair.generate();
fs.writeFileSync(path.join(confDir, "config.json"), JSON.stringify({
  priceSol: 0.05, durationHours: 24, maxLive: 3,
  recipient: "", // mainnet empty in this test
  rpc: "http://127.0.0.1:9",
  devnet: { recipient: recipient.publicKey.toBase58(), rpc: RPC },
}));
process.env.ZDOS_PROMO_CONF = confDir;
process.env.STATE_DIRECTORY = stateDir;

const firma = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/firma/session") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, autenticato: true, address: payer.publicKey.toBase58() }));
    return;
  }
  res.writeHead(404); res.end("{}");
});
await new Promise((r) => firma.listen(0, "127.0.0.1", r));
process.env.FIRMA_URL = "http://127.0.0.1:" + firma.address().port;

const handle = createHandler();
const srv = createServer(handle);
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + srv.address().port;

const conn = new Connection(RPC, "finalized");
for (let i = 0; i < 20; i++) {
  try { await conn.getVersion(); break; } catch { if (i === 19) throw new Error("validator non pronto"); await new Promise((r) => setTimeout(r, 500)); }
}
const air = await conn.requestAirdrop(payer.publicKey, 2 * LAMPORTS_PER_SOL);
await conn.confirmTransaction(air, "finalized");

async function req(p, opts = {}) {
  const r = await fetch(base + p, opts);
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j };
}

const cfg = await req("/api/promo/config");
if (!cfg.j.devnetEnabled || cfg.j.paymentsEnabled) throw new Error("config e2e inattesa " + JSON.stringify(cfg.j));

const book = await req("/api/promo/book", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ name: "E2E Token", url: "https://x-zdos.it/launcher/", text: "prova locale", network: "devnet" }),
});
if (!book.j.ok) throw new Error("book fallito " + JSON.stringify(book.j));
const { reference, amountLamports, id, recipient: rec } = book.j;
if (rec !== recipient.publicKey.toBase58()) throw new Error("destinatario diverso");

const ix = SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: new PublicKey(rec), lamports: amountLamports });
ix.keys.push({ pubkey: new PublicKey(reference), isSigner: false, isWritable: false });
const tx = new Transaction().add(ix);
const sig = await sendAndConfirmTransaction(conn, tx, [payer], { commitment: "finalized" });
console.log("tx", sig);

let confirmed = null;
for (let i = 0; i < 15; i++) {
  const c = await req("/api/promo/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
  if (c.j.ok) { confirmed = c.j; break; }
  await new Promise((r) => setTimeout(r, 400));
}
if (!confirmed || confirmed.status !== "live") throw new Error("confirm fallito " + JSON.stringify(confirmed));
console.log("live", confirmed.status, confirmed.sig);

const live = await req("/api/promo/live");
if (!live.j.slots.some((s) => s.id === id)) throw new Error("non in live");

const c1 = await fetch(base + "/api/promo/r/" + id, { redirect: "manual", headers: { "x-forwarded-for": "203.0.113.10" } });
if (c1.status !== 302 || c1.headers.get("location") !== "https://x-zdos.it/launcher/") throw new Error("redirect 1 " + c1.status);
const c2 = await fetch(base + "/api/promo/r/" + id, { redirect: "manual", headers: { "x-forwarded-for": "203.0.113.10" } });
if (c2.status !== 302) throw new Error("redirect 2");
const slot = await req("/api/promo/slot/" + id);
if (slot.j.clicks !== 2 || slot.j.uniqueClicks !== 1) throw new Error("dedupe " + JSON.stringify(slot.j));
console.log("clicks", slot.j.clicks, "unique", slot.j.uniqueClicks);

srv.close(); firma.close();
console.log("e2e locale ok");
