// Test API end-to-end (Node, stessa crittografia del browser). Uso:
//   node tests/api-test.mjs <base> [cookieA] [cookieB]   (in locale con XCLOUD_TEST_AUTH=1 usa intestazioni x-test-user)
import * as K from "../shared/crypto-core.mjs";
import * as E from "../shared/engine.mjs";
const BASE = process.argv[2] || "http://127.0.0.1:8940/xcloud/api";
const AUTH = { A: process.argv[3] || null, B: process.argv[4] || null };
const ORIGIN = process.env.ORIGIN || "https://x-zdos.it";
let fails = 0; const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
async function call(who, method, path, body, raw) {
  const headers = { Origin: ORIGIN };
  if (AUTH[who]) headers.Cookie = AUTH[who]; else if (who) headers["x-test-user"] = who === "A" ? "sol:TestA111111111111111111111111111111111111" : "x:999000111";
  if (body !== undefined && !raw) headers["Content-Type"] = "application/json";
  const r = await fetch(BASE + path, { method, headers, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, ...j };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function run() {
  const meA = await call("A", "GET", "/me"); ok(meA.ok, "me A " + meA.user?.id);
  // portachiavi con passphrase
  const pair = await K.genEcdh(true), master = await K.genAesKey(true), mraw = await K.exportRaw(master);
  const salt = K.randomBytes(16), kek = await K.kekFromPass("test-passphrase-123", salt, 1000);
  const keyring = { v: 1, pub: await K.exportJwk(pair.publicKey), encPriv: await K.encJSON(master, await K.exportJwk(pair.privateKey), "xcloud-priv"), wraps: { pass: { salt: K.b64u.enc(salt), iter: 1000, ...(await K.encBytes(kek, mraw, "xcloud-master")) } } };
  ok((await call("A", "PUT", "/me/keyring", { keyring })).ok, "keyring A");
  // workspace
  const Kw = await K.genAesKey(true), raw = await K.exportRaw(Kw), wp = await K.genEcdh(true);
  const ws = await call("A", "POST", "/ws", { nameEnc: await K.encJSON(Kw, { name: "TEST xCLOUD (da eliminare)" }, "xcloud-name"), wpub: await K.exportJwk(wp.publicKey), encPriv: await K.encJSON(Kw, await K.exportJwk(wp.privateKey), "xcloud-wpriv"), wrapped: await K.seal(keyring.pub, raw) });
  ok(ws.ok, "workspace creato " + ws.id); const W = ws.id;
  // il server rifiuta testo in chiaro
  const plain = await call("A", "POST", `/ws/${W}/ops`, { ops: [{ cid: "c" + K.randomId(10), body: { title: "in chiaro" } }] });
  ok(plain.status === 400, "server rifiuta operazioni non cifrate");
  // operazioni cifrate
  const SECRET = "Segreto-" + K.randomId(6);
  const tid = "t_" + K.randomId(9);
  const op1 = { id: "op1", ts: Date.now(), a: meA.user.id, ch: [{ e: "task", id: tid, set: { title: SECRET, status: "todo", priority: "high" } }] };
  const r1 = await call("A", "POST", `/ws/${W}/ops`, { ops: [{ cid: "c" + K.randomId(10), body: await K.encJSON(Kw, op1, W) }] });
  ok(r1.ok && r1.results[0].seq === 1, "op cifrata accettata seq 1");
  const pulled = await call("A", "GET", `/ws/${W}/ops?since=0`);
  ok(!JSON.stringify(pulled).includes(SECRET), "il server restituisce solo testo cifrato (nessun titolo in chiaro)");
  ok((await K.decJSON(Kw, pulled.ops[0].body, W)).ch[0].set.title === SECRET, "decifrato nel client");
  // catena di hash
  let prev = "genesis", chainOk = true;
  for (const o of pulled.ops) { const h = await K.chainHash(prev, o.seq, o.author, await K.sha256hex(JSON.stringify(o.body))); if (h !== o.hash || o.prev !== prev) chainOk = false; prev = o.hash; }
  ok(chainOk, "catena di hash verificata nel client");
  // automazione webhook
  const a1 = await call("A", "POST", `/ws/${W}/automations`, { def: { name: "Test webhook", trigger: { type: "webhook" }, conditions: [{ field: "payload.type", op: "eq", value: "ordine" }], actions: [{ type: "create_task", title: "Ordine {{payload.n}}", priority: "urgent" }, { type: "notify", text: "Arrivato ordine {{payload.n}}" }, { type: "solana_pay", wallet: "A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ", amount: "1.5", token: "USDC", label: "Test" }, { type: "x_draft", text: "Test bozza {{payload.n}}" }, { type: "webhook", url: "https://postman-echo.com/post" }] } });
  ok(a1.ok && a1.automation.hook, "automazione webhook creata");
  const hookPath = new URL(a1.automation.hook).pathname.replace(/^\/xcloud\/api/, "");
  const hk = await fetch(BASE + hookPath, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "ordine", n: 42 }) }).then((r) => r.json());
  ok(hk.ok, "webhook in ingresso eseguito (" + hk.steps + " passi)");
  const hk2 = await fetch(BASE + hookPath, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "altro" }) }).then((r) => r.json());
  const runs = await call("A", "GET", `/ws/${W}/automations/${a1.automation.id}/runs`);
  ok(runs.runs.length === 2 && runs.runs[1].steps.length === 5 && runs.runs[0].steps[0].type === "conditions", "registro esecuzioni: 5 azioni, poi condizione non soddisfatta");
  console.log("     ", JSON.stringify(runs.runs[1].steps));
  // automazione pianificata (ogni minuto)
  const a2 = await call("A", "POST", `/ws/${W}/automations`, { def: { name: "Test cron", trigger: { type: "cron", cron: "* * * * *" }, conditions: [], actions: [{ type: "create_task", title: "Da cron {{today}}" }] } });
  ok(a2.ok, "automazione pianificata creata");
  // modulo pubblico
  const f = await call("A", "POST", `/ws/${W}/forms`, { def: { title: "Richiesta preventivo TEST", fields: [{ name: "nome", label: "Nome", type: "text", required: true }, { name: "email", label: "Email", type: "email", required: true }] } });
  ok(f.ok, "modulo creato");
  const pubGet = await call(null, "GET", `/f/${f.form.id}`); ok(pubGet.ok && pubGet.form.fields.length === 2, "modulo pubblico leggibile");
  const bad = await call(null, "POST", `/f/${f.form.id}`, { fields: { nome: "Mario" } }); ok(bad.status === 400, "validazione modulo (email obbligatoria)");
  const FORMSECRET = "Cliente-" + K.randomId(5);
  const sub = await call(null, "POST", `/f/${f.form.id}`, { fields: { nome: FORMSECRET, email: "test@example.com" } }); ok(sub.ok, "invio modulo pubblico");
  // stato membro B / inviti
  const meB = await call("B", "GET", "/me"); ok(meB.ok, "me B " + meB.user?.id);
  const pairB = await K.genEcdh(true), mB = await K.genAesKey(true);
  await call("B", "PUT", "/me/keyring", { keyring: { v: 1, pub: await K.exportJwk(pairB.publicKey), encPriv: await K.encJSON(mB, await K.exportJwk(pairB.privateKey), "xcloud-priv"), wraps: { pass: { salt: "x", iter: 1, iv: "x", ct: "x" } } } });
  const look = await call("A", "GET", "/users/lookup?q=" + encodeURIComponent(meB.user.id)); ok(look.ok, "lookup utente B");
  ok((await call("A", "POST", `/ws/${W}/members`, { uid: meB.user.id, role: "member", wrapped: await K.seal(look.pub, raw) })).ok, "B invitato (chiave sigillata per B)");
  const wsB = await call("B", "GET", "/ws"); const mine = wsB.workspaces.find((x) => x.id === W);
  const kB = await K.importAesRaw(await K.unseal(pairB.privateKey, mine.wrapped));
  ok((await K.decJSON(kB, mine.nameEnc, "xcloud-name")).name.startsWith("TEST"), "B apre la chiave del workspace");
  ok((await call("B", "POST", `/ws/${W}/automations`, { def: { name: "x", trigger: { type: "webhook" }, conditions: [], actions: [{ type: "notify", text: "x" }] } })).status === 403, "membro non admin non crea automazioni");
  ok((await call("B", "DELETE", `/ws/${W}`)).status === 403, "membro non elimina il workspace");
  // allegato cifrato
  const blob = K.randomBytes(5000);
  const up = await call("A", "POST", `/ws/${W}/blobs`, blob, true); ok(up.ok, "allegato caricato");
  // attesa cron
  console.log("      attendo il cron (fino a 75 s)…");
  let cronRuns = [];
  for (let i = 0; i < 16 && !cronRuns.length; i++) { await sleep(5000); cronRuns = (await call("A", "GET", `/ws/${W}/automations/${a2.automation.id}/runs`)).runs; }
  ok(cronRuns.length >= 1 && cronRuns[0].ok, "automazione pianificata eseguita dal server");
  // tutte le op sigillate si aprono con la privata del workspace
  const all = await call("A", "GET", `/ws/${W}/ops?since=0`);
  const wpriv = await K.importPrivJwk(await K.decJSON(Kw, (await call("A", "GET", "/ws")).workspaces.find((x) => x.id === W).encPriv, "xcloud-wpriv"));
  const plainOps = [];
  for (const o of all.ops) plainOps.push(o.kind === "s" ? await K.unsealJSON(wpriv, o.body) : await K.decJSON(Kw, o.body, W));
  const titles = plainOps.flatMap((o) => o.ch).filter((c) => c.e === "task").map((c) => c.set.title);
  ok(titles.includes("Ordine 42"), "task creato dal webhook (cifrato) leggibile solo dal client");
  ok(titles.some((t) => t.includes(FORMSECRET)), "task creato dal modulo leggibile dal client");
  ok(titles.some((t) => t.startsWith("Da cron")), "task creato dal cron leggibile dal client");
  ok(!JSON.stringify(all).includes(FORMSECRET) && !JSON.stringify(all).includes("Ordine 42"), "nel server nessun dato del modulo o del webhook in chiaro");
  const notifs = plainOps.flatMap((o) => o.ch).filter((c) => c.e === "notif").map((c) => c.set);
  ok(notifs.some((n) => n.kind === "pay" && n.link.startsWith("solana:A4JY")), "richiesta Solana Pay generata");
  ok(notifs.some((n) => n.kind === "x" && n.link.startsWith("https://x.com/intent/post?text=")), "bozza X come link intent");
  // audit
  const day = E.romeDay();
  const au = await call("A", "GET", `/ws/${W}/audit?day=${day}`);
  ok(au.root === await K.merkleRoot(all.ops.filter((o) => E.romeDay(new Date(o.ts)) === day).map((o) => o.hash)), "radice di Merkle del giorno ricalcolata nel client: " + String(au.root).slice(0, 16));
  return { W, A: meA.user.id };
}
export async function cleanup(W) {
  const d = await call("A", "DELETE", `/ws/${W}`); ok(d.ok, "workspace di test eliminato");
  const g = await call("A", "GET", `/ws/${W}/ops?since=0`); ok(g.status === 404, "dati del workspace non più presenti");
}
if (import.meta.url === "file://" + process.argv[1]) {
  const r = await run();
  if (!process.env.KEEP) await cleanup(r.W);
  console.log(fails ? `\n${fails} FAIL` : "\nTUTTO OK");
  process.exit(fails ? 1 : 0);
}
