// zdos-pay · servizio pagamenti/verifica ZDOS1.3 (127.0.0.1). Nessuna chiave nel codice. © 2026 ZDOS1.3 · P.IVA 11040550961
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { openDb } from "./lib/db.mjs";
import { createHandler } from "./lib/app.mjs";

const PORT = Number(process.env.PORT || 8921);
const HOST = "127.0.0.1";
const CONF = process.env.ZDOS_PAY_CONF || "/etc/zdos-pay";
const STATE = process.env.STATE_DIRECTORY || "/var/lib/zdos-pay";
const FIRMA = process.env.FIRMA_URL || "http://127.0.0.1:8905";

fs.mkdirSync(STATE, { recursive: true });
const db = openDb(path.join(STATE, "pay.db"));

// codifica application/x-www-form-urlencoded con parametri annidati (metadata[x]=…, payment_method_types[0]=…)
function flatten(obj, prefix, out) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}[${k}]` : k;
    if (v == null) continue;
    if (Array.isArray(v)) v.forEach((x, i) => out.push([`${key}[${i}]`, String(x)]));
    else if (typeof v === "object") flatten(v, key, out);
    else out.push([key, String(v)]);
  }
  return out;
}
async function stripe(key, apiPath, params, idemKey) {
  const body = new URLSearchParams(flatten(params, "", []));
  const headers = { Authorization: "Bearer " + key, "Content-Type": "application/x-www-form-urlencoded" };
  if (idemKey) headers["Idempotency-Key"] = idemKey + ":" + Math.floor(Date.now() / 3600000);
  const r = await fetch("https://api.stripe.com" + apiPath, { method: "POST", headers, body, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("stripe " + r.status + " " + (j && j.error && (j.error.code || j.error.type) || "errore") + (j && j.error && j.error.message ? " · " + String(j.error.message).slice(0, 160) : ""));
  return j;
}
// La sessione wallet la valida zdos-firma (nessun segreto condiviso): si inoltrano solo cookie e host.
async function firmaSession(req) {
  try {
    const r = await fetch(FIRMA + "/api/firma/session", {
      headers: { cookie: req.headers.cookie || "", host: String(req.headers["x-forwarded-host"] || req.headers.host || ""), "x-real-ip": "127.0.0.1" },
      signal: AbortSignal.timeout(5000),
    });
    return await r.json();
  } catch { return null; }
}

const handle = createHandler({ db, confDir: CONF, stripe, firmaSession });
http.createServer(handle).listen(PORT, HOST, () => console.log(`[zdos-pay] in ascolto su ${HOST}:${PORT}`));
