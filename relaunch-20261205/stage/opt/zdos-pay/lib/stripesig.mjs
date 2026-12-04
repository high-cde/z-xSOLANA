// Verifica della firma dei webhook Stripe (schema v1: HMAC-SHA256 di "<t>.<corpo grezzo>").
// Riferimento: https://docs.stripe.com/webhooks (sezione "Verify webhook signatures manually").
// © 2026 ZDOS1.3 · P.IVA 11040550961
import crypto from "node:crypto";

export const TOLERANCE_S = 300; // 5 minuti, mai 0

export function parseHeader(header) {
  const out = { t: null, v1: [] };
  if (typeof header !== "string" || header.length > 1024) return out;
  for (const part of header.split(",")) {
    const i = part.indexOf("=");
    if (i < 1) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === "t" && /^\d{1,12}$/.test(v)) out.t = Number(v);
    else if (k === "v1" && /^[0-9a-f]{64}$/i.test(v)) out.v1.push(v.toLowerCase());
  }
  return out;
}

// rawBody: Buffer o stringa ESATTAMENTE come ricevuta. Ritorna { ok, motivo }.
export function verifySignature(rawBody, header, secret, { toleranceS = TOLERANCE_S, nowS = Math.floor(Date.now() / 1000) } = {}) {
  if (!secret || typeof secret !== "string") return { ok: false, motivo: "segreto_mancante" };
  if (!toleranceS || toleranceS < 1) return { ok: false, motivo: "tolleranza_non_valida" };
  const p = parseHeader(header);
  if (p.t == null || !p.v1.length) return { ok: false, motivo: "intestazione_non_valida" };
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const expected = crypto.createHmac("sha256", secret).update(Buffer.concat([Buffer.from(p.t + ".", "utf8"), body])).digest();
  let match = false;
  for (const sig of p.v1) {
    const got = Buffer.from(sig, "hex");
    if (got.length === expected.length && crypto.timingSafeEqual(got, expected)) match = true; // niente uscita anticipata
  }
  if (!match) return { ok: false, motivo: "firma_non_valida" };
  if (Math.abs(nowS - p.t) > toleranceS) return { ok: false, motivo: "timestamp_fuori_tolleranza" };
  return { ok: true };
}

// Utile solo per i test: costruisce un'intestazione valida.
export function signForTest(rawBody, secret, t) {
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), "utf8");
  const sig = crypto.createHmac("sha256", secret).update(Buffer.concat([Buffer.from(t + ".", "utf8"), body])).digest("hex");
  return `t=${t},v1=${sig}`;
}
