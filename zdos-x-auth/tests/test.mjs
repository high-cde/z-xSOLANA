// Test end-to-end con X e zdos-firma simulati (nessuna chiamata reale a X). node tests/test.mjs
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "xauth-"));
const CID = "test-client-id", CSEC = "test-secret-" + crypto.randomBytes(6).toString("hex");
const REDIR = "https://x-zdos.it/auth/x/callback";
fs.writeFileSync(path.join(tmp, "oauth.json"), JSON.stringify({ client_id: CID, client_secret: CSEC, redirect_uri: REDIR }));
fs.writeFileSync(path.join(tmp, "session.secret"), crypto.randomBytes(48));

// --- X simulato ---
let expectChallenge = null, revoked = 0, tokenCalls = 0, meMode = "ok", lastBasicOk = false;
const mockX = http.createServer((req, res) => {
  let b = ""; req.on("data", (c) => b += c); req.on("end", () => {
    const j = (c, o) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.url === "/token") {
      tokenCalls++;
      const p = new URLSearchParams(b);
      lastBasicOk = req.headers.authorization === "Basic " + Buffer.from(CID + ":" + CSEC).toString("base64");
      const chal = crypto.createHash("sha256").update(p.get("code_verifier") || "").digest("base64url");
      if (!lastBasicOk || p.get("grant_type") !== "authorization_code" || p.get("redirect_uri") !== REDIR || chal !== expectChallenge || p.get("code") !== "goodcode1234") return j(400, { error: "invalid_request" });
      return j(200, { token_type: "bearer", access_token: "AT-" + crypto.randomBytes(8).toString("hex"), scope: "users.read tweet.read" });
    }
    if (req.url.startsWith("/me")) {
      if (!/^Bearer AT-/.test(req.headers.authorization || "") || meMode === "fail") return j(401, { title: "Unauthorized" });
      return j(200, { data: { id: "1234567890", username: "demo_user", name: "Demo User", profile_image_url: "https://pbs.twimg.com/profile_images/1/a_normal.jpg" } });
    }
    if (req.url === "/revoke") { revoked++; return j(200, { revoked: true }); }
    j(404, {});
  });
});
// --- firma simulata ---
const WALLET = "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ", WALLET2 = "5qke6mW7k3uEw4Bk67xSyGAk5zDgsLnpLK8P8J3V7dww";
const mockFirma = http.createServer((req, res) => {
  const t = (req.headers.authorization || "").replace("Bearer ", "");
  const addr = t === "walletA" ? WALLET : t === "walletB" ? WALLET2 : null;
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(addr ? { ok: true, autenticato: true, address: addr } : { ok: true, autenticato: false }));
});
const listen = (s) => new Promise((r) => s.listen(0, "127.0.0.1", () => r(s.address().port)));
const xp = await listen(mockX), fp = await listen(mockFirma);
const PORT = 18930;
const logs = [];
const child = spawn(process.execPath, [path.join(here, "..", "server", "server.mjs")], {
  env: { ...process.env, PORT: String(PORT), STATE_DIRECTORY: tmp, XAUTH_CONF: path.join(tmp, "oauth.json"), XAUTH_SESSION_SECRET_FILE: path.join(tmp, "session.secret"),
    XAUTH_WEB: path.join(here, "..", "web"), XAUTH_FIRMA_URL: "http://127.0.0.1:" + fp,
    X_TOKEN_URL: `http://127.0.0.1:${xp}/token`, X_ME_URL: `http://127.0.0.1:${xp}/me`, X_REVOKE_URL: `http://127.0.0.1:${xp}/revoke` },
});
child.stdout.on("data", (d) => logs.push(String(d))); child.stderr.on("data", (d) => logs.push(String(d)));
await new Promise((r) => setTimeout(r, 700));

const base = "http://127.0.0.1:" + PORT;
const get = (p, h = {}) => fetch(base + p, { redirect: "manual", headers: h });
const setCookies = (r) => r.headers.getSetCookie();
const cookieVal = (r, name) => { const c = setCookies(r).find((x) => x.startsWith(name + "=")); return c ? c.split(";")[0] : null; };
let n = 0; const ok = (m) => console.log("ok " + ++n + " " + m);

async function startLogin(path = "/login", cookies = "") {
  const r = await get(path, cookies ? { cookie: cookies } : {});
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get("location"));
  return { r, loc, flow: cookieVal(r, "zdos_x_flow") };
}

