// xCLOUD by ZDOS — server di sincronizzazione v1 (ZDOS1.3).
// Ascolta solo su 127.0.0.1. Conserva testo cifrato e metadati minimi; non vede i contenuti dei workspace.
// Identità: sessione zdos-firma (wallet Solana, SIWS) oppure zdos-x-auth (Accedi con X). Nessuna password.
import http from "node:http";
import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { openDb } from "./lib/db.mjs";
import { sealJSON, randomId } from "../shared/crypto-core.mjs";
import * as E from "../shared/engine.mjs";
import { createBilling, PLANS, planOut, MAX_SEATS, MAX_MONTHS, TREASURY } from "./lib/billing.mjs";

const HOST = "127.0.0.1";
const PORT = Number(process.env.XCLOUD_PORT || 8940);
const DATA = process.env.XCLOUD_DATA || "/var/lib/zdos-xcloud";
const SITE = process.env.XCLOUD_SITE || "x-zdos.it";
const FIRMA = process.env.XCLOUD_FIRMA || "http://127.0.0.1:8905";
const XAUTH = process.env.XCLOUD_XAUTH || "http://127.0.0.1:8930";
const AIGW = process.env.XCLOUD_AIGW || "http://127.0.0.1:8091";
const AI_SECRET_FILE = process.env.XCLOUD_AI_SECRET || "/etc/zdos-xcloud/ai-gw.internal";
const PUBLIC_BASE = process.env.XCLOUD_PUBLIC || "https://x-zdos.it/xcloud";
const TEST_AUTH = process.env.XCLOUD_TEST_AUTH === "1"; // solo test locali: mai in produzione
const LIMITS = { wsPerUser: 20, opsPerPost: 200, opBytes: 64 * 1024, blobBytes: 8 * 1024 * 1024, hookBytes: 16 * 1024 };

fs.mkdirSync(path.join(DATA, "blobs"), { recursive: true, mode: 0o700 });
const db = openDb(path.join(DATA, "xcloud.db"));
const now = () => Date.now();
const H = (s) => crypto.createHash("sha256").update(s).digest("hex");
const log = (...a) => console.log("[xcloud]", ...a);
const billing = createBilling({ db, now, log });
const limitsOf = async (ws) => (await billing.entitlement(ws)).limits;

// ---------------- utilità HTTP ----------------
const SEC = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" };
function send(res, code, obj, extra = {}) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": b.length, ...SEC, ...extra });
  res.end(b);
}
const fail = (res, code, errore, extra, data) => send(res, code, { ok: false, errore, ...(data || {}) }, extra);
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > limit) { reject(Object.assign(new Error("richiesta troppo grande"), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
async function readJson(req, limit = 256 * 1024) {
  const b = await readBody(req, limit);
  if (!b.length) return {};
  try { return JSON.parse(b.toString("utf8")); } catch { throw Object.assign(new Error("JSON non valido"), { code: 400 }); }
}
const ipOf = (req) => String(req.headers["x-real-ip"] || req.socket.remoteAddress || "?");
const buckets = new Map();
function limited(key, max, winMs = 60_000) {
  const t = now(); let b = buckets.get(key);
  if (!b || b.reset < t) { b = { n: 0, reset: t + winMs }; buckets.set(key, b); }
  b.n++; return b.n > max;
}
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (b.reset < t) buckets.delete(k); }, 60_000).unref();
function originOk(req) {
  const o = req.headers.origin;
  if (!o) return true;
  return o === "https://" + SITE || o === "https://www." + SITE || (TEST_AUTH && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o));
}

// ---------------- identità ----------------
const cookies = (req) => { const o = {}; String(req.headers.cookie || "").split(/;\s*/).forEach((p) => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); }); return o; };
const authCache = new Map();
async function identify(req) {
  const c = cookies(req);
  if (TEST_AUTH && req.headers["x-test-user"]) { const u = String(req.headers["x-test-user"]); return { id: u, kind: u.split(":")[0], label: u }; }
  const ck = H((c.zdos_firma || "") + "|" + (c.zdos_x || ""));
  const hit = authCache.get(ck);
  if (hit && hit.exp > now()) return hit.who;
  let who = null;
  if (c.zdos_firma) {
    try {
      const r = await fetch(FIRMA + "/api/firma/session", { headers: { Authorization: "Bearer " + c.zdos_firma, "X-Forwarded-Host": SITE }, signal: AbortSignal.timeout(4000) });
      const j = await r.json();
      if (j.autenticato && j.address) who = { id: "sol:" + j.address, kind: "sol", label: j.address.slice(0, 4) + "…" + j.address.slice(-4) };
    } catch {}
  }
  if (!who && c.zdos_x) {
    try {
      const r = await fetch(XAUTH + "/internal/whoami", { headers: { Cookie: "zdos_x=" + c.zdos_x }, signal: AbortSignal.timeout(4000) });
      const j = await r.json();
      if (j.autenticato && j.id) who = { id: "x:" + j.id, kind: "x", label: "@" + j.username };
    } catch {}
  }
  authCache.set(ck, { who, exp: now() + 60_000 });
  if (authCache.size > 5000) authCache.clear();
  return who;
}
function touchUser(who) {
  const u = db.prepare("SELECT id FROM users WHERE id=?").get(who.id);
  if (!u) db.prepare("INSERT INTO users(id,kind,label,created,last_seen) VALUES(?,?,?,?,?)").run(who.id, who.kind, who.label, now(), now());
  else db.prepare("UPDATE users SET label=?, last_seen=? WHERE id=?").run(who.label, now(), who.id);
}

