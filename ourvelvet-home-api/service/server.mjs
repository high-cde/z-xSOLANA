#!/usr/bin/env node
// OurVelvet home APIs (sola lettura). Nessuna chiave, nessuna transazione, nessun mining.
import http from "node:http";
import fs from "node:fs";
import { URL } from "node:url";

const HOST = process.env.OV_HOME_API_HOST || "127.0.0.1";
const PORT = Number(process.env.OV_HOME_API_PORT || 4242);
const SNAP = process.env.LSD_SNAPSHOT || "/var/www/pay.x-zdos.it/dom-coin/data.json";
const MINT = "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP";
const RPCS = (process.env.LSD_RPCS || "https://api.mainnet-beta.solana.com").split(",").map((s) => s.trim()).filter(Boolean);
const WALLET_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const DEFAULT_WALLET = "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ";

const cache = new Map(); // wallet -> {at, bal}
const CACHE_MS = 60_000;

function send(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": b.length,
  });
  res.end(b);
}

function readSnap() {
  const j = JSON.parse(fs.readFileSync(SNAP, "utf8"));
  if (!j || j.ok !== true || j.mintAddress !== MINT || !j.mint) return null;
  return j;
}

function balFromSnap(snap, wallet) {
  const top = (snap.holders && snap.holders.top) || [];
  const hit = top.find((h) => h.owner === wallet);
  return hit ? Number(hit.amount) : null;
}

async function rpc(method, params) {
  let err;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8000),
      });
      const j = await r.json();
      if (j.error) { err = new Error(j.error.message); continue; }
      return j.result;
    } catch (e) { err = e; }
  }
  throw err || new Error("rpc");
}

async function balOnChain(wallet, decimals) {
  const cached = cache.get(wallet);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.bal;
  const r = await rpc("getTokenAccountsByOwner", [wallet, { mint: MINT }, { encoding: "jsonParsed" }]);
  const accs = (r && r.value) || [];
  let raw = 0n;
  for (const a of accs) {
    const amt = a.account?.data?.parsed?.info?.tokenAmount?.amount;
    if (amt) raw += BigInt(amt);
  }
  const bal = Number(raw) / 10 ** decimals;
  cache.set(wallet, { at: Date.now(), bal });
  return bal;
}

async function lsdLive(wallet) {
  const snap = readSnap();
  if (!snap) return { ok: false, error: "Snapshot L$D non disponibile." };
  const decimals = snap.mint.decimals ?? 6;
  const totalSupply = Number(snap.mint.supply);
  let walletBalanceLsd = balFromSnap(snap, wallet);
  if (walletBalanceLsd == null) {
    try { walletBalanceLsd = await balOnChain(wallet, decimals); }
    catch { walletBalanceLsd = null; }
  }
  return {
    ok: true,
    mintAddress: MINT,
    decimals,
    totalSupply,
    wallet,
    walletBalanceLsd,
    fetchedAt: snap.fetchedAt || null,
    slot: snap.slot || null,
    note: "Dati on-chain da snapshot di sola lettura. Nessun valore in euro, nessun rendimento.",
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://127.0.0.1");
    const p = u.pathname.replace(/\/+$/, "") || "/";
    if (req.method === "GET" && (p === "/health" || p === "/")) {
      return send(res, 200, { ok: true, servizio: "ov-home-api" });
    }
    if (req.method === "GET" && p === "/api/vchain/anchors") {
      // Il ledger vBLOCKCHAIN (ex :8899) non è più sul server e non c'è una copia fuori. Nessuna ricevuta da inventare.
      return send(res, 200, { ok: true, latest: null });
    }
    if (req.method === "GET" && p === "/api/domcoin/lsd-live") {
      const wallet = (u.searchParams.get("wallet") || DEFAULT_WALLET).trim();
      if (!WALLET_RE.test(wallet)) return send(res, 400, { ok: false, error: "Wallet non valido." });
      return send(res, 200, await lsdLive(wallet));
    }
    return send(res, 404, { ok: false, error: "non trovato" });
  } catch (e) {
    try { send(res, 500, { ok: false, error: "errore interno" }); } catch {}
  }
});

if (!["127.0.0.1", "localhost", "::1"].includes(HOST)) {
  console.error("Questo servizio ascolta solo su localhost.");
  process.exit(1);
}
server.listen(PORT, HOST, () => console.log(`ov-home-api su ${HOST}:${PORT}`));
