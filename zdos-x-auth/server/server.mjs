// zdos-x-auth — "Accedi con X" per i siti ZDOS (OAuth 2.0 Authorization Code + PKCE S256, client confidenziale).
// Scope minimi: users.read tweet.read. Nessun post, nessun DM, nessun refresh token.
// Il token di accesso serve una sola volta per GET /2/users/me, poi viene revocato e scartato.
// Persistiamo solo: id X, username, nome, avatar, date di accesso e (se l'utente lo chiede) il legame con un wallet.
// Non è un servizio di X Corp né affiliato a X Corp. © 2026 ZDOS1.3
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8930);
const HOST = "127.0.0.1";
const STATE_DIR = process.env.STATE_DIRECTORY || "/var/lib/zdos-x-auth";
const CONF_FILE = process.env.XAUTH_CONF || "/etc/zdos-x/oauth.json";
const SECRET_FILE = process.env.XAUTH_SESSION_SECRET_FILE || "/etc/zdos-x/session.secret";
const WEB_DIR = process.env.XAUTH_WEB || path.join(__dir, "..", "web");
const FIRMA_URL = process.env.XAUTH_FIRMA_URL || "http://127.0.0.1:8905";
const AUTH_URL = process.env.X_AUTH_URL || "https://x.com/i/oauth2/authorize";
const TOKEN_URL = process.env.X_TOKEN_URL || "https://api.x.com/2/oauth2/token";
const REVOKE_URL = process.env.X_REVOKE_URL || "https://api.x.com/2/oauth2/revoke";
const ME_URL = process.env.X_ME_URL || "https://api.x.com/2/users/me";
const SCOPES = "users.read tweet.read";
const BASE_HOST = process.env.XAUTH_BASE_HOST || "x-zdos.it";           // dominio del cookie di sessione
const COOKIE_DOMAIN = process.env.XAUTH_COOKIE_DOMAIN === "" ? "" : (process.env.XAUTH_COOKIE_DOMAIN || "." + BASE_HOST);
const SECURE = process.env.XAUTH_INSECURE_COOKIES === "1" ? "" : "; Secure";
const FLOW_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_S = 7 * 24 * 3600;
const SESS_COOKIE = "zdos_x", FLOW_COOKIE = "zdos_x_flow";
const AVATAR_OK = /^https:\/\/(pbs|abs)\.twimg\.com\//i;
const DEFAULT_NEXT = "/auth/x/";

// ---------- configurazione (mai stampata) ----------
let CONF, SESSION_SECRET;
try {
  CONF = JSON.parse(fs.readFileSync(CONF_FILE, "utf8"));
  if (!CONF.client_id || !CONF.client_secret || !CONF.redirect_uri) throw new Error("campi mancanti");
  SESSION_SECRET = fs.readFileSync(SECRET_FILE);
  if (SESSION_SECRET.length < 32) throw new Error("segreto di sessione troppo corto");
} catch (e) { console.error("[x-auth] configurazione non leggibile:", e.message); process.exit(1); }

// ---------- utilità ----------
const nowMs = () => Date.now();
const b64u = (b) => Buffer.from(b).toString("base64url");
const sha256 = (s) => crypto.createHash("sha256").update(s).digest();
const hmac = (s) => b64u(crypto.createHmac("sha256", SESSION_SECRET).update(s).digest());
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const iso = (ms) => new Date(ms).toISOString();
function parseCookies(req) { const o = {}; String(req.headers.cookie || "").split(/;\s*/).forEach((p) => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); }); return o; }
function clientIp(req) { return req.headers["x-real-ip"] || req.socket.remoteAddress || "?"; }
const ORIGIN_RE = new RegExp("^https://([a-z0-9-]+\\.)?" + BASE_HOST.replace(/\./g, "\\.") + "$");
const originAllowed = (o) => typeof o === "string" && (ORIGIN_RE.test(o) || (process.env.XAUTH_TEST_ORIGIN && o === process.env.XAUTH_TEST_ORIGIN));