// ---------------- workspace, membri, registro ----------------
const member = (ws, uid) => db.prepare("SELECT role FROM members WHERE ws=? AND uid=?").get(ws, uid);
const canAdmin = (m) => m && (m.role === "owner" || m.role === "admin");
const dayOf = (ts) => E.romeDay(new Date(ts));
// Aggiunge operazioni cifrate alla catena di hash (sincrono: atomico nel loop di Node).
function appendOps(ws, author, items) {
  const w = db.prepare("SELECT head_seq, head_hash FROM workspaces WHERE id=?").get(ws);
  let seq = w.head_seq, prev = w.head_hash; const out = [];
  db.exec("BEGIN IMMEDIATE");
  try {
    const ins = db.prepare("INSERT INTO ops(ws,seq,cid,kind,author,body,ct_hash,prev,hash,ts,day) VALUES(?,?,?,?,?,?,?,?,?,?,?)");
    const dup = db.prepare("SELECT seq, hash FROM ops WHERE ws=? AND cid=?");
    for (const it of items) {
      const d = dup.get(ws, it.cid);
      if (d) { out.push({ cid: it.cid, seq: d.seq, hash: d.hash, dup: true }); continue; }
      seq++;
      const ts = now();
      const ctHash = H(it.body);
      const hash = H(prev + "|" + seq + "|" + author + "|" + ctHash);
      ins.run(ws, seq, it.cid, it.kind, author, it.body, ctHash, prev, hash, ts, dayOf(ts));
      out.push({ cid: it.cid, seq, hash });
      prev = hash;
    }
    db.prepare("UPDATE workspaces SET head_seq=?, head_hash=? WHERE id=?").run(seq, prev, ws);
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  return out;
}
async function appendSealed(ws, author, op) {
  const w = db.prepare("SELECT wpub, epoch FROM workspaces WHERE id=?").get(ws);
  const sealed = await sealJSON(JSON.parse(w.wpub), op);
  if (w.epoch > 0) sealed.k = w.epoch;
  return appendOps(ws, author, [{ cid: "s-" + randomId(10), kind: "s", body: JSON.stringify(sealed) }])[0];
}
function merkleSync(leaves) {
  if (!leaves.length) return null;
  let lv = leaves.slice();
  while (lv.length > 1) { const n = []; for (let i = 0; i < lv.length; i += 2) n.push(H(lv[i] + (lv[i + 1] ?? lv[i]))); lv = n; }
  return lv[0];
}

// ---------------- webhook in uscita: solo https pubblico (anti-SSRF anche su DNS rebinding) ----------------
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || (a === 192 && b === 0) || a >= 224;
  }
  const l = ip.toLowerCase();
  return l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:");
}
function safeLookup(host, opts, cb) {
  dns.lookup(host, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const ok = addrs.filter((a) => !privateIp(a.address));
    if (!ok.length || ok.length !== addrs.length) return cb(new Error("destinazione privata non ammessa"));
    if (opts && opts.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}
export function postWebhook(url, payload) {
  return new Promise((resolve) => {
    let u; try { u = new URL(url); } catch { return resolve({ ok: false, info: "URL non valido" }); }
    if (u.protocol !== "https:") return resolve({ ok: false, info: "solo https" });
    const hn = u.hostname.replace(/^\[|\]$/g, "");
    if (net.isIP(hn) && privateIp(hn)) return resolve({ ok: false, info: "destinazione privata non ammessa" }); // gli IP letterali non passano dal lookup
    if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(hn)) return resolve({ ok: false, info: "destinazione privata non ammessa" });
    const body = Buffer.from(JSON.stringify(payload));
    const req = https.request(u, { method: "POST", lookup: safeLookup, timeout: 8000, headers: { "Content-Type": "application/json", "Content-Length": body.length, "User-Agent": "xCLOUD-by-ZDOS/1 (+https://x-zdos.it/xcloud/)" } }, (r) => {
      r.resume(); r.on("end", () => resolve({ ok: r.statusCode >= 200 && r.statusCode < 300, info: "HTTP " + r.statusCode }));
    });
    req.on("timeout", () => { req.destroy(new Error("timeout")); });
    req.on("error", (e) => resolve({ ok: false, info: String(e.message).slice(0, 80) }));
    req.end(body);
  });
}

// ---------------- esecuzione automazioni ----------------
async function quotaOk(ws) {
  const cap = (await limitsOf(ws)).runsPerDay;
  if (cap == null) return true; // Pro/Team: nessun limite giornaliero (restano i rate limit anti-abuso)
  const r = db.prepare("SELECT COUNT(*) n FROM runs WHERE ws=? AND at>?").get(ws, now() - 86_400_000);
  return r.n < cap;
}
async function runAutomation(row, ctx, trigger) {
  const def = JSON.parse(row.def);
  const steps = [];
  let ok = true;
  if (!(await quotaOk(row.ws))) { steps.push({ type: "quota", ok: false, info: "limite giornaliero di esecuzioni raggiunto" }); ok = false; }
  else if (!E.matchAll(def.conditions, ctx)) { steps.push({ type: "conditions", ok: true, info: "condizioni non soddisfatte: nessuna azione" }); }
  else {
    const author = "auto:" + row.id;
    for (const a of def.actions) {
      try {
        if (a.type === "create_task") {
          const id = "t_" + randomId(9);
          const due = a.due_in_days !== undefined && a.due_in_days !== "" ? E.romeDay(new Date(now() + Number(a.due_in_days) * 86_400_000)) : "";
          const set = { title: E.render(a.title || "Nuovo task", ctx).slice(0, 200), desc: E.render(a.desc || "", ctx).slice(0, 4000), status: E.STATUSES.includes(a.status) ? a.status : "todo", priority: E.PRIORITIES.includes(a.priority) ? a.priority : "med", project: a.project || "", due, assignee: a.assignee || "", created: now(), source: "automazione: " + def.name };
          const r = await appendSealed(row.ws, author, { id: "op_" + randomId(9), ts: now(), a: author, ch: [{ e: "task", id, set }] });
          ctx.created = { id, ...set };
          steps.push({ type: a.type, ok: true, info: "task creato e cifrato (seq " + r.seq + ")" });
        } else if (a.type === "update_task") {
          const id = E.render(a.task_id || "{{task.id}}", ctx);
          if (!id) throw new Error("nessun task da aggiornare");
          const set = {};
          if (E.STATUSES.includes(a.status)) set.status = a.status;
          if (E.PRIORITIES.includes(a.priority)) set.priority = a.priority;
          if (a.assignee) set.assignee = E.render(a.assignee, ctx);
          const ch = [{ e: "task", id, set }];
          if (a.comment) ch.push({ e: "comment", id: "c_" + randomId(9), set: { task: id, text: E.render(a.comment, ctx).slice(0, 2000), by: author, at: now() } });
          const r = await appendSealed(row.ws, author, { id: "op_" + randomId(9), ts: now(), a: author, ch });
          steps.push({ type: a.type, ok: true, info: "task aggiornato (seq " + r.seq + ")" });
        } else if (a.type === "webhook") {
          const payload = { source: "xCLOUD", automation: def.name, event: ctx.event, at: new Date().toISOString(), data: a.body ? E.render(a.body, ctx) : undefined, task: ctx.task ? { id: ctx.task.id, title: ctx.task.title, status: ctx.task.status } : undefined };
          const r = await postWebhook(a.url, payload);
          if (!r.ok) ok = false;
          steps.push({ type: a.type, ok: r.ok, info: new URL(a.url).host + " · " + r.info });
        } else if (a.type === "solana_pay") {
          const reference = E.b58enc(crypto.randomBytes(32));
          const url = E.solanaPayUrl({ recipient: a.wallet, amount: E.render(String(a.amount), ctx), token: a.token, reference, label: E.render(a.label || "xCLOUD", ctx), message: E.render(a.message || "", ctx) });
          await appendSealed(row.ws, author, { id: "op_" + randomId(9), ts: now(), a: author, ch: [{ e: "notif", id: "n_" + randomId(9), set: { kind: "pay", text: "Richiesta di pagamento Solana Pay: " + E.render(a.label || def.name, ctx), link: url, reference, at: now(), read: false } }] });
          steps.push({ type: a.type, ok: true, info: "richiesta creata · " + a.token + " · ref " + reference.slice(0, 6) + "…" });
        } else if (a.type === "notify") {
          await appendSealed(row.ws, author, { id: "op_" + randomId(9), ts: now(), a: author, ch: [{ e: "notif", id: "n_" + randomId(9), set: { kind: "info", text: E.render(a.text || def.name, ctx).slice(0, 500), at: now(), read: false } }] });
          steps.push({ type: a.type, ok: true, info: "notifica interna cifrata" });
        } else if (a.type === "x_draft") {
          const link = E.xIntentUrl(E.render(a.text || "", ctx));
          await appendSealed(row.ws, author, { id: "op_" + randomId(9), ts: now(), a: author, ch: [{ e: "notif", id: "n_" + randomId(9), set: { kind: "x", text: "Bozza per X pronta: si apre in X e la pubblichi tu", link, at: now(), read: false } }] });
          steps.push({ type: a.type, ok: true, info: "bozza X (link intent, nessuna pubblicazione)" });
        }
      } catch (e) { ok = false; steps.push({ type: a.type, ok: false, info: String(e.message).slice(0, 120) }); }
    }
  }
  db.prepare("INSERT INTO runs(ws,aid,at,trigger,ok,steps) VALUES(?,?,?,?,?,?)").run(row.ws, row.id, now(), trigger, ok ? 1 : 0, JSON.stringify(steps));
  db.prepare("DELETE FROM runs WHERE aid=? AND id NOT IN (SELECT id FROM runs WHERE aid=? ORDER BY id DESC LIMIT 200)").run(row.id, row.id);
  return { ok, steps };
}
const baseCtx = (event) => ({ event, now: new Date().toISOString(), today: E.romeDay() });

// cron: controlla ogni 15 s, esegue una volta per minuto
async function cronTick() {
  const d = new Date(); const key = d.toISOString().slice(0, 16);
  const rows = db.prepare("SELECT * FROM automations WHERE enabled=1 AND json_extract(def,'$.trigger.type')='cron'").all();
  for (const row of rows) {
    if (row.last_cron === key) continue;
    let c; try { c = E.parseCron(JSON.parse(row.def).trigger.cron); } catch { continue; }
    if (!E.cronMatches(c, d)) continue;
    db.prepare("UPDATE automations SET last_cron=? WHERE id=?").run(key, row.id);
    try { await runAutomation(row, baseCtx({ type: "cron", at: d.toISOString() }), "cron"); } catch (e) { log("cron", row.id, e.message); }
  }
}
setInterval(() => { cronTick().catch((e) => log("cronTick", e.message)); }, 15_000).unref();

// ---------------- AI (zdos-ai-gw, Groq) ----------------
function aiSecret() { try { return fs.readFileSync(AI_SECRET_FILE, "utf8").trim(); } catch { return ""; } }

// ---------------- router ----------------
const routes = [];
const on = (method, re, fn, opts = {}) => routes.push({ method, re, fn, ...opts });

on("GET", /^\/health$/, async (req, res) => send(res, 200, { ok: true, servizio: "zdos-xcloud", versione: 1 }), { pub: true });

on("GET", /^\/me$/, async (req, res, who) => {
  const u = db.prepare("SELECT id, kind, label, keyring FROM users WHERE id=?").get(who.id);
  send(res, 200, { ok: true, user: { id: u.id, kind: u.kind, label: u.label }, keyring: u.keyring ? JSON.parse(u.keyring) : null });
});
on("PUT", /^\/me\/keyring$/, async (req, res, who) => {
  const b = await readJson(req, 32 * 1024);
  const k = b.keyring;
  if (!k || !k.pub || !k.encPriv || !k.wraps || typeof k.wraps !== "object") return fail(res, 400, "portachiavi non valido");
  const cur = db.prepare("SELECT keyring FROM users WHERE id=?").get(who.id);
  if (cur.keyring) {
    const old = JSON.parse(cur.keyring);
    if (old.pub.x !== k.pub.x || old.pub.y !== k.pub.y) {
      if (!b.replace) return fail(res, 409, "esiste già un portachiavi: per sostituirlo conferma (perderai l'accesso ai workspace esistenti)");
      db.prepare("DELETE FROM members WHERE uid=? AND role<>'owner'").run(who.id);
    }
  }
  db.prepare("UPDATE users SET keyring=? WHERE id=?").run(JSON.stringify(k), who.id);
  send(res, 200, { ok: true });
});
on("GET", /^\/users\/lookup$/, async (req, res, who, m, url) => {
  const q = String(url.searchParams.get("q") || "").trim();
  if (limited("lookup:" + who.id, 30)) return fail(res, 429, "troppe richieste");
  const u = q.startsWith("@") ? db.prepare("SELECT id,label,keyring FROM users WHERE lower(label)=lower(?)").get(q) : db.prepare("SELECT id,label,keyring FROM users WHERE id=?").get(q);
  if (!u || !u.keyring) return fail(res, 404, "utente non trovato: deve aver aperto xCLOUD almeno una volta");
  send(res, 200, { ok: true, id: u.id, label: u.label, pub: JSON.parse(u.keyring).pub });
});

on("GET", /^\/ws$/, async (req, res, who) => {
  const rows = db.prepare("SELECT w.id, w.owner, w.name_enc, w.wpub, w.enc_priv, w.head_seq, w.epoch, w.hist, w.access, m.role, m.wrapped FROM workspaces w JOIN members m ON m.ws=w.id WHERE m.uid=? ORDER BY w.created").all(who.id);
  send(res, 200, { ok: true, workspaces: rows.map((r) => ({ id: r.id, owner: r.owner, nameEnc: JSON.parse(r.name_enc), wpub: JSON.parse(r.wpub), encPriv: JSON.parse(r.enc_priv), head: r.head_seq, epoch: r.epoch, hist: r.hist ? JSON.parse(r.hist) : null, access: r.access, role: r.role, wrapped: JSON.parse(r.wrapped) })) });
});
on("POST", /^\/ws$/, async (req, res, who) => {
  const b = await readJson(req, 32 * 1024);
  const n = db.prepare("SELECT COUNT(*) n FROM workspaces WHERE owner=?").get(who.id).n;
  if (n >= LIMITS.wsPerUser) return fail(res, 403, "limite di workspace del piano gratuito raggiunto (" + LIMITS.wsPerUser + ")");
  if (!b.nameEnc?.ct || !b.wpub?.x || !b.encPriv?.ct || !b.wrapped?.ct) return fail(res, 400, "dati del workspace mancanti");
  const id = "ws_" + randomId(9);
  db.prepare("INSERT INTO workspaces(id,owner,name_enc,wpub,enc_priv,created) VALUES(?,?,?,?,?,?)").run(id, who.id, JSON.stringify(b.nameEnc), JSON.stringify(b.wpub), JSON.stringify(b.encPriv), now());
  db.prepare("INSERT INTO members(ws,uid,role,wrapped,added_by,created) VALUES(?,?,?,?,?,?)").run(id, who.id, "owner", JSON.stringify(b.wrapped), who.id, now());
  send(res, 200, { ok: true, id });
});
on("PUT", /^\/ws\/([\w-]+)\/name$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const b = await readJson(req, 8 * 1024);
  if (!b.nameEnc?.ct) return fail(res, 400, "nome mancante");
  db.prepare("UPDATE workspaces SET name_enc=? WHERE id=?").run(JSON.stringify(b.nameEnc), m.ws);
  send(res, 200, { ok: true });
}, { ws: true });
on("DELETE", /^\/ws\/([\w-]+)$/, async (req, res, who, m) => {
  if (m.mem.role !== "owner") return fail(res, 403, "solo il proprietario può eliminare il workspace");
  if ((await billing.cardSubs(m.ws, true)).some((x) => x.stato === "attivo")) return fail(res, 409, "c'è un abbonamento con carta attivo: disdicilo prima dalla pagina Piano, poi elimina il workspace");
  db.prepare("DELETE FROM workspaces WHERE id=?").run(m.ws);
  fs.rmSync(path.join(DATA, "blobs", m.ws), { recursive: true, force: true });
  send(res, 200, { ok: true });
}, { ws: true });

