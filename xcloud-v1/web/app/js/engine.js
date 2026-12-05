// xCLOUD by ZDOS — motore delle automazioni (puro, condiviso browser/server).
export const TRIGGERS = ["status", "cron", "webhook", "form", "manual"];
export const ACTIONS = ["create_task", "update_task", "webhook", "solana_pay", "notify", "x_draft"];
export const OPS = ["eq", "neq", "contains", "gt", "lt", "exists"];
export const STATUSES = ["todo", "doing", "review", "done"];
export const PRIORITIES = ["low", "med", "high", "urgent"];
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export function getPath(ctx, path) {
  return String(path || "").split(".").reduce((o, k) => (o == null ? undefined : o[k]), ctx);
}
export function render(tpl, ctx) {
  return String(tpl ?? "").replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, p) => { const v = getPath(ctx, p); return v == null ? "" : (typeof v === "object" ? JSON.stringify(v) : String(v)); });
}
export function matchCond(c, ctx) {
  const v = getPath(ctx, c.field);
  const s = v == null ? "" : String(v), w = String(c.value ?? "");
  switch (c.op) {
    case "eq": return s === w;
    case "neq": return s !== w;
    case "contains": return s.toLowerCase().includes(w.toLowerCase());
    case "gt": return Number(v) > Number(w);
    case "lt": return Number(v) < Number(w);
    case "exists": return v != null && s !== "";
    default: return false;
  }
}
export const matchAll = (conds, ctx) => (conds || []).every((c) => matchCond(c, ctx));

// Il trigger "status" scatta se lo stato cambia verso cfg.to (o qualsiasi) e da cfg.from (o qualsiasi).
export function statusTriggerMatches(cfg, ev) {
  if (!ev || ev.type !== "status") return false;
  if (cfg?.from && cfg.from !== ev.from) return false;
  if (cfg?.to && cfg.to !== ev.to) return false;
  return ev.from !== ev.to;
}

// ---- cron a 5 campi (minuto ora giorno mese giorno-settimana), fuso Europe/Rome ----
function parseField(f, min, max) {
  const out = new Set();
  for (const part of String(f).split(",")) {
    let [range, step] = part.split("/"); step = step ? Number(step) : 1;
    if (!Number.isInteger(step) || step < 1) throw new Error("passo non valido");
    let a, b;
    if (range === "*") { a = min; b = max; }
    else if (range.includes("-")) { [a, b] = range.split("-").map(Number); }
    else { a = b = Number(range); if (part.includes("/")) b = max; }
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < min || b > max || a > b) throw new Error("campo cron non valido: " + part);
    for (let i = a; i <= b; i += step) out.add(i);
  }
  return out;
}
export function parseCron(expr) {
  const p = String(expr || "").trim().split(/\s+/);
  if (p.length !== 5) throw new Error("servono 5 campi: minuto ora giorno mese giorno-settimana");
  return { m: parseField(p[0], 0, 59), h: parseField(p[1], 0, 23), dom: parseField(p[2], 1, 31), mon: parseField(p[3], 1, 12), dow: parseField(p[4], 0, 6), raw: expr };
}
export function romeParts(date) {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
  const o = {}; for (const x of f.formatToParts(date)) o[x.type] = x.value;
  const dows = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { y: +o.year, mon: +o.month, d: +o.day, h: +o.hour % 24, m: +o.minute, dow: dows[o.weekday] };
}
export function cronMatches(c, date) {
  const r = romeParts(date);
  return c.m.has(r.m) && c.h.has(r.h) && c.dom.has(r.d) && c.mon.has(r.mon) && c.dow.has(r.dow);
}
export function romeDay(date = new Date()) { const r = romeParts(date); return `${r.y}-${String(r.mon).padStart(2, "0")}-${String(r.d).padStart(2, "0")}`; }

// ---- Solana Pay (richiesta di trasferimento, non custodial) ----
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function b58enc(u8) {
  let n = 0n; for (const b of u8) n = n * 256n + BigInt(b);
  let s = ""; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of u8) { if (b === 0) s = "1" + s; else break; }
  return s;
}
export function b58dec(s) {
  let n = 0n; for (const ch of String(s)) { const i = B58.indexOf(ch); if (i < 0) throw new Error("base58 non valido"); n = n * 58n + BigInt(i); }
  const out = []; while (n > 0n) { out.unshift(Number(n % 256n)); n /= 256n; }
  for (const ch of String(s)) { if (ch === "1") out.unshift(0); else break; }
  return new Uint8Array(out);
}
export function isSolAddress(a) { try { return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && b58dec(a).length === 32; } catch { return false; } }
export function solanaPayUrl({ recipient, amount, token, reference, label, message, memo }) {
  if (!isSolAddress(recipient)) throw new Error("wallet destinatario non valido");
  const amt = Number(amount);
  if (!(amt > 0) || amt > 1e9) throw new Error("importo non valido");
  const q = new URLSearchParams();
  q.set("amount", String(+amt.toFixed(token === "USDC" ? 6 : 9)));
  if (token === "USDC") q.set("spl-token", USDC_MINT);
  if (reference) q.set("reference", reference);
  if (label) q.set("label", String(label).slice(0, 60));
  if (message) q.set("message", String(message).slice(0, 120));
  if (memo) q.set("memo", String(memo).slice(0, 120));
  return "solana:" + recipient + "?" + q.toString().replace(/\+/g, "%20");
}
export function xIntentUrl(text) { return "https://x.com/intent/post?text=" + encodeURIComponent(String(text).slice(0, 280)); }

export function validateAutomation(a) {
  const err = (m) => { throw new Error(m); };
  if (!a || typeof a !== "object") err("automazione non valida");
  if (!a.name || String(a.name).length > 80) err("nome mancante o troppo lungo");
  if (!TRIGGERS.includes(a.trigger?.type)) err("trigger non valido");
  if (a.trigger.type === "cron") parseCron(a.trigger.cron);
  if (a.trigger.type === "status") { const c = a.trigger; if (c.to && !STATUSES.includes(c.to)) err("stato non valido"); if (c.from && !STATUSES.includes(c.from)) err("stato non valido"); }
  if (!Array.isArray(a.conditions) || a.conditions.length > 10) err("condizioni non valide");
  for (const c of a.conditions) if (!OPS.includes(c.op) || !c.field) err("condizione non valida");
  if (!Array.isArray(a.actions) || !a.actions.length || a.actions.length > 8) err("servono da 1 a 8 azioni");
  for (const x of a.actions) {
    if (!ACTIONS.includes(x.type)) err("azione non valida: " + x.type);
    if (x.type === "webhook" && !/^https:\/\/[^\s]+$/i.test(x.url || "")) err("il webhook deve essere un URL https");
    if (x.type === "solana_pay") { if (!isSolAddress(x.wallet)) err("wallet Solana non valido"); if (!["SOL", "USDC"].includes(x.token)) err("token: SOL o USDC"); }
  }
  if (JSON.stringify(a).length > 8000) err("automazione troppo grande");
  return true;
}