try {
  // 1. redirect verso X
  const { r: r1, loc, flow } = await startLogin();
  assert.equal(loc.origin + loc.pathname, "https://x.com/i/oauth2/authorize");
  const q = loc.searchParams;
  assert.equal(q.get("response_type"), "code"); assert.equal(q.get("client_id"), CID); assert.equal(q.get("redirect_uri"), REDIR);
  assert.equal(q.get("scope"), "users.read tweet.read"); assert.equal(q.get("code_challenge_method"), "S256");
  assert.match(q.get("code_challenge"), /^[A-Za-z0-9_-]{43}$/); assert.ok(q.get("state").length >= 30);
  assert.ok(!/offline|write|dm\./.test(q.get("scope")));
  assert.ok(!loc.href.includes(CSEC));
  const fc = setCookies(r1).find((x) => x.startsWith("zdos_x_flow="));
  assert.match(fc, /HttpOnly/); assert.match(fc, /SameSite=Lax/); assert.match(fc, /Secure/);
  ok("login → x.com/i/oauth2/authorize con client_id, redirect_uri, scope minimi, PKCE S256, state; cookie di flusso HttpOnly/Secure/Lax");

  // 2. callback: errori
  let r = await get("/callback?code=goodcode1234&state=nope", { cookie: flow }); assert.equal(r.headers.get("location"), "/auth/x/?e=state");
  r = await get("/callback"); assert.equal(r.headers.get("location"), "/auth/x/?e=state");
  r = await get(`/callback?code=goodcode1234&state=${q.get("state")}`); assert.equal(r.headers.get("location"), "/auth/x/?e=state"); // senza cookie del browser: login CSRF
  ok("callback senza state / state sconosciuto / senza cookie del browser → rifiutata");
  // il flusso con cookie mancante è stato consumato: nuovo flusso
  let L = await startLogin();
  r = await get(`/callback?error=access_denied&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow }); assert.equal(r.headers.get("location"), "/auth/x/?e=negato");
  r = await get(`/callback?code=goodcode1234&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow }); assert.equal(r.headers.get("location"), "/auth/x/?e=state");
  ok("access_denied → messaggio dedicato, nessuna sessione; state monouso (replay rifiutato)");
  L = await startLogin(); expectChallenge = L.loc.searchParams.get("code_challenge");
  r = await get(`/callback?code=BADCODE12345&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow });
  assert.equal(r.headers.get("location"), "/auth/x/?e=scambio"); assert.ok(!cookieVal(r, "zdos_x"));
  ok("scambio token fallito (X risponde 400) → e=scambio, nessuna sessione");

  // 3. login riuscito (X simulato)
  L = await startLogin("/login?next=" + encodeURIComponent("https://zdesk.x-zdos.it/?tab=pro")); expectChallenge = L.loc.searchParams.get("code_challenge");
  r = await get(`/callback?code=goodcode1234&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow });
  assert.equal(r.status, 302); assert.equal(r.headers.get("location"), "https://zdesk.x-zdos.it/?tab=pro");
  assert.ok(lastBasicOk, "client confidenziale: Basic auth corretta"); assert.equal(revoked, 1, "token revocato");
  const sc = setCookies(r).find((x) => x.startsWith("zdos_x="));
  assert.match(sc, /Domain=\.x-zdos\.it/); assert.match(sc, /HttpOnly/); assert.match(sc, /Secure/); assert.match(sc, /SameSite=Lax/); assert.match(sc, /Max-Age=604800/);
  const sess = sc.split(";")[0];
  ok("callback valido: PKCE verificato dal mock, Basic auth, token revocato, cookie .x-zdos.it HttpOnly/Secure/Lax, ritorno a zdesk");
  r = await get("/me", { cookie: sess, origin: "https://zdesk.x-zdos.it" });
  let me = await r.json(); assert.equal(me.autenticato, true); assert.equal(me.username, "demo_user"); assert.equal(me.id, "1234567890"); assert.ok(me.avatar); assert.equal(me.wallet, null);
  assert.equal(r.headers.get("access-control-allow-origin"), "https://zdesk.x-zdos.it"); assert.equal(r.headers.get("access-control-allow-credentials"), "true");
  r = await get("/me", { cookie: sess, origin: "https://evil.example" }); assert.equal(r.headers.get("access-control-allow-origin"), null);
  r = await get("/me", { cookie: "zdos_x=forged.sig" }); assert.equal((await r.json()).autenticato, false);
  r = await get("/internal/whoami", { cookie: sess }); assert.equal((await r.json()).username, "demo_user");
  ok("/me e /internal/whoami restituiscono l'identità; CORS solo per x-zdos.it e sottodomini; cookie falso rifiutato");

  // 4. collegamento wallet
  r = await get("/link"); assert.equal(r.headers.get("location"), "/auth/x/?e=serve_wallet");
  L = await startLogin("/link", "zdos_firma=walletA"); expectChallenge = L.loc.searchParams.get("code_challenge");
  r = await get(`/callback?code=goodcode1234&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow }); // senza firma al ritorno
  assert.equal(r.headers.get("location"), "/auth/x/?e=wallet");
  L = await startLogin("/link", "zdos_firma=walletA"); expectChallenge = L.loc.searchParams.get("code_challenge");
  r = await get(`/callback?code=goodcode1234&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow + "; zdos_firma=walletB" }); // wallet diverso
  assert.equal(r.headers.get("location"), "/auth/x/?e=wallet");
  L = await startLogin("/link", "zdos_firma=walletA"); expectChallenge = L.loc.searchParams.get("code_challenge");
  r = await get(`/callback?code=goodcode1234&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow + "; zdos_firma=walletA" });
  assert.equal(r.headers.get("location"), "/auth/x/");
  const sess2 = cookieVal(r, "zdos_x");
  me = await (await get("/me", { cookie: sess2 })).json(); assert.equal(me.wallet, WALLET);
  r = await get("/internal/by-wallet?address=" + WALLET); assert.deepEqual(await r.json(), { ok: true, collegato: true, id: "1234567890", username: "demo_user" });
  ok("collegamento wallet: serve firma wallet all'inizio E al ritorno (stesso wallet) più X; senza o con wallet diverso → rifiutato");
  // unlink richiede origin ammessa
  r = await fetch(base + "/unlink", { method: "POST", headers: { cookie: sess2 } }); assert.equal(r.status, 403);
  r = await fetch(base + "/unlink", { method: "POST", headers: { cookie: sess2, origin: "https://x-zdos.it" } }); assert.equal(r.status, 200);
  assert.equal((await (await get("/internal/by-wallet?address=" + WALLET)).json()).collegato, false);
  ok("scollegamento wallet solo con origine ammessa (CSRF) e sessione X");

  // 5. logout
  r = await fetch(base + "/logout", { method: "POST", headers: { cookie: sess2 } }); assert.equal(r.status, 403);
  r = await fetch(base + "/logout", { method: "POST", headers: { cookie: sess2, origin: "https://x-zdos.it" } }); assert.equal(r.status, 200);
  assert.match(r.headers.getSetCookie()[0], /Max-Age=0/);
  assert.equal((await (await get("/me", { cookie: sess2 })).json()).autenticato, false);
  ok("logout: cookie azzerato e sessione revocata lato server");

  // 6. next sicuro
  for (const bad of ["https://evil.example/", "//evil.example", "https://x-zdos.it.evil.example/", "javascript:alert(1)", "https://user:p@x-zdos.it/", "/\\evil.example"]) {
    const l = await startLogin("/login?next=" + encodeURIComponent(bad)); expectChallenge = l.loc.searchParams.get("code_challenge");
    const rr = await get(`/callback?code=goodcode1234&state=${l.loc.searchParams.get("state")}`, { cookie: l.flow });
    assert.equal(rr.headers.get("location"), "/auth/x/", "next respinto: " + bad);
  }
  ok("parametro next: open redirect respinto (host esterni, //, schema javascript, credenziali, backslash)");

  // 7. /me di X in errore
  meMode = "fail"; L = await startLogin(); expectChallenge = L.loc.searchParams.get("code_challenge");
  r = await get(`/callback?code=goodcode1234&state=${L.loc.searchParams.get("state")}`, { cookie: L.flow });
  assert.equal(r.headers.get("location"), "/auth/x/?e=scambio"); assert.ok(!cookieVal(r, "zdos_x")); assert.ok(revoked >= 3); meMode = "ok";
  ok("/2/users/me in errore → nessuna sessione, token revocato comunque");

  // 8. niente segreti su disco né nei log
  const dump = fs.readdirSync(tmp).filter((f) => /users|sessions/.test(f)).map((f) => fs.readFileSync(path.join(tmp, f), "utf8")).join("") + logs.join("");
  assert.ok(!dump.includes(CSEC) && !dump.includes("AT-")); ok("segreto client e token di accesso assenti da archivi e log");
  r = await get("/"); assert.equal(r.status, 200); assert.match(await r.text(), /Accedi con X/);
  r = await get("/health"); assert.equal(r.status, 200);
  ok("pagina account e health rispondono");
  console.log("TUTTI I TEST OK (" + n + ")");
} catch (e) { console.error("FALLITO:", e); process.exitCode = 1; }
finally { child.kill(); mockX.close(); mockFirma.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