on("GET", /^\/ws\/([\w-]+)\/members$/, async (req, res, who, m) => {
  const rows = db.prepare("SELECT m.uid, m.role, u.label, u.keyring FROM members m LEFT JOIN users u ON u.id=m.uid WHERE m.ws=? ORDER BY m.created").all(m.ws);
  send(res, 200, { ok: true, members: rows.map((r) => ({ uid: r.uid, role: r.role, label: r.label, pub: r.keyring ? JSON.parse(r.keyring).pub : null })) });
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/members$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const b = await readJson(req, 16 * 1024);
  const role = b.role === "admin" ? "admin" : "member";
  if (!b.uid || !b.wrapped?.ct) return fail(res, 400, "dati mancanti");
  if (!db.prepare("SELECT 1 FROM users WHERE id=? AND keyring IS NOT NULL").get(b.uid)) return fail(res, 404, "utente non trovato");
  const ent = await billing.entitlement(m.ws);
  const cnt = db.prepare("SELECT COUNT(*) n FROM members WHERE ws=?").get(m.ws).n;
  const already = !!db.prepare("SELECT 1 FROM members WHERE ws=? AND uid=?").get(m.ws, b.uid);
  const cap = ent.limits.members == null ? ent.seats : ent.limits.members;
  if (!already && cnt >= cap) return fail(res, 403, ent.plan === "free" ? "massimo " + cap + " membri nel piano gratuito: passa a Pro o Team per più utenti" : "posti esauriti (" + cap + "): aggiungi posti dalla pagina Piano");
  const acc = db.prepare("SELECT access FROM workspaces WHERE id=?").get(m.ws).access;
  if (ent.limits.access && acc === "x" && !b.uid.startsWith("x:")) return fail(res, 403, "il workspace accetta solo account X");
  if (ent.limits.access && acc === "wallet" && !b.uid.startsWith("sol:")) return fail(res, 403, "il workspace accetta solo wallet Solana");
  db.prepare("INSERT INTO members(ws,uid,role,wrapped,added_by,created) VALUES(?,?,?,?,?,?) ON CONFLICT(ws,uid) DO UPDATE SET role=excluded.role, wrapped=excluded.wrapped").run(m.ws, b.uid, role, JSON.stringify(b.wrapped), who.id, now());
  send(res, 200, { ok: true });
}, { ws: true });
on("DELETE", /^\/ws\/([\w-]+)\/members\/([\w:.-]+)$/, async (req, res, who, m) => {
  const uid = decodeURIComponent(m.args[1]);
  if (!canAdmin(m.mem) && uid !== who.id) return fail(res, 403, "serve il ruolo admin");
  if (db.prepare("SELECT role FROM members WHERE ws=? AND uid=?").get(m.ws, uid)?.role === "owner") return fail(res, 400, "il proprietario non si rimuove");
  db.prepare("DELETE FROM members WHERE ws=? AND uid=?").run(m.ws, uid);
  send(res, 200, { ok: true });
}, { ws: true });

