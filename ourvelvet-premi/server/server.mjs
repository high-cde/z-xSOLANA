// zdos-premi · Premi di OurVelvet (127.0.0.1:8950). Nessuna chiave nel codice. © 2026 ZDOS1.3 · P.IVA 11040550961
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { openDb } from "./lib/db.mjs";
import { createApp } from "./lib/app.mjs";

const PORT = Number(process.env.PORT || 8950);
const HOST = "127.0.0.1";
const CONF = process.env.PREMI_CONF || "/etc/zdos-premi";
const DATA = process.env.PREMI_DATA || "/var/lib/zdos-premi";
const FIRMA = process.env.FIRMA_URL || "http://127.0.0.1:8905";
const SITE = process.env.PREMI_SITE || "ourvelvet.online";

fs.mkdirSync(DATA, { recursive: true });
const db = openDb(path.join(DATA, "premi.db"));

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

const app = createApp({ db, confDir: CONF, firmaSession });
setInterval(() => app.sweep(), 60_000).unref();
const server = http.createServer(app.handle);
server.requestTimeout = 30_000;
server.headersTimeout = 20_000;
server.listen(PORT, HOST, () => console.log(`[zdos-premi] in ascolto su ${HOST}:${PORT}`));
