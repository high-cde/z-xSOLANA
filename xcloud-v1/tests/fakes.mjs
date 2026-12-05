// Servizi finti per i test: zdos-pay, zdos-prices e RPC Solana. Nessuna rete esterna, nessuna chiave.
import http from "node:http";
import * as E from "../shared/engine.mjs";
import { TREASURY } from "../server/lib/billing.mjs";
// ---- servizi finti ----
export const state = { subs: {}, txs: {}, sigs: {}, sessions: [] };
export const json = (res, o, code = 200) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
export const payFake = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/pay/status") return json(res, { ok: true, stato: "attivo" });
  if (u.pathname === "/api/pay/internal/xcloud" && req.method === "GET") return json(res, { ok: true, subs: state.subs[u.searchParams.get("ws")] || [] });
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    if (u.pathname === "/api/pay/internal/xcloud/session") { state.sessions.push(JSON.parse(b)); return json(res, { ok: true, url: "https://checkout.stripe.com/c/pay/cs_test_finta" }); }
    if (u.pathname === "/api/pay/internal/xcloud/portal") return json(res, { ok: true, url: "https://billing.stripe.com/p/session/finta" });
    json(res, { ok: false }, 404);
  });
});
export const pricesFake = http.createServer((req, res) => {
  if (req.url.startsWith("/api/prices/eur")) return json(res, { ok: true, cambio: { usdEur: 0.92584 } });
  return json(res, { ok: true, divergenza: false, fonti: { dia: { stato: "ok", obsoleto: false, priceUsd: 50 } } });
});
export const rpcFake = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => {
    const { method, params, id } = JSON.parse(b);
    if (method === "getSignaturesForAddress") return json(res, { jsonrpc: "2.0", id, result: (state.sigs[params[0]] || []).map((s) => ({ signature: s, err: null })) });
    if (method === "getTransaction") return json(res, { jsonrpc: "2.0", id, result: state.txs[params[0]] || null });
    json(res, { jsonrpc: "2.0", id, error: { message: "metodo non gestito" } });
  });
});
export const listen = (s, p) => new Promise((r) => s.listen(p, "127.0.0.1", r));
export function usdcTx(ref, baseUnits, { mint = E.USDC_MINT, owner = TREASURY, time = Date.now(), err = null } = {}) {
  return { blockTime: Math.floor(time / 1000), transaction: { message: { accountKeys: [{ pubkey: "Payer1111111111111111111111111111111111111" }, { pubkey: ref }] } }, meta: { err, preBalances: [], postBalances: [], preTokenBalances: [{ accountIndex: 3, mint, owner, uiTokenAmount: { amount: "5000000" } }], postTokenBalances: [{ accountIndex: 3, mint, owner, uiTokenAmount: { amount: String(5000000 + baseUnits) } }] } };
}
export function solTx(ref, lamports, { time = Date.now() } = {}) {
  return { blockTime: Math.floor(time / 1000), transaction: { message: { accountKeys: [{ pubkey: "Payer1111111111111111111111111111111111111" }, { pubkey: TREASURY }, { pubkey: ref }] } }, meta: { err: null, preBalances: [9e9, 1e9, 0], postBalances: [9e9 - lamports, 1e9 + lamports, 0], preTokenBalances: [], postTokenBalances: [] } };
}