// ---- sincronizzazione ----
on("GET", /^\/ws\/([\w-]+)\/ops$/, async (req, res, who, m, url) => {
  const since = Math.max(0, Number(url.searchParams.get("since") || 0) | 0);
  const rows = db.prepare("SELECT seq, cid, kind, author, body, ct_hash, prev, hash, ts FROM ops WHERE ws=? AND seq>? ORDER BY seq LIMIT 2000").all(m.ws, since);
  const head = db.prepare("SELECT head_seq, head_hash FROM workspaces WHERE id=?").get(m.ws);
  send(res, 200, { ok: true, head: head.head_seq, headHash: head.head_hash, ops: rows.map((r) => ({ ...r, body: JSON.parse(r.body) })), more: rows.length === 2000 });
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/ops$/, async (req, res, who, m) => {
  if (limited("ops:" + who.id, 120)) return fail(res, 429, "troppe richieste di sincronizzazione");
  const b = await readJson(req, 4 * 1024 * 1024);
  if (!Array.isArray(b.ops) || !b.ops.length || b.ops.length > LIMITS.opsPerPost) return fail(res, 400, "operazioni non valide");
  const items = [];
  const epoch = db.prepare("SELECT epoch FROM workspaces WHERE id=?").get(m.ws).epoch;
  for (const o of b.ops) {
    if (typeof o.cid !== "string" || !/^[\w-]{6,40}$/.test(o.cid)) return fail(res, 400, "id operazione non valido");
    const body = JSON.stringify(o.body);
    const okKeys = o.body && Object.keys(o.body).every((k) => k === "iv" || k === "ct" || k === "k") && Object.keys(o.body).length === (o.body.k === undefined ? 2 : 3);
    if (!o.body || typeof o.body.iv !== "string" || typeof o.body.ct !== "string" || !okKeys || (o.body.k !== undefined && !(Number.isInteger(o.body.k) && o.body.k >= 0 && o.body.k < 1000))) return fail(res, 400, "il server accetta solo operazioni cifrate {iv, ct}");
    if ((o.body.k || 0) !== epoch) return fail(res, 409, "la chiave del workspace è stata ruotata: aggiorna e riprova", { }, { epoch });
    if (body.length > LIMITS.opBytes) return fail(res, 413, "operazione troppo grande");
    items.push({ cid: o.cid, kind: "e", body });
  }
  send(res, 200, { ok: true, results: appendOps(m.ws, who.id, items) });
}, { ws: true });

// ---- allegati cifrati ----
on("POST", /^\/ws\/([\w-]+)\/blobs$/, async (req, res, who, m) => {
  if (limited("blob:" + who.id, 30)) return fail(res, 429, "troppi caricamenti");
  const used = db.prepare("SELECT COALESCE(SUM(size),0) s FROM blobs WHERE ws=?").get(m.ws).s;
  const buf = await readBody(req, LIMITS.blobBytes + 1024);
  const lq = await limitsOf(m.ws);
  if (used + buf.length > lq.storage) return fail(res, 413, "spazio del workspace esaurito (" + Math.round(lq.storage / 1048576) + " MB nel piano " + lq.id + ")" + (lq.id === "free" ? ": passa a Pro per 5 GB" : ""));
  const id = "b_" + randomId(12);
  const dir = path.join(DATA, "blobs", m.ws); fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(dir, id), buf, { mode: 0o600 });
  db.prepare("INSERT INTO blobs(id,ws,size,author,created) VALUES(?,?,?,?,?)").run(id, m.ws, buf.length, who.id, now());
  send(res, 200, { ok: true, id, size: buf.length });
}, { ws: true });
on("GET", /^\/ws\/([\w-]+)\/blobs\/(b_[\w-]+)$/, async (req, res, who, m) => {
  const id = m.args[1];
  if (!db.prepare("SELECT 1 FROM blobs WHERE id=? AND ws=?").get(id, m.ws)) return fail(res, 404, "allegato non trovato");
  const b = fs.readFileSync(path.join(DATA, "blobs", m.ws, id));
  res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": b.length, ...SEC });
  res.end(b);
}, { ws: true });
on("DELETE", /^\/ws\/([\w-]+)\/blobs\/(b_[\w-]+)$/, async (req, res, who, m) => {
  const id = m.args[1];
  if (!db.prepare("SELECT 1 FROM blobs WHERE id=? AND ws=?").get(id, m.ws)) return fail(res, 404, "allegato non trovato");
  db.prepare("DELETE FROM blobs WHERE id=?").run(id);
  fs.rmSync(path.join(DATA, "blobs", m.ws, id), { force: true });
  send(res, 200, { ok: true });
}, { ws: true });