// destinazione dopo il login: percorso relativo oppure https su x-zdos.it e sottodomini
export function safeNext(n) {
  if (typeof n !== "string" || !n || n.length > 300 || /[\u0000-\u001f\\]/.test(n)) return DEFAULT_NEXT;
  if (n.startsWith("/") && !n.startsWith("//")) return n;
  try { const u = new URL(n); if (u.protocol === "https:" && !u.username && !u.password && originAllowed(u.origin)) return u.href; } catch {}
  return DEFAULT_NEXT;
}

// ---------- rate limit ----------
const buckets = new Map();
function limited(ip, key, max, win = 60_000) {
  const k = key + "|" + ip, t = nowMs(); let b = buckets.get(k);
  if (!b || b.reset < t) { b = { n: 0, reset: t + win }; buckets.set(k, b); }
  return ++b.n > max;
}
setInterval(() => { const t = nowMs(); for (const [k, v] of buckets) if (v.reset < t) buckets.delete(k); }, 60_000).unref();

// ---------- archivio (id, username, nome, avatar, date; legame wallet) ----------
const DB_FILE = path.join(STATE_DIR, "users.json");
const SESS_FILE = path.join(STATE_DIR, "sessions.json");
function load(f, d) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } }
function save(f, o) { try { const t = f + ".tmp"; fs.writeFileSync(t, JSON.stringify(o), { mode: 0o600 }); fs.renameSync(t, f); } catch (e) { console.error("[x-auth] salvataggio non riuscito:", e.message); } }
const db = load(DB_FILE, { users: {}, wallets: {} });
const sessions = load(SESS_FILE, {});           // sha256(sid) -> {xid, iat, exp}
const flows = new Map();                         // state -> {verifier, next, link, exp}
const gc = () => { const t = nowMs(); let ch = false; for (const [k, v] of flows) if (v.exp < t) flows.delete(k); for (const k of Object.keys(sessions)) if (sessions[k].exp * 1000 < t) { delete sessions[k]; ch = true; } if (ch) save(SESS_FILE, sessions); };
setInterval(gc, 60_000).unref(); gc();

function newSession(xid) {
  const sid = b64u(crypto.randomBytes(32));
  const iat = Math.floor(nowMs() / 1000);
  sessions[b64u(sha256(sid))] = { xid, iat, exp: iat + SESSION_TTL_S };
  save(SESS_FILE, sessions);
  return sid + "." + hmac(sid);
}
function sessionFromValue(v) {
  const [sid, mac] = String(v || "").split(".");
  if (!sid || !mac || !safeEq(hmac(sid), mac)) return null;
  const s = sessions[b64u(sha256(sid))];
  if (!s || s.exp * 1000 < nowMs() || !db.users[s.xid]) return null;
  return { key: b64u(sha256(sid)), ...s };
}
const sessionFrom = (req) => sessionFromValue(req.headers["x-zdos-x-session"] || parseCookies(req)[SESS_COOKIE]);
function dropSession(s) { if (s) { delete sessions[s.key]; save(SESS_FILE, sessions); } }

function publicUser(xid, s) {
  const u = db.users[xid];
  return { id: xid, username: u.username, name: u.name, avatar: u.avatar || null, loggedInAt: iso(s.iat * 1000), wallet: u.wallet || null };
}

