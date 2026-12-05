// ZTag Pay · servizio zdos-ztag (127.0.0.1). © 2026 ZDOS1.3
// Interfaccia non custodial: nessuna chiave privata, nessun saldo, nessuna commissione.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { openDb } from "./lib/db.mjs";
import { createApp } from "./lib/app.mjs";

const PORT = Number(process.env.PORT || 8947);
const CONF_DIR = process.env.ZTAG_CONF || "/etc/zdos-ztag";
const DATA = process.env.ZTAG_DATA || "/var/lib/zdos-ztag";
const FIRMA_URL = process.env.FIRMA_URL || "http://127.0.0.1:8905";
const XAUTH_URL = process.env.XAUTH_URL || "http://127.0.0.1:8930";

const conf = Object.assign({ site: "x-zdos.it", rpc_mainnet: "https://api.mainnet-beta.solana.com", rpc_devnet: "https://api.devnet.solana.com", devnet_enabled: false, max_claims_per_ip_day: 3 },
  JSON.parse(fs.readFileSync(path.join(CONF_DIR, "config.json"), "utf8")));
try { conf.salt = fs.readFileSync(path.join(CONF_DIR, "salt"), "utf8").trim(); } catch { conf.salt = "ztag"; }
const db = openDb(path.join(DATA, "ztag.db"));

function cookies(req) { const o = {}; String(req.headers.cookie || "").split(/;\s*/).forEach((p) => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); }); return o; }
async function firmaSession(req) {
  const tok = cookies(req).zdos_firma; if (!tok) return null;
  const r = await fetch(FIRMA_URL + "/api/firma/session", { headers: { Authorization: "Bearer " + tok, "x-forwarded-host": conf.site }, signal: AbortSignal.timeout(4000) });
  const j = await r.json(); return j && j.autenticato && j.address ? j.address : null;
}
async function xSession(req) {
  const v = cookies(req).zdos_x; if (!v) return null;
  const r = await fetch(XAUTH_URL + "/internal/whoami", { headers: { "x-zdos-x-session": v }, signal: AbortSignal.timeout(4000) });
  const j = await r.json(); return j && j.autenticato ? { id: j.id, username: j.username, name: j.name, avatar: j.avatar } : null;
}

const handle = createApp({ db, conf, firmaSession, xSession, log: (...a) => console.error("[ztag]", ...a) });
const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => { console.error("[ztag] errore:", e.message); if (!res.headersSent) { res.writeHead(500, { "Content-Type": "application/json" }); res.end('{"ok":false,"errore":"errore interno"}'); } else res.end(); });
});
server.headersTimeout = 10_000; server.requestTimeout = 30_000;
server.listen(PORT, "127.0.0.1", () => console.log(`[ztag] in ascolto su 127.0.0.1:${PORT} (devnet ${conf.devnet_enabled ? "attiva" : "spenta"})`));