// ---- registro verificabile ----
on("GET", /^\/ws\/([\w-]+)\/audit$/, async (req, res, who, m, url) => {
  const day = url.searchParams.get("day");
  if (day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail(res, 400, "data non valida");
    const rows = db.prepare("SELECT seq, hash FROM ops WHERE ws=? AND day=? ORDER BY seq").all(m.ws, day);
    const anchor = db.prepare("SELECT root, sig, at FROM anchors WHERE ws=? AND day=?").get(m.ws, day) || null;
    return send(res, 200, { ok: true, day, count: rows.length, first: rows[0]?.seq ?? null, last: rows.at(-1)?.seq ?? null, root: merkleSync(rows.map((r) => r.hash)), leaves: rows.map((r) => r.hash), anchor });
  }
  const days = db.prepare("SELECT day, COUNT(*) n, MIN(seq) a, MAX(seq) b FROM ops WHERE ws=? GROUP BY day ORDER BY day DESC LIMIT 60").all(m.ws);
  const anchors = db.prepare("SELECT day, root, sig, at FROM anchors WHERE ws=?").all(m.ws);
  send(res, 200, { ok: true, days, anchors });
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/anchors$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const b = await readJson(req, 4 * 1024);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.day || "") || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(b.sig || "")) return fail(res, 400, "giorno o firma della transazione non validi");
  const rows = db.prepare("SELECT hash FROM ops WHERE ws=? AND day=? ORDER BY seq").all(m.ws, b.day);
  const root = merkleSync(rows.map((r) => r.hash));
  if (!root || root !== b.root) return fail(res, 400, "la radice non corrisponde al registro di quel giorno");
  db.prepare("INSERT INTO anchors(ws,day,root,sig,count,at) VALUES(?,?,?,?,?,?) ON CONFLICT(ws,day) DO UPDATE SET root=excluded.root, sig=excluded.sig, count=excluded.count, at=excluded.at").run(m.ws, b.day, root, b.sig, rows.length, now());
  send(res, 200, { ok: true });
}, { ws: true });

// ---- automazioni ----
const autoOut = (r) => ({ id: r.id, def: JSON.parse(r.def), enabled: !!r.enabled, hook: r.hook_token ? PUBLIC_BASE + "/api/hook/" + r.hook_token : null, created: r.created, updated: r.updated, last: db.prepare("SELECT at, ok FROM runs WHERE aid=? ORDER BY id DESC LIMIT 1").get(r.id) || null });
on("GET", /^\/ws\/([\w-]+)\/automations$/, async (req, res, who, m) => {
  send(res, 200, { ok: true, automations: db.prepare("SELECT * FROM automations WHERE ws=? ORDER BY created").all(m.ws).map(autoOut) });
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/automations$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const b = await readJson(req, 16 * 1024);
  try { E.validateAutomation(b.def); } catch (e) { return fail(res, 400, e.message); }
  const la = (await limitsOf(m.ws)).automations;
  if (la != null && db.prepare("SELECT COUNT(*) n FROM automations WHERE ws=?").get(m.ws).n >= la) return fail(res, 403, "limite automazioni raggiunto (" + la + " nel piano gratuito): passa a Pro per automazioni illimitate");
  const id = "a_" + randomId(9);
  const hook = b.def.trigger.type === "webhook" ? randomId(24) : null;
  db.prepare("INSERT INTO automations(id,ws,def,enabled,hook_token,created,updated,author) VALUES(?,?,?,?,?,?,?,?)").run(id, m.ws, JSON.stringify(b.def), b.enabled === false ? 0 : 1, hook, now(), now(), who.id);
  send(res, 200, { ok: true, automation: autoOut(db.prepare("SELECT * FROM automations WHERE id=?").get(id)) });
}, { ws: true });
on("PUT", /^\/ws\/([\w-]+)\/automations\/(a_[\w-]+)$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const row = db.prepare("SELECT * FROM automations WHERE id=? AND ws=?").get(m.args[1], m.ws);
  if (!row) return fail(res, 404, "automazione non trovata");
  const b = await readJson(req, 16 * 1024);
  const def = b.def || JSON.parse(row.def);
  try { E.validateAutomation(def); } catch (e) { return fail(res, 400, e.message); }
  const hook = def.trigger.type === "webhook" ? (row.hook_token || randomId(24)) : null;
  db.prepare("UPDATE automations SET def=?, enabled=?, hook_token=?, updated=? WHERE id=?").run(JSON.stringify(def), b.enabled === undefined ? row.enabled : (b.enabled ? 1 : 0), hook, now(), row.id);
  send(res, 200, { ok: true, automation: autoOut(db.prepare("SELECT * FROM automations WHERE id=?").get(row.id)) });
}, { ws: true });
on("DELETE", /^\/ws\/([\w-]+)\/automations\/(a_[\w-]+)$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  db.prepare("DELETE FROM runs WHERE aid=? AND ws=?").run(m.args[1], m.ws);
  db.prepare("DELETE FROM automations WHERE id=? AND ws=?").run(m.args[1], m.ws);
  send(res, 200, { ok: true });
}, { ws: true });
on("GET", /^\/ws\/([\w-]+)\/automations\/(a_[\w-]+)\/runs$/, async (req, res, who, m) => {
  const rows = db.prepare("SELECT id, at, trigger, ok, steps FROM runs WHERE aid=? AND ws=? ORDER BY id DESC LIMIT 50").all(m.args[1], m.ws);
  send(res, 200, { ok: true, runs: rows.map((r) => ({ ...r, ok: !!r.ok, steps: JSON.parse(r.steps) })) });
}, { ws: true });
// Esecuzione richiesta dal browser: trigger manuale o cambio di stato (le condizioni sono già verificate nel browser;
// il server riceve solo i campi minimi del task, li usa per questa esecuzione e non li salva).
on("POST", /^\/ws\/([\w-]+)\/automations\/(a_[\w-]+)\/run$/, async (req, res, who, m) => {
  if (limited("run:" + who.id, 60)) return fail(res, 429, "troppe esecuzioni");
  const row = db.prepare("SELECT * FROM automations WHERE id=? AND ws=?").get(m.args[1], m.ws);
  if (!row) return fail(res, 404, "automazione non trovata");
  if (!row.enabled) return fail(res, 409, "automazione disattivata");
  const b = await readJson(req, 16 * 1024);
  const def = JSON.parse(row.def);
  const ev = b.event || { type: "manual" };
  let ctx;
  if (ev.type === "status") {
    if (def.trigger.type !== "status" || !E.statusTriggerMatches(def.trigger, ev)) return fail(res, 400, "il trigger non corrisponde");
    const t = b.task || {};
    ctx = { ...baseCtx({ type: "status", from: ev.from, to: ev.to }), task: { id: String(t.id || "").slice(0, 40), title: String(t.title || "").slice(0, 200), status: ev.to, priority: String(t.priority || ""), assignee: String(t.assignee || "").slice(0, 80), due: String(t.due || "").slice(0, 10), project: String(t.project || "").slice(0, 40) } };
  } else ctx = { ...baseCtx({ type: "manual", by: who.label }), payload: b.payload && typeof b.payload === "object" ? b.payload : {} };
  const r = await runAutomation(row, ctx, ev.type === "status" ? "status" : "manual");
  send(res, 200, { ok: true, run: r });
}, { ws: true });

