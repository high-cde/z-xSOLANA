// zdos-shop · Velvet Shop di OurVelvet (127.0.0.1:8925). Nessuna chiave nel codice. © 2026 ZDOS1.3 · P.IVA 11040550961
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { openDb } from "./lib/db.mjs";
import { createApp } from "./lib/app.mjs";

const PORT = Number(process.env.PORT || 8925);
const HOST = "127.0.0.1";
const CONF = process.env.SHOP_CONF || "/etc/zdos-shop";
const DATA = process.env.SHOP_DATA || "/var/lib/zdos-shop";
const FIRMA = process.env.FIRMA_URL || "http://127.0.0.1:8905";
const PAY = process.env.PAY_URL || "http://127.0.0.1:8921";
const SITE = process.env.SHOP_SITE || "ourvelvet.online";

fs.mkdirSync(DATA, { recursive: true });
const db = openDb(path.join(DATA, "shop.db"));

async function firmaSession(req) {
  const tok = (String(req.headers.cookie || "").match(/(?:^|;\s*)zdos_firma=([^;]+)/) || [])[1] || "";
  const auth = String(req.headers.authorization || "");
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : tok;
  if (!bearer) return null;
  try {
    const r = await fetch(FIRMA + "/api/firma/session", { headers: { Authorization: "Bearer " + bearer, "X-Forwarded-Host": SITE }, signal: AbortSignal.timeout(5000) });
    return await r.json();
  } catch { return null; }
}
const payInternal = {
  async session(body) {
    const r = await fetch(PAY + "/api/pay/internal/shop/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error("zdos-pay " + r.status + " " + (j.errore || ""));
    return j;
  },
  async status(order) {
    const r = await fetch(PAY + "/api/pay/internal/shop/status?order=" + encodeURIComponent(order), { signal: AbortSignal.timeout(8000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("zdos-pay " + r.status);
    return j;
  },
};

const app = createApp({ db, dataDir: DATA, confDir: CONF, firmaSession, payInternal });
setInterval(() => app.sweep(), 30_000).unref();
const server = http.createServer(app.handle);
server.requestTimeout = 15 * 60_000; // upload fino a max_file_mb su connessioni lente
server.headersTimeout = 20_000;
server.listen(PORT, HOST, () => console.log(`[zdos-shop] in ascolto su ${HOST}:${PORT}`));
