import { createServer } from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHandler, kiraMint, paymentMatches } from "./server.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "promo-"));
const confDir = path.join(tmp, "conf");
const stateDir = path.join(tmp, "state");
fs.mkdirSync(confDir); fs.mkdirSync(stateDir);
fs.writeFileSync(path.join(confDir, "click.salt"), "x".repeat(32));
fs.writeFileSync(path.join(confDir, "config.json"), JSON.stringify({
  priceSol: 0.05, durationHours: 24, maxLive: 3,
  recipient: "5qke6mW7k3uEw4Bk67xSyGAk5zDgsLnpLK8P8J3V7dww",
  rpc: "http://127.0.0.1:9",
  devnet: { recipient: "3m2CG92rd2EKng1TMucMcT4so32Gy2eQXRYrMTU4NsWV", rpc: "http://127.0.0.1:9" },
  lsdMint: "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP",
}));
process.env.ZDOS_PROMO_CONF = confDir;
process.env.STATE_DIRECTORY = stateDir;
process.env.FIRMA_URL = "http://127.0.0.1:1";

let fail = 0;
function ok(cond, msg) { if (!cond) { fail++; console.error("FAIL", msg); } else console.log("ok", msg); }

// payment matcher
const rec = "5qke6mW7k3uEw4Bk67xSyGAk5zDgsLnpLK8P8J3V7dww";
const ref = "3m2CG92rd2EKng1TMucMcT4so32Gy2eQXRYrMTU4NsWV";
const txOk = {
  meta: { err: null },
  transaction: { message: {
    accountKeys: ["11111111111111111111111111111111", rec, "Payer11111111111111111111111111111111111111", ref].map((k,i)=>({pubkey:k})),
    instructions: [{ program: "system", programId: "11111111111111111111111111111111", parsed: { type: "transfer", info: { destination: rec, lamports: 50_000_000, source: "Payer11111111111111111111111111111111111111" } } }],
  } },
};
ok(paymentMatches(txOk, { recipient: rec, lamports: 50_000_000, reference: ref }).ok, "pagamento valido");
ok(!paymentMatches(txOk, { recipient: rec, lamports: 60_000_000, reference: ref }).ok, "importo basso rifiutato");
ok(!paymentMatches({ ...txOk, meta: { err: "x" } }, { recipient: rec, lamports: 1, reference: ref }).ok, "tx err rifiutata");

const handle = createHandler();
const srv = createServer(handle);
await new Promise((r) => srv.listen(0, "127.0.0.1", r));
const port = srv.address().port;
async function req(p, opts = {}) {
  const r = await fetch("http://127.0.0.1:" + port + p, opts);
  const j = await r.json().catch(() => ({}));
  return { status: r.status, j, headers: r.headers };
}

const cfg = await req("/api/promo/config");
ok(cfg.j.ok && cfg.j.priceSol === 0.05 && cfg.j.paymentsEnabled === true, "config mainnet acceso");
ok(cfg.j.notaLsd === "paga in SOL; L$D in arrivo", "nota L$D");
ok(cfg.j.devnetEnabled === true, "devnet acceso");

const live = await req("/api/promo/live");
ok(live.j.ok && Array.isArray(live.j.slots) && live.j.slots.length === 0, "nessuno spazio live all'avvio");

const bad = await req("/api/promo/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "X", url: "http://esempio.it", text: "ciao", mint: "" }) });
ok(!bad.j.ok && String(bad.j.moderazione.errori).includes("https"), "http bloccato");

const pump = await req("/api/promo/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Coin", url: "https://pump.fun/coin", text: "lancia ora" }) });
ok(!pump.j.ok, "pump.fun bloccato");

const adult = await req("/api/promo/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Club", url: "https://esempio.it/x", text: "escort e incontri a pagamento" }) });
ok(!adult.j.ok, "18+ bloccato");

const scam = await req("/api/promo/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Yield", url: "https://esempio.it/y", text: "rendimento garantito 100x" }) });
ok(!scam.j.ok, "scam bloccato");

const good = await req("/api/promo/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "ZLang Demo", url: "https://x-zdos.it/launcher/", text: "Token di prova lanciato con ZLang" }) });
ok(good.j.ok, "annuncio pulito accettato");

const book = await req("/api/promo/book", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "ZLang Demo", url: "https://x-zdos.it/launcher/", text: "Token di prova" }) });
ok(book.status === 401, "book senza sessione rifiutato");

srv.close();
if (fail) { console.error(fail + " test falliti"); process.exit(1); }
console.log("tutti i test ok");
