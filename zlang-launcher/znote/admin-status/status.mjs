// znote-admin-status · solo 127.0.0.1:4242, richiede X-ZNOTE-Admin.
// Lettura servizi (systemctl) e dati on-chain da RPC pubblici. Nessuna chiave, nessun conio.
// Se una fonte non risponde: n/d, mai un numero inventato. © ZDOS1.3
import http from "node:http";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);
const HOST = "127.0.0.1";
const PORT = Number(process.env.ZNOTE_STATUS_PORT || 4242);
const ADMIN = process.env.ZNOTE_ADMIN_TOKEN || "";
const SERVICES = [
  ["zdos-pay", "zdos-pay"],
  ["zdos-firma", "zdos-firma"],
  ["zdos-ai-gw", "zdos-ai-gw"],
  ["ov-radar", "ov-radar"],
  ["zdos-promo", "zdos-promo"],
  ["ov-studio", "ov-studio"],
  ["znote-ledger", "znote-ledger"],
];
const LSD = "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP";
const XZDOS = "35w74RT77BPSYNpmzpvxmR9wu2ihpgzubKy4bkGHR3F4";
const POOL = "383iZ9nNfnnMtpM6oY7Gu4Nn87EtjwdPikkwctExjkze";
const DSN = "0xfc90516a1f736FaC557e09D8853dB80dA192c296";
const DESK = "5qke6mW7k3uEw4Bk67xSyGAk5zDgsLnpLK8P8J3V7dww";
const SOL_RPCS = (process.env.ZNOTE_SOL_RPC || "https://api.mainnet-beta.solana.com,https://solana-rpc.publicnode.com").split(",").map((s) => s.trim()).filter(Boolean);
const POLY_RPCS = (process.env.ZNOTE_POLY_RPC || "https://1rpc.io/matic,https://polygon-bor.publicnode.com").split(",").map((s) => s.trim()).filter(Boolean);

function adminOk(req) {
  if (!ADMIN) return false;
  const got = String(req.headers["x-znote-admin"] || "");
  const a = Buffer.from(ADMIN), b = Buffer.from(got);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
const send = (res, code, obj) => {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", connection: "close" });
  res.end(JSON.stringify(obj));
};
const nd = (fonte, errore) => ({ disponibile: false, valore: null, fonte: fonte || null, errore: errore || "n/d" });

async function fetchJson(url, opt = {}, ms = 8000) {
  const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(ms), headers: { accept: "application/json", "user-agent": "ZNOTE-admin-status/1.0", ...(opt.headers || {}) } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
async function rpc(urls, body) {
  let last = "n/d";
  for (const url of urls) {
    try {
      const j = await fetchJson(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }) });
      if (j.error) throw new Error(j.error.message || "rpc error");
      return { result: j.result, fonte: url };
    } catch (e) { last = e.message || String(e); }
  }
  throw new Error(last);
}

async function services() {
  const out = [];
  for (const [id, label] of SERVICES) {
    try {
      const { stdout, stderr } = await exec("systemctl", ["is-active", id], { timeout: 3000 });
      const stato = (stdout || stderr || "").trim() || "n/d";
      out.push({ id, nome: label, stato, disponibile: true });
    } catch (e) {
      const stato = (e.stdout || e.stderr || "").toString().trim() || "n/d";
      out.push({ id, nome: label, stato: stato || "n/d", disponibile: true });
    }
  }
  return out;
}

async function mintInfo(mint) {
  try {
    const sup = await rpc(SOL_RPCS, { method: "getTokenSupply", params: [mint] });
    const v = sup.result?.value;
    const acc = await rpc(SOL_RPCS, { method: "getAccountInfo", params: [mint, { encoding: "jsonParsed", commitment: "confirmed" }] });
    const info = acc.result?.value?.data?.parsed?.info || {};
    const prog = acc.result?.value?.owner || acc.result?.value?.data?.program || null;
    return {
      disponibile: true,
      mint,
      supply: v?.uiAmountString ?? (v?.uiAmount != null ? String(v.uiAmount) : null),
      intero: v?.amount ?? null,
      decimali: v?.decimals ?? null,
      mintAuthority: info.mintAuthority ?? null,
      freezeAuthority: info.freezeAuthority ?? null,
      programma: prog,
      fonte: sup.fonte,
    };
  } catch (e) { return { disponibile: false, mint, valore: null, errore: "n/d", dettaglio: e.message }; }
}