// webhook in ingresso (pubblico, con token segreto nell'URL)
on("POST", /^\/hook\/([\w-]{20,40})$/, async (req, res, who, m) => {
  const ip = ipOf(req);
  if (limited("hookip:" + ip, 60) || limited("hook:" + m.args[0], 30)) return fail(res, 429, "troppe richieste");
  const row = db.prepare("SELECT * FROM automations WHERE hook_token=?").get(m.args[0]);
  if (!row || !row.enabled) return fail(res, 404, "webhook non trovato");
  let payload = {};
  const raw = await readBody(req, LIMITS.hookBytes);
  if (raw.length) { try { payload = JSON.parse(raw.toString("utf8")); } catch { payload = { text: raw.toString("utf8").slice(0, 4000) }; } }
  const r = await runAutomation(row, { ...baseCtx({ type: "webhook" }), payload }, "webhook");
  send(res, 200, { ok: r.ok, steps: r.steps.length });
}, { pub: true });

// ---- moduli pubblici ----
function validForm(d) {
  if (!d || !d.title || String(d.title).length > 120) throw new Error("titolo del modulo mancante");
  if (!Array.isArray(d.fields) || !d.fields.length || d.fields.length > 20) throw new Error("servono da 1 a 20 campi");
  for (const f of d.fields) {
    if (!/^[a-z][a-z0-9_]{0,30}$/.test(f.name || "")) throw new Error("nome campo non valido: " + f.name);
    if (!["text", "textarea", "email", "number", "date", "select"].includes(f.type)) throw new Error("tipo campo non valido");
    if (!f.label || String(f.label).length > 120) throw new Error("etichetta mancante");
  }
  if (JSON.stringify(d).length > 8000) throw new Error("modulo troppo grande");
}
const formOut = (r) => ({ id: r.id, def: JSON.parse(r.def), enabled: !!r.enabled, submissions: r.submissions, url: PUBLIC_BASE + "/app/modulo.html?f=" + r.id });
on("GET", /^\/ws\/([\w-]+)\/forms$/, async (req, res, who, m) => send(res, 200, { ok: true, forms: db.prepare("SELECT * FROM forms WHERE ws=? ORDER BY created").all(m.ws).map(formOut) }), { ws: true });
on("POST", /^\/ws\/([\w-]+)\/forms$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const b = await readJson(req, 16 * 1024);
  try { validForm(b.def); } catch (e) { return fail(res, 400, e.message); }
  const lf = (await limitsOf(m.ws)).forms;
  if (db.prepare("SELECT COUNT(*) n FROM forms WHERE ws=?").get(m.ws).n >= lf) return fail(res, 403, "limite moduli raggiunto (" + lf + ")");
  const id = "f_" + randomId(9);
  db.prepare("INSERT INTO forms(id,ws,def,enabled,created,author) VALUES(?,?,?,?,?,?)").run(id, m.ws, JSON.stringify(b.def), 1, now(), who.id);
  send(res, 200, { ok: true, form: formOut(db.prepare("SELECT * FROM forms WHERE id=?").get(id)) });
}, { ws: true });
on("PUT", /^\/ws\/([\w-]+)\/forms\/(f_[\w-]+)$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const row = db.prepare("SELECT * FROM forms WHERE id=? AND ws=?").get(m.args[1], m.ws);
  if (!row) return fail(res, 404, "modulo non trovato");
  const b = await readJson(req, 16 * 1024);
  const def = b.def || JSON.parse(row.def);
  try { validForm(def); } catch (e) { return fail(res, 400, e.message); }
  db.prepare("UPDATE forms SET def=?, enabled=? WHERE id=?").run(JSON.stringify(def), b.enabled === undefined ? row.enabled : (b.enabled ? 1 : 0), row.id);
  send(res, 200, { ok: true, form: formOut(db.prepare("SELECT * FROM forms WHERE id=?").get(row.id)) });
}, { ws: true });
on("DELETE", /^\/ws\/([\w-]+)\/forms\/(f_[\w-]+)$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  db.prepare("DELETE FROM forms WHERE id=? AND ws=?").run(m.args[1], m.ws);
  send(res, 200, { ok: true });
}, { ws: true });
on("GET", /^\/f\/(f_[\w-]+)$/, async (req, res, who, m) => {
  if (limited("formget:" + ipOf(req), 60)) return fail(res, 429, "troppe richieste");
  const r = db.prepare("SELECT * FROM forms WHERE id=? AND enabled=1").get(m.args[0]);
  if (!r) return fail(res, 404, "modulo non trovato o chiuso");
  const d = JSON.parse(r.def);
  send(res, 200, { ok: true, form: { id: r.id, title: d.title, intro: d.intro || "", fields: d.fields, thanks: d.thanks || "" } });
}, { pub: true });
on("POST", /^\/f\/(f_[\w-]+)$/, async (req, res, who, m) => {
  if (!originOk(req)) return fail(res, 403, "origine non ammessa");
  if (limited("formpost:" + ipOf(req), 8)) return fail(res, 429, "troppi invii, riprova tra un minuto");
  const r = db.prepare("SELECT * FROM forms WHERE id=? AND enabled=1").get(m.args[0]);
  if (!r) return fail(res, 404, "modulo non trovato o chiuso");
  const d = JSON.parse(r.def);
  const b = await readJson(req, 24 * 1024);
  if (b.website) return send(res, 200, { ok: true }); // honeypot: ignorato
  const vals = {};
  for (const f of d.fields) {
    let v = b.fields?.[f.name]; v = v == null ? "" : String(v).trim().slice(0, f.type === "textarea" ? 4000 : 300);
    if (f.required && !v) return fail(res, 400, "campo obbligatorio: " + f.label);
    if (v && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return fail(res, 400, "email non valida");
    if (v && f.type === "number" && !Number.isFinite(Number(v))) return fail(res, 400, "numero non valido: " + f.label);
    if (v && f.type === "select" && Array.isArray(f.options) && !f.options.includes(v)) return fail(res, 400, "scelta non valida: " + f.label);
    vals[f.name] = v;
  }
  const id = "t_" + randomId(9);
  const first = d.fields.find((f) => f.type === "text" && vals[f.name]);
  const title = (d.task_title ? E.render(d.task_title, { fields: vals }) : (d.title + (first ? ": " + vals[first.name] : ""))).slice(0, 200);
  const desc = d.fields.map((f) => "**" + f.label + "**: " + (vals[f.name] || "—")).join("\n");
  const set = { title, desc, status: "todo", priority: E.PRIORITIES.includes(d.priority) ? d.priority : "med", project: d.project || "", created: now(), source: "modulo: " + d.title };
  await appendSealed(r.ws, "form:" + r.id, { id: "op_" + randomId(9), ts: now(), a: "form:" + r.id, ch: [{ e: "task", id, set }] });
  db.prepare("UPDATE forms SET submissions=submissions+1 WHERE id=?").run(r.id);
  const autos = db.prepare("SELECT * FROM automations WHERE ws=? AND enabled=1 AND json_extract(def,'$.trigger.type')='form'").all(r.ws);
  for (const a of autos) {
    const tf = JSON.parse(a.def).trigger.form;
    if (tf && tf !== r.id) continue;
    try { await runAutomation(a, { ...baseCtx({ type: "form", form: r.id }), form: { id: r.id, title: d.title }, fields: vals, task: { id, title, status: "todo" } }, "form"); } catch (e) { log("form auto", e.message); }
  }
  send(res, 200, { ok: true, thanks: d.thanks || "Grazie, richiesta ricevuta." });
}, { pub: true });

// ---------------- piani, abbonamenti e pagamenti ----------------
const PAYURL = process.env.XCLOUD_PAY_URL || "http://127.0.0.1:8921";
let cardStat = { at: 0, v: false };
async function cardEnabled() {
  if (now() - cardStat.at < 60_000) return cardStat.v;
  let v = false;
  try { const r = await fetch(PAYURL + "/api/pay/status", { signal: AbortSignal.timeout(3000) }); const j = await r.json(); v = j.stato === "attivo"; } catch {}
  cardStat = { at: now(), v }; return v;
}
async function planState(ws) {
  const ent = await billing.entitlement(ws);
  const members = db.prepare("SELECT COUNT(*) n FROM members WHERE ws=?").get(ws).n;
  const storage = db.prepare("SELECT COALESCE(SUM(size),0) s FROM blobs WHERE ws=?").get(ws).s;
  const autos = db.prepare("SELECT COUNT(*) n FROM automations WHERE ws=?").get(ws).n;
  const w = db.prepare("SELECT epoch, access FROM workspaces WHERE id=?").get(ws);
  const orders = db.prepare("SELECT * FROM pay_orders WHERE ws=? ORDER BY created DESC LIMIT 8").all(ws).map(billing.orderOut);
  return { plan: ent.plan, seats: ent.seats, until: ent.until, periods: ent.periods.map((p) => ({ src: p.src, plan: p.plan, seats: p.seats, until: p.until, stato: p.stato })), limits: planOut(ent.limits), usage: { members, storage, automations: autos }, epoch: w.epoch, access: w.access, orders };
}
function checkoutArgs(b, ent, members) {
  const plan = b.plan === "pro" || b.plan === "team" ? b.plan : null;
  const seats = Number.isInteger(b.seats) ? b.seats : NaN;
  if (!plan) return { err: "piano non valido" };
  if (!(seats >= 1 && seats <= MAX_SEATS)) return { err: "posti da 1 a " + MAX_SEATS };
  const sameTier = PLANS[ent.plan].tier === PLANS[plan].tier ? ent.seats : 0;
  const total = PLANS[ent.plan].tier > PLANS[plan].tier ? seats : sameTier + seats;
  if (PLANS[ent.plan].tier <= PLANS[plan].tier && total < members) return { err: "servono almeno " + (members - sameTier) + " posti: il workspace ha " + members + " membri" };
  return { plan, seats };
}
on("GET", /^\/plans$/, async (req, res) => {
  send(res, 200, { ok: true, plans: Object.values(PLANS).map(planOut), maxSeats: MAX_SEATS, maxMonths: MAX_MONTHS, card: await cardEnabled(), crypto: { treasury: TREASURY, assets: ["usdc", "sol"] }, currency: "EUR" }, { "Cache-Control": "public, max-age=60" });
}, { pub: true });
on("GET", /^\/ws\/([\w-]+)\/plan$/, async (req, res, who, m) => {
  await billing.entitlement(m.ws, true);
  send(res, 200, { ok: true, ...(await planState(m.ws)), card: await cardEnabled(), canBuy: canAdmin(m.mem) });
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/checkout\/card$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  if (limited("co:" + who.id, 10, 3_600_000)) return fail(res, 429, "troppe richieste, riprova più tardi");
  const b = await readJson(req, 2048);
  const ent = await billing.entitlement(m.ws);
  const a = checkoutArgs(b, ent, db.prepare("SELECT COUNT(*) n FROM members WHERE ws=?").get(m.ws).n);
  if (a.err) return fail(res, 400, a.err);
  if (!(await cardEnabled())) return fail(res, 503, "pagamento con carta non disponibile ora: usa USDC o SOL");
  try {
    const r = await fetch(PAYURL + "/api/pay/internal/xcloud/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ws: m.ws, plan: a.plan, seats: a.seats }), signal: AbortSignal.timeout(20_000) });
    const j = await r.json();
    if (!r.ok || !j.ok || !/^https:\/\/checkout\.stripe\.com\//.test(j.url || "")) { log("checkout carta", r.status, String(j.errore || "").slice(0, 100)); return fail(res, 502, "impossibile aprire il pagamento con carta ora: riprova o usa USDC/SOL"); }
    send(res, 200, { ok: true, url: j.url });
  } catch (e) { fail(res, 502, "servizio di pagamento non raggiungibile"); }
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/portal$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  if (limited("po:" + who.id, 10, 3_600_000)) return fail(res, 429, "troppe richieste");
  try {
    const r = await fetch(PAYURL + "/api/pay/internal/xcloud/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ws: m.ws }), signal: AbortSignal.timeout(15_000) });
    const j = await r.json();
    if (r.status === 404) return fail(res, 404, "nessun abbonamento con carta per questo workspace");
    if (!r.ok || !j.ok) return fail(res, 502, "portale non disponibile: scrivi al contatto indicato in /legale/rimborsi/ per disdire");
    send(res, 200, { ok: true, url: j.url });
  } catch { fail(res, 502, "servizio di pagamento non raggiungibile"); }
}, { ws: true });
on("POST", /^\/ws\/([\w-]+)\/checkout\/crypto$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  if (limited("cc:" + who.id, 20, 3_600_000)) return fail(res, 429, "troppe richieste, riprova più tardi");
  const b = await readJson(req, 2048);
  const ent = await billing.entitlement(m.ws);
  const a = checkoutArgs(b, ent, db.prepare("SELECT COUNT(*) n FROM members WHERE ws=?").get(m.ws).n);
  if (a.err) return fail(res, 400, a.err);
  const months = Number.isInteger(b.months) ? b.months : 1;
  if (!(months >= 1 && months <= MAX_MONTHS)) return fail(res, 400, "mesi da 1 a " + MAX_MONTHS);
  if (b.asset !== "usdc" && b.asset !== "sol") return fail(res, 400, "scegli USDC o SOL");
  try { send(res, 200, { ok: true, order: await billing.createOrder(m.ws, who.id, { ...a, months, asset: b.asset }) }); }
  catch (e) { fail(res, e.code === 503 ? 503 : 502, e.code === 503 ? e.message : "cambio non disponibile ora, riprova tra poco"); }
}, { ws: true });
on("GET", /^\/ws\/([\w-]+)\/orders\/(o_[\w-]+)$/, async (req, res, who, m) => {
  let o = db.prepare("SELECT * FROM pay_orders WHERE id=? AND ws=?").get(m.args[1], m.ws);
  if (!o) return fail(res, 404, "ordine non trovato");
  if (limited("ov:" + who.id, 30)) return fail(res, 429, "troppe verifiche, attendi qualche secondo");
  if (o.status === "pending" && (!o.checked || now() - o.checked > 4000)) { try { o = await billing.verifyOrder(o); } catch (e) { log("verifica", e.message); } }
  send(res, 200, { ok: true, order: billing.orderOut(o), plan: o.status === "paid" ? (({ plan, seats, until }) => ({ plan, seats, until }))(await billing.entitlement(m.ws, true)) : null });
}, { ws: true });
setInterval(() => { billing.pollPending().catch((e) => log("poll", e.message)); }, 30_000).unref();

// ---- rotazione della chiave di workspace (Pro/Team): i dati scritti dopo la rotazione non sono leggibili con la chiave vecchia ----
on("POST", /^\/ws\/([\w-]+)\/rotate$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  const ent = await billing.entitlement(m.ws);
  if (!ent.limits.rotation) return fail(res, 402, "la rotazione della chiave è inclusa nei piani Pro e Team");
  const b = await readJson(req, 64 * 1024);
  const w = db.prepare("SELECT epoch FROM workspaces WHERE id=?").get(m.ws);
  if (b.epoch !== w.epoch + 1) return fail(res, 409, "epoca non valida: aggiorna e riprova", {}, { epoch: w.epoch });
  if (!b.nameEnc?.ct || !b.wpub?.x || !b.encPriv?.ct || !b.hist?.ct || !b.wraps || typeof b.wraps !== "object") return fail(res, 400, "dati di rotazione mancanti");
  let remain = db.prepare("SELECT uid, role FROM members WHERE ws=?").all(m.ws);
  if (b.remove) {
    const t = remain.find((r) => r.uid === b.remove);
    if (!t) return fail(res, 404, "membro non trovato");
    if (t.role === "owner") return fail(res, 400, "il proprietario non si rimuove");
    remain = remain.filter((r) => r.uid !== b.remove);
  }
  const want = remain.map((r) => r.uid).sort(), got = Object.keys(b.wraps).sort();
  if (want.length !== got.length || want.some((u, i) => u !== got[i]) || got.some((u) => !b.wraps[u]?.ct)) return fail(res, 400, "la nuova chiave va consegnata a tutti i membri rimasti");
  db.exec("BEGIN IMMEDIATE");
  try {
    if (b.remove) db.prepare("DELETE FROM members WHERE ws=? AND uid=?").run(m.ws, b.remove);
    const up = db.prepare("UPDATE members SET wrapped=? WHERE ws=? AND uid=?");
    for (const u of got) up.run(JSON.stringify(b.wraps[u]), m.ws, u);
    db.prepare("UPDATE workspaces SET epoch=?, wpub=?, enc_priv=?, name_enc=?, hist=? WHERE id=?").run(b.epoch, JSON.stringify(b.wpub), JSON.stringify(b.encPriv), JSON.stringify(b.nameEnc), JSON.stringify(b.hist), m.ws);
    db.exec("COMMIT");
  } catch (e) { db.exec("ROLLBACK"); throw e; }
  log("chiave ruotata", m.ws, "epoca", b.epoch, b.remove ? "con rimozione" : "");
  send(res, 200, { ok: true, epoch: b.epoch });
}, { ws: true });

// ---- Team: politica di accesso e esportazione del registro ----
on("PUT", /^\/ws\/([\w-]+)\/access$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  if (!(await billing.entitlement(m.ws)).limits.access) return fail(res, 402, "la politica di accesso è inclusa nel piano Team");
  const b = await readJson(req, 1024);
  if (!["any", "x", "wallet"].includes(b.access)) return fail(res, 400, "valore non valido");
  db.prepare("UPDATE workspaces SET access=? WHERE id=?").run(b.access, m.ws);
  send(res, 200, { ok: true, access: b.access });
}, { ws: true });
on("GET", /^\/ws\/([\w-]+)\/export$/, async (req, res, who, m) => {
  if (!canAdmin(m.mem)) return fail(res, 403, "serve il ruolo admin");
  if (!(await billing.entitlement(m.ws)).limits.exportLog) return fail(res, 402, "l'esportazione del registro è inclusa nel piano Team");
  if (limited("exp:" + who.id, 6, 3_600_000)) return fail(res, 429, "troppe esportazioni, riprova più tardi");
  const w = db.prepare("SELECT id, epoch, head_seq, head_hash, created FROM workspaces WHERE id=?").get(m.ws);
  const ops = db.prepare("SELECT seq, kind, author, body, ct_hash, prev, hash, ts, day FROM ops WHERE ws=? ORDER BY seq").all(m.ws).map((r) => ({ ...r, body: JSON.parse(r.body) }));
  const anchors = db.prepare("SELECT day, root, sig, count, at FROM anchors WHERE ws=?").all(m.ws);
  send(res, 200, { ok: true, workspace: { id: w.id, epoch: w.epoch, head: w.head_seq, headHash: w.head_hash, created: w.created }, ops, anchors, exportedAt: now() });
}, { ws: true });

// ---- assistente AI ----
on("POST", /^\/ws\/([\w-]+)\/ai$/, async (req, res, who, m) => {
  if (limited("ai:" + who.id, 6)) return fail(res, 429, "troppe richieste all'assistente, riprova tra un minuto");
  const b = await readJson(req, 24 * 1024);
  const task = ["summary", "breakdown", "doc"].includes(b.task) ? b.task : null;
  const text = String(b.text || "").slice(0, 6000);
  if (!task || !text.trim()) return fail(res, 400, "richiesta non valida");
  const secret = aiSecret();
  if (!secret) return fail(res, 503, "assistente non configurato");
  try {
    const r = await fetch(AIGW + "/v1/assist", { method: "POST", headers: { "Content-Type": "application/json", "X-ZDOS-AI-Secret": secret, "X-ZDOS-Caller": "xcloud:" + H(who.id).slice(0, 12) }, body: JSON.stringify({ task, text, lang: b.lang === "en" ? "en" : "it" }), signal: AbortSignal.timeout(30000) });
    const j = await r.json();
    if (!r.ok || !j.ok) return fail(res, r.status === 429 ? 429 : 502, j.error || "assistente non disponibile");
    send(res, 200, { ok: true, text: j.text, model: j.model, backend: j.backend, degraded: !!j.degraded, label: "Generato con IA (" + j.model + "). Controlla prima di usarlo." });
  } catch (e) { fail(res, 502, "assistente non raggiungibile"); }
}, { ws: true });

// ---------------- server ----------------
async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const p = (url.pathname.replace(/^\/xcloud\/api/, "").replace(/\/+$/, "")) || "/";
  const ip = ipOf(req);
  if (limited("ip:" + ip, 600)) return fail(res, 429, "troppe richieste");
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const mm = p.match(r.re); if (!mm) continue;
    const args = mm.slice(1);
    if (r.pub) return r.fn(req, res, null, { args }, url);
    if (req.method !== "GET" && !originOk(req)) return fail(res, 403, "origine non ammessa");
    const who = await identify(req);
    if (!who) return fail(res, 401, "accedi con il wallet Solana o con X");
    touchUser(who);
    const ctx = { args };
    if (r.ws) {
      ctx.ws = args[0];
      ctx.mem = member(ctx.ws, who.id);
      if (!ctx.mem) return fail(res, 404, "workspace non trovato");
    }
    return r.fn(req, res, who, ctx, url);
  }
  fail(res, 404, "non trovato");
}
const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => { log("errore", e.code || "", e.message); if (!res.headersSent) fail(res, e.code === 413 ? 413 : e.code === 400 ? 400 : 500, e.code === 413 || e.code === 400 ? e.message : "errore interno"); else res.end(); });
});
server.headersTimeout = 15_000; server.requestTimeout = 120_000;
server.listen(PORT, HOST, () => log(`in ascolto su ${HOST}:${PORT}` + (TEST_AUTH ? " (MODALITÀ TEST)" : "")));
export { server, db, cronTick };