// ---------- sessione wallet (zdos-firma) ----------
async function firmaWallet(req) {
  const tok = parseCookies(req).zdos_firma;
  if (!tok) return null;
  try {
    const r = await fetch(FIRMA_URL + "/api/firma/session", { headers: { Authorization: "Bearer " + tok, "x-forwarded-host": BASE_HOST }, signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    return j && j.autenticato && j.address ? j.address : null;
  } catch { return null; }
}

// ---------- HTTP ----------
const SEC_HEADERS = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "Cache-Control": "no-store" };
function cors(req) {
  const o = req.headers.origin;
  return originAllowed(o) ? { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Credentials": "true", Vary: "Origin" } : { Vary: "Origin" };
}
function send(res, code, obj, extra = {}) {
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", ...SEC_HEADERS, ...extra });
  res.end(JSON.stringify(obj));
}
function redirect(res, loc, cookies = []) {
  const h = { Location: loc, ...SEC_HEADERS };
  if (cookies.length) h["Set-Cookie"] = cookies;
  res.writeHead(302, h); res.end();
}
const cookieStr = (name, val, { maxAge, domain } = {}) =>
  `${name}=${val}; Path=/; Max-Age=${maxAge}; HttpOnly${SECURE}; SameSite=Lax` + (domain ? `; Domain=${domain}` : "");
const clearFlow = () => cookieStr(FLOW_COOKIE, "", { maxAge: 0 });
const errPage = (code) => "/auth/x/?e=" + encodeURIComponent(code);

// ---------- scambio con X ----------
function basicAuth() { return "Basic " + Buffer.from(CONF.client_id + ":" + CONF.client_secret).toString("base64"); }
async function exchangeCode(code, verifier) {
  const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: CONF.redirect_uri, code_verifier: verifier, client_id: CONF.client_id });
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: basicAuth() }, body, signal: AbortSignal.timeout(10_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("token_exchange_" + r.status);
  return j.access_token;
}
async function fetchMe(token) {
  const r = await fetch(ME_URL + "?user.fields=profile_image_url,name,username", { headers: { Authorization: "Bearer " + token }, signal: AbortSignal.timeout(10_000) });
  const j = await r.json().catch(() => ({}));
  const d = j && j.data;
  if (!r.ok || !d || !/^\d{1,20}$/.test(String(d.id)) || typeof d.username !== "string") throw new Error("me_" + r.status);
  return { id: String(d.id), username: String(d.username).slice(0, 30), name: String(d.name || d.username).slice(0, 80), avatar: AVATAR_OK.test(d.profile_image_url || "") ? d.profile_image_url : null };
}
async function revoke(token) {
  try {
    await fetch(REVOKE_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: basicAuth() }, body: new URLSearchParams({ token, token_type_hint: "access_token", client_id: CONF.client_id }), signal: AbortSignal.timeout(5000) });
  } catch {}
}

// ---------- percorsi ----------
function startFlow(req, res, link) {
  const state = b64u(crypto.randomBytes(24));
  const verifier = b64u(crypto.randomBytes(48));
  const challenge = b64u(sha256(verifier));
  const url = new URL(req.url, "http://x");
  flows.set(state, { verifier, next: safeNext(url.searchParams.get("next")), link, exp: nowMs() + FLOW_TTL_MS });
  const q = new URLSearchParams({ response_type: "code", client_id: CONF.client_id, redirect_uri: CONF.redirect_uri, scope: SCOPES, state, code_challenge: challenge, code_challenge_method: "S256" });
  // il cookie lega lo state a questo browser (contro login CSRF)
  redirect(res, AUTH_URL + "?" + q.toString().replace(/\+/g, "%20"), [cookieStr(FLOW_COOKIE, hmac("flow|" + state) , { maxAge: FLOW_TTL_MS / 1000 })]);
}

async function handleCallback(req, res) {
  const url = new URL(req.url, "http://x");
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const flowCookie = parseCookies(req)[FLOW_COOKIE] || "";
  const fail = (c) => redirect(res, errPage(c), [clearFlow()]);
  const flow = flows.get(state);
  if (!state || !flow || flow.exp < nowMs() || !flowCookie || !safeEq(flowCookie, hmac("flow|" + state))) { if (flow) flows.delete(state); return fail("state"); }
  flows.delete(state); // monouso
  if (url.searchParams.get("error")) return fail(url.searchParams.get("error") === "access_denied" ? "negato" : "x_errore");
  if (!/^[A-Za-z0-9._~\-]{8,2048}$/.test(code)) return fail("code");
  // collegamento wallet: serve ancora la firma del wallet, la stessa dell'inizio
  let wallet = null;
  if (flow.link) { wallet = await firmaWallet(req); if (!wallet || wallet !== flow.link) return fail("wallet"); }
  let me, token;
  try { token = await exchangeCode(code, flow.verifier); me = await fetchMe(token); }
  catch (e) { console.error("[x-auth] scambio con X non riuscito:", e.message); return fail("scambio"); }
  finally { if (token) await revoke(token); token = null; }
  const t = iso(nowMs());
  const prev = db.users[me.id] || { first: t };
  db.users[me.id] = { ...prev, username: me.username, name: me.name, avatar: me.avatar, last: t };
  if (wallet) {
    const owner = db.wallets[wallet];
    if (owner && owner !== me.id) { save(DB_FILE, db); return fail("wallet_in_uso"); }
    if (prev.wallet && prev.wallet !== wallet) { save(DB_FILE, db); return fail("x_gia_collegato"); }
    db.users[me.id].wallet = wallet; db.wallets[wallet] = me.id;
  }
  save(DB_FILE, db);
  const cookie = newSession(me.id);
  redirect(res, flow.next, [clearFlow(), cookieStr(SESS_COOKIE, cookie, { maxAge: SESSION_TTL_S, domain: COOKIE_DOMAIN })]);
}