async function deskSol() {
  try {
    const r = await rpc(SOL_RPCS, { method: "getBalance", params: [DESK] });
    const lamports = r.result?.value;
    if (typeof lamports !== "number") return nd(r.fonte, "n/d");
    return { disponibile: true, wallet: DESK, lamports, sol: (lamports / 1e9).toFixed(9), fonte: r.fonte };
  } catch (e) { return { disponibile: false, wallet: DESK, valore: null, errore: "n/d", dettaglio: e.message }; }
}

async function dsnSupply() {
  try {
    const sup = await rpc(POLY_RPCS, { method: "eth_call", params: [{ to: DSN, data: "0x18160ddd" }, "latest"] });
    const dec = await rpc(POLY_RPCS, { method: "eth_call", params: [{ to: DSN, data: "0x313ce567" }, "latest"] });
    const raw = BigInt(sup.result);
    const decimals = Number(BigInt(dec.result));
    const whole = raw / (10n ** BigInt(decimals));
    const frac = raw % (10n ** BigInt(decimals));
    const testo = frac === 0n ? whole.toString() : `${whole}.${frac.toString().padStart(decimals, "0").replace(/0+$/, "")}`;
    return { disponibile: true, contratto: DSN, rete: "Polygon", supply: testo, intero: raw.toString(), decimali: decimals, fonte: sup.fonte };
  } catch (e) { return { disponibile: false, contratto: DSN, valore: null, errore: "n/d", dettaglio: e.message }; }
}

async function poolLsd() {
  const url = "https://api.geckoterminal.com/api/v2/networks/solana/pools/" + POOL;
  try {
    const j = await fetchJson(url);
    const a = j?.data?.attributes;
    if (!a) return nd(url, "n/d");
    const price = a.base_token_price_usd != null ? Number(a.base_token_price_usd) : null;
    const liq = a.reserve_in_usd != null ? Number(a.reserve_in_usd) : null;
    return {
      disponibile: true,
      pool: POOL,
      nome: a.name || a.pool_name || null,
      prezzoUsd: price != null && Number.isFinite(price) ? String(price) : null,
      liquiditaUsd: liq != null && Number.isFinite(liq) ? String(liq) : null,
      fonte: "GeckoTerminal",
    };
  } catch (e) { return { disponibile: false, pool: POOL, valore: null, errore: "n/d", dettaglio: e.message }; }
}

async function promo() {
  try {
    const j = await fetchJson("http://127.0.0.1:8922/api/promo/live", {}, 4000);
    const slots = Array.isArray(j.slots) ? j.slots : [];
    return {
      disponibile: true,
      inOnda: slots.length,
      spazi: slots.map((s) => ({ id: s.id ?? s.slot ?? null, nome: s.nome ?? s.name ?? null, stato: s.stato ?? s.status ?? null })).filter((s) => s.id || s.nome),
      fonte: "127.0.0.1:8922/api/promo/live",
    };
  } catch (e) { return { disponibile: false, valore: null, errore: "n/d", dettaglio: e.message }; }
}

async function overview() {
  const [servizi, lsd, xzdos, dsn, desk, pool, promoSlots] = await Promise.all([
    services(), mintInfo(LSD), mintInfo(XZDOS), dsnSupply(), deskSol(), poolLsd(), promo(),
  ]);
  return {
    aggiornato: new Date().toISOString(),
    servizi,
    lsd: { ...lsd, etichetta: "L$D (Dom-Coin)" },
    xzdos: { ...xzdos, etichetta: "xZDOS (Token-2022)" },
    dsn: { ...dsn, etichetta: "$DSN (Polygon)" },
    deskHighKali: { ...desk, etichetta: "Desk HighKali (SOL)" },
    poolLsd: { ...pool, etichetta: "Pool L$D/SOL" },
    promo: promoSlots,
  };
}

http.createServer(async (req, res) => {
  try {
    if (!adminOk(req)) return send(res, 403, { error: "vietato" });
    const p = new URL(req.url, "http://x").pathname.replace(/\/+$/, "") || "/";
    if (req.method === "GET" && (p === "/" || p === "/overview" || p === "/status" || p === "/chain")) {
      return send(res, 200, await overview());
    }
    if (req.method === "GET" && p === "/health") return send(res, 200, { ok: true });
    return send(res, 404, { error: "non trovato" });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: "errore interno" });
  }
}).listen(PORT, HOST, () => console.log(`znote-admin-status su ${HOST}:${PORT}`));