const STATIC = { "/": ["index.html", "text/html; charset=utf-8"], "/account.js": ["account.js", "application/javascript; charset=utf-8"], "/account.css": ["account.css", "text/css; charset=utf-8"] };

async function handle(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname === "/" ? "/" : url.pathname.replace(/\/+$/, "");
  const ip = clientIp(req);

  if (req.method === "OPTIONS") {
    res.writeHead(204, { ...cors(req), "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600" });
    return res.end();
  }
  if (req.method === "GET" && STATIC[p]) {
    const [f, type] = STATIC[p];
    try { const b = fs.readFileSync(path.join(WEB_DIR, f)); res.writeHead(200, { "Content-Type": type, ...SEC_HEADERS, "Cache-Control": "no-cache" }); return res.end(b); }
    catch { return send(res, 404, { ok: false, errore: "non trovato" }); }
  }
  if (req.method === "GET" && p === "/login") {
    if (limited(ip, "login", 20)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra un minuto" });
    return startFlow(req, res, null);
  }
  if (req.method === "GET" && p === "/link") {
    if (limited(ip, "login", 20)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra un minuto" });
    const w = await firmaWallet(req);
    if (!w) return redirect(res, errPage("serve_wallet"));
    return startFlow(req, res, w);
  }
  if (req.method === "GET" && p === "/callback") {
    if (limited(ip, "cb", 30)) return send(res, 429, { ok: false, errore: "troppe richieste, riprova tra un minuto" });
    return handleCallback(req, res);
  }
  if (req.method === "GET" && p === "/me") {
    const s = sessionFrom(req);
    return send(res, 200, s ? { ok: true, autenticato: true, ...publicUser(s.xid, s) } : { ok: true, autenticato: false }, cors(req));
  }
  if (req.method === "POST" && (p === "/logout" || p === "/unlink")) {
    if (!originAllowed(req.headers.origin)) return send(res, 403, { ok: false, errore: "origine non ammessa" });
    const s = sessionFrom(req);
    if (p === "/unlink") {
      if (!s) return send(res, 401, { ok: false, errore: "accedi con X" }, cors(req));
      const u = db.users[s.xid]; if (u.wallet) { delete db.wallets[u.wallet]; delete u.wallet; save(DB_FILE, db); }
      return send(res, 200, { ok: true }, cors(req));
    }
    dropSession(s);
    return send(res, 200, { ok: true }, { ...cors(req), "Set-Cookie": cookieStr(SESS_COOKIE, "", { maxAge: 0, domain: COOKIE_DOMAIN }) });
  }
  // ---- solo interno: nginx risponde 404 a /auth/x/internal/ dal mondo esterno ----
  if (req.method === "GET" && p === "/internal/whoami") {
    const s = sessionFrom(req);
    return send(res, 200, s ? { ok: true, autenticato: true, ...publicUser(s.xid, s) } : { ok: true, autenticato: false });
  }
  if (req.method === "GET" && p === "/internal/by-wallet") {
    const xid = db.wallets[url.searchParams.get("address") || ""];
    return send(res, 200, xid ? { ok: true, collegato: true, id: xid, username: db.users[xid].username } : { ok: true, collegato: false });
  }
  if (p === "/health") return send(res, 200, { ok: true, servizio: "zdos-x-auth", versione: 1 });
  return send(res, 404, { ok: false, errore: "non trovato" });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => { console.error("[x-auth] errore:", e.message); if (!res.headersSent) send(res, 500, { ok: false, errore: "errore interno" }); else res.end(); });
});
server.headersTimeout = 10_000; server.requestTimeout = 20_000;
if (!process.env.XAUTH_NO_LISTEN) server.listen(PORT, HOST, () => console.log(`[x-auth] in ascolto su ${HOST}:${PORT}`));
