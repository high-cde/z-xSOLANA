// xCLOUD by ZDOS — nucleo client: i18n, IndexedDB, API, chiavi, sincronizzazione cifrata local-first.
import * as K from "./crypto-core.js";
import * as E from "./engine.js";
export { K, E };

// ---------------- i18n ----------------
const I18N = { lang: "it", dict: {}, fallback: {} };
export async function initI18n() {
  const saved = localStorage.getItem("xc.lang");
  const nav = (navigator.languages || [navigator.language || "it"]).map((l) => String(l).slice(0, 2).toLowerCase());
  const supported = ["it", "en"];
  I18N.lang = saved && supported.includes(saved) ? saved : (nav.find((l) => supported.includes(l)) || (nav[0] === "it" ? "it" : "en"));
  const load = async (l) => { try { const r = await fetch("i18n/" + l + ".json?v=2"); return await r.json(); } catch { return {}; } };
  I18N.fallback = await load("it");
  I18N.dict = I18N.lang === "it" ? I18N.fallback : await load(I18N.lang);
  document.documentElement.lang = I18N.lang;
  applyI18n(document);
}
export const lang = () => I18N.lang;
export function setLang(l) { localStorage.setItem("xc.lang", l); location.reload(); }
export function t(key, vars) {
  let s = I18N.dict[key] ?? I18N.fallback[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
  return s;
}
export function applyI18n(root) {
  root.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute("aria-label", t(el.dataset.i18nTitle)); });
}

// ---------------- IndexedDB ----------------
let dbp;
function idb() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open("xcloud", 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("kv"); d.createObjectStore("ops", { keyPath: ["ws", "seq"] }); d.createObjectStore("pending", { keyPath: "cid" }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, mode, fn) {
  const d = await idb();
  return new Promise((res, rej) => { const t = d.transaction(store, mode); const s = t.objectStore(store); let out; Promise.resolve(fn(s)).then((v) => { out = v; }); t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
}
const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const kv = {
  get: (k) => tx("kv", "readonly", (s) => req2p(s.get(k))),
  set: (k, v) => tx("kv", "readwrite", (s) => { s.put(v, k); }),
  del: (k) => tx("kv", "readwrite", (s) => { s.delete(k); }),
};
const opsDb = {
  all: (ws) => tx("ops", "readonly", (s) => req2p(s.getAll(IDBKeyRange.bound([ws, 0], [ws, Infinity])))),
  put: (rows) => tx("ops", "readwrite", (s) => { rows.forEach((r) => s.put(r)); }),
  clear: (ws) => tx("ops", "readwrite", (s) => { s.delete(IDBKeyRange.bound([ws, 0], [ws, Infinity])); }),
};
const pendDb = {
  all: () => tx("pending", "readonly", (s) => req2p(s.getAll())),
  put: (r) => tx("pending", "readwrite", (s) => { s.put(r); }),
  del: (cids) => tx("pending", "readwrite", (s) => { cids.forEach((c) => s.delete(c)); }),
};

// ---------------- API ----------------
export const API = "/xcloud/api";
export async function api(method, path, body, opts = {}) {
  const init = { method, credentials: "same-origin", headers: {} };
  if (body instanceof Uint8Array || body instanceof ArrayBuffer) { init.body = body; init.headers["Content-Type"] = "application/octet-stream"; }
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers["Content-Type"] = "application/json"; }
  const r = await fetch(API + path, init);
  if (opts.raw) { if (!r.ok) throw new Error("HTTP " + r.status); return new Uint8Array(await r.arrayBuffer()); }
  const j = await r.json().catch(() => ({ ok: false, errore: "risposta non valida" }));
  if (!r.ok || j.ok === false) { const e = new Error(j.errore || ("HTTP " + r.status)); e.status = r.status; e.data = j; throw e; }
  return j;
}

// ---------------- sessione e chiavi ----------------
export const S = { me: null, keyring: null, priv: null, workspaces: [], ws: null, online: navigator.onLine, listeners: new Set(), automations: [] };
export const emit = (what) => S.listeners.forEach((fn) => { try { fn(what); } catch (e) { console.warn(e); } });

export async function loadMe() {
  const j = await api("GET", "/me");
  S.me = j.user; S.keyring = j.keyring;
  await kv.set("me", { user: j.user, keyring: j.keyring });
  return j;
}
export async function cachedMe() { const c = await kv.get("me"); if (c) { S.me = c.user; S.keyring = c.keyring; } return c; }

// Crea il portachiavi: coppia ECDH, chiave master casuale che cifra la privata; master avvolta da wallet e/o passphrase.
export async function createKeyring({ walletSig, pass }) {
  const pair = await K.genEcdh(true);
  const master = await K.genAesKey(true);
  const masterRaw = await K.exportRaw(master);
  const privJwk = await K.exportJwk(pair.privateKey);
  const keyring = { v: 1, pub: await K.exportJwk(pair.publicKey), encPriv: await K.encJSON(master, privJwk, "xcloud-priv"), wraps: {} };
  if (walletSig) { const salt = K.randomBytes(16); const kek = await K.kekFromSignature(walletSig, salt); keyring.wraps.wallet = { salt: K.b64u.enc(salt), ...(await K.encBytes(kek, masterRaw, "xcloud-master")) }; }
  if (pass) { const salt = K.randomBytes(16); const kek = await K.kekFromPass(pass, salt); keyring.wraps.pass = { salt: K.b64u.enc(salt), iter: K.PBKDF2_ITER, ...(await K.encBytes(kek, masterRaw, "xcloud-master")) }; }
  return { keyring, priv: await K.importPrivJwk(privJwk, false), masterRaw };
}
export async function unlockKeyring(keyring, { walletSig, pass }) {
  let kek, w;
  if (walletSig && keyring.wraps.wallet) { w = keyring.wraps.wallet; kek = await K.kekFromSignature(walletSig, K.b64u.dec(w.salt)); }
  else if (pass && keyring.wraps.pass) { w = keyring.wraps.pass; kek = await K.kekFromPass(pass, K.b64u.dec(w.salt), w.iter); }
  else throw new Error("metodo di sblocco non disponibile");
  let masterRaw;
  try { masterRaw = await K.decBytes(kek, w, "xcloud-master"); } catch { throw new Error(pass ? "passphrase errata" : "firma non valida per questo portachiavi"); }
  const master = await K.importAesRaw(masterRaw, false);
  const privJwk = await K.decJSON(master, keyring.encPriv, "xcloud-priv");
  return { priv: await K.importPrivJwk(privJwk, false), masterRaw };
}
export async function addWrap(keyring, masterRaw, { walletSig, pass }) {
  const k = structuredClone(keyring);
  if (walletSig) { const salt = K.randomBytes(16); const kek = await K.kekFromSignature(walletSig, salt); k.wraps.wallet = { salt: K.b64u.enc(salt), ...(await K.encBytes(kek, masterRaw, "xcloud-master")) }; }
  if (pass) { const salt = K.randomBytes(16); const kek = await K.kekFromPass(pass, salt); k.wraps.pass = { salt: K.b64u.enc(salt), iter: K.PBKDF2_ITER, ...(await K.encBytes(kek, masterRaw, "xcloud-master")) }; }
  return k;
}
export async function rememberDevice(priv) { await kv.set("priv:" + S.me.id, priv); }
export async function rememberedPriv() { return S.me ? kv.get("priv:" + S.me.id) : null; }
export async function forgetDevice() { if (S.me) await kv.del("priv:" + S.me.id); const all = await tx("kv", "readonly", (s) => req2p(s.getAllKeys())); for (const k of all) if (String(k).startsWith("wsk:")) await kv.del(k); }

// wallet: firma deterministica per la chiave
export function wallets() { return (window.ZDOSFirma && window.ZDOSFirma.wallets()) || []; }
export async function walletSignKey(address, wallet) {
  const w = wallet || wallets()[0];
  if (!w) throw new Error(t("err.nowallet"));
  const f = w.features;
  let acc = (w.accounts || []).find((a) => a.address === address);
  if (!acc) { const r = await f["standard:connect"].connect(); acc = (r.accounts || w.accounts || []).find((a) => a.address === address) || (r.accounts || [])[0]; }
  if (!acc || acc.address !== address) throw new Error(t("err.wrongwallet"));
  const msg = new TextEncoder().encode(K.walletKeyMessage(address));
  const out = await f["solana:signMessage"].signMessage({ account: acc, message: msg });
  const o = Array.isArray(out) ? out[0] : out;
  return new Uint8Array(o.signature);
}

// ---------------- workspace ----------------
export async function listWorkspaces() {
  try { const j = await api("GET", "/ws"); S.workspaces = j.workspaces; await kv.set("wslist:" + S.me.id, j.workspaces); }
  catch (e) { if (e.status) throw e; S.workspaces = (await kv.get("wslist:" + S.me.id)) || []; }
  return S.workspaces;
}
export async function createWorkspace(name) {
  const Kw = await K.genAesKey(true);
  const raw = await K.exportRaw(Kw);
  const wpair = await K.genEcdh(true);
  const wprivJwk = await K.exportJwk(wpair.privateKey);
  const body = { nameEnc: await K.encJSON(Kw, { name }, "xcloud-name"), wpub: await K.exportJwk(wpair.publicKey), encPriv: await K.encJSON(Kw, wprivJwk, "xcloud-wpriv"), wrapped: await K.seal(S.keyring.pub, raw) };
  const j = await api("POST", "/ws", body);
  await listWorkspaces();
  return j.id;
}
// Chiavi del workspace per epoca: la corrente (da meta.wrapped) più lo storico cifrato con la corrente (meta.hist).
// Dopo una rotazione le operazioni nuove usano la chiave nuova; quelle vecchie restano leggibili ai membri rimasti.
export async function wsKey(w) {
  const ck = "wsk:" + w.id + ":" + (w.epoch || 0);
  let k = await kv.get(ck);
  if (!k) { const raw = await K.unseal(S.priv, w.wrapped); k = await K.importAesRaw(raw, false); await kv.set(ck, k); }
  return k;
}
async function buildKeys(meta) {
  const epoch = meta.epoch || 0;
  const cur = await wsKey(meta);
  const wprivJwk = await K.decJSON(cur, meta.encPriv, "xcloud-wpriv");
  const hist = meta.hist ? await K.decJSON(cur, meta.hist, "xcloud-hist") : { k: [], wp: [] };
  const keys = [], wprivs = [];
  for (let i = 0; i < epoch; i++) { keys[i] = await K.importAesRaw(K.b64u.dec(hist.k[i]), false); wprivs[i] = await K.importPrivJwk(hist.wp[i], false); }
  keys[epoch] = cur; wprivs[epoch] = await K.importPrivJwk(wprivJwk, false);
  return { meta, epoch, key: cur, keys, wprivs, wpriv: wprivs[epoch], wprivJwk, hist };
}
// riallinea l'area di lavoro aperta ai metadati del server (dopo una rotazione fatta da un admin)
export async function refreshWs(ws) {
  await listWorkspaces();
  const meta = S.workspaces.find((w) => w.id === ws.id);
  if (!meta) throw Object.assign(new Error(t("err.removed")), { status: 404 });
  Object.assign(ws, await buildKeys(meta), { role: meta.role, name: await wsName(meta) });
  return ws;
}
export async function wsName(w) { try { return (await K.decJSON(await wsKey(w), w.nameEnc, "xcloud-name")).name; } catch { return "(?)"; } }
export async function renameWorkspace(name) { await api("PUT", "/ws/" + S.ws.id + "/name", { nameEnc: await K.encJSON(S.ws.key, { name }, "xcloud-name") }); S.ws.name = name; }
export async function inviteMember(q, role) {
  const u = await api("GET", "/users/lookup?q=" + encodeURIComponent(q));
  const raw = await K.unseal(S.priv, S.ws.meta.wrapped);
  await api("POST", "/ws/" + S.ws.id + "/members", { uid: u.id, role, wrapped: await K.seal(u.pub, raw) });
  return u;
}

// ---------------- stato local-first ----------------
const ENT = ["project", "task", "doc", "comment", "time", "invoice", "notif", "setting"];
function emptyState() { const o = {}; ENT.forEach((e) => (o[e] = {})); return o; }
export function applyOp(state, op) {
  for (const c of op.ch || []) {
    if (!ENT.includes(c.e) || !c.id) continue;
    const ts = c.ts || op.ts || 0;
    const cur = state[c.e][c.id] || (state[c.e][c.id] = { id: c.id, _t: {} });
    if (c.del) { if ((cur._t._del || 0) <= ts) { cur._del = true; cur._t._del = ts; } continue; }
    for (const [k, v] of Object.entries(c.set || {})) { if (k === "id" || k === "_t") continue; if ((cur._t[k] || 0) <= ts) { cur[k] = v; cur._t[k] = ts; } }
    if (!cur._by) cur._by = op.a;
  }
}
export const live = (map) => Object.values(map).filter((x) => !x._del);

export async function decryptOp(row, ws) {
  const k = row.body.k || 0;
  if (k > ws.epoch) await refreshWs(ws);
  if (row.kind === "s") return K.unsealJSON(ws.wprivs[k], row.body);
  return K.decJSON(ws.keys[k], row.body, ws.id);
}
export async function openWorkspace(meta) {
  const ws = { id: meta.id, ...(await buildKeys(meta)), role: meta.role, name: await wsName(meta), state: emptyState(), seq: 0, headHash: "genesis", chainOk: true, chainErr: null, hashes: [] };
  const rows = (await opsDb.all(meta.id)).sort((a, b) => a.seq - b.seq);
  for (const r of rows) { try { applyOp(ws.state, await decryptOp(r, ws)); } catch (e) { console.warn("op non decifrabile", r.seq); } ws.seq = r.seq; ws.headHash = r.hash; ws.hashes.push({ seq: r.seq, hash: r.hash, ts: r.ts }); }
  for (const p of await pendDb.all()) if (p.ws === meta.id) applyOp(ws.state, p.plain);
  S.ws = ws; localStorage.setItem("xc.ws." + S.me.id, meta.id);
  emit("state");
  sync().catch(() => {});
  loadAutomations().catch(() => {});
  return ws;
}

// Ogni modifica: cifrata nel browser, accodata, applicata subito, poi sincronizzata.
export async function change(chs) {
  const ws = S.ws; const ts = Date.now();
  const op = { id: "op_" + K.randomId(9), ts, a: S.me.id, ch: chs.map((c) => ({ ...c, ts })) };
  const body = await K.encJSON(ws.key, op, ws.id);
  if (ws.epoch > 0) body.k = ws.epoch;
  await pendDb.put({ cid: "c" + K.randomId(12), ws: ws.id, body, plain: op });
  applyOp(ws.state, op);
  emit("state");
  sync().catch(() => {});
  return op;
}
export const put = (e, id, set) => change([{ e, id, set }]);
export const del = (e, id) => change([{ e, id, del: true }]);
export const newId = (p) => p + "_" + K.randomId(9);

let syncing = null;
export function sync() { if (!syncing) syncing = doSync().finally(() => { syncing = null; }); return syncing; }
async function doSync() {
  const ws = S.ws; if (!ws) return;
  if (!navigator.onLine) { S.online = false; emit("sync"); return; }
  try {
    const pend = (await pendDb.all()).filter((p) => p.ws === ws.id);
    for (let i = 0; i < pend.length; i += 100) {
      let batch = pend.slice(i, i + 100);
      try { await api("POST", "/ws/" + ws.id + "/ops", { ops: batch.map((p) => ({ cid: p.cid, body: p.body })) }); }
      catch (e) {
        if (e.status !== 409) throw e;
        // chiave ruotata da un admin mentre eri offline: si prende la chiave nuova e si ricifrano le modifiche in coda
        await refreshWs(ws); await reencryptPending(ws);
        batch = (await pendDb.all()).filter((p) => batch.some((b) => b.cid === p.cid));
        await api("POST", "/ws/" + ws.id + "/ops", { ops: batch.map((p) => ({ cid: p.cid, body: p.body })) });
      }
      await pendDb.del(batch.map((p) => p.cid));
    }
    let more = true;
    while (more) {
      const j = await api("GET", "/ws/" + ws.id + "/ops?since=" + ws.seq);
      const rows = [];
      for (const o of j.ops) {
        // verifica della catena di hash nel browser
        const ctHash = await K.sha256hex(JSON.stringify(o.body));
        const h = await K.chainHash(ws.headHash, o.seq, o.author, ctHash);
        if (o.prev !== ws.headHash || h !== o.hash || ctHash !== o.ct_hash) { ws.chainOk = false; ws.chainErr = "seq " + o.seq; }
        rows.push({ ws: ws.id, seq: o.seq, kind: o.kind, author: o.author, body: o.body, hash: o.hash, ts: o.ts });
        try { applyOp(ws.state, await decryptOp(o, ws)); } catch { console.warn("op non decifrabile", o.seq); }
        ws.seq = o.seq; ws.headHash = o.hash; ws.hashes.push({ seq: o.seq, hash: o.hash, ts: o.ts });
      }
      if (rows.length) await opsDb.put(rows);
      more = j.more;
    }
    // le mie modifiche ancora in coda (arrivate durante la sync) restano applicate
    for (const p of await pendDb.all()) if (p.ws === ws.id) applyOp(ws.state, p.plain);
    S.online = true; S.lastSync = Date.now();
    await flushRuns();
  } catch (e) { S.online = Boolean(e.status) && navigator.onLine; S.syncErr = e.message; }
  S.pending = (await pendDb.all()).filter((p) => p.ws === ws.id).length;
  emit("sync"); emit("state");
}
export async function reencryptPending(ws) {
  for (const p of await pendDb.all()) {
    if (p.ws !== ws.id) continue;
    const body = await K.encJSON(ws.key, p.plain, ws.id);
    if (ws.epoch > 0) body.k = ws.epoch;
    await pendDb.put({ ...p, body });
  }
}
// Rotazione della chiave (Pro/Team). removeUid: rimuove un membro nella stessa operazione. I dati scritti dopo la rotazione
// non sono leggibili con la chiave vecchia; quelli già scritti restano cifrati con la chiave che il membro rimosso già conosceva.
export async function rotateKey(removeUid) {
  const ws = S.ws;
  await sync();
  const j = await api("GET", "/ws/" + ws.id + "/members");
  const rest = j.members.filter((m) => m.uid !== removeUid);
  if (rest.some((m) => !m.pub)) throw new Error(t("err.nopub"));
  const curRaw = await K.unseal(S.priv, ws.meta.wrapped);
  const Kn = await K.genAesKey(true), rawN = await K.exportRaw(Kn), wp = await K.genEcdh(true);
  const hist = { k: [...ws.hist.k, K.b64u.enc(curRaw)], wp: [...ws.hist.wp, ws.wprivJwk] };
  const wraps = {}; for (const m of rest) wraps[m.uid] = await K.seal(m.pub, rawN);
  const epoch = ws.epoch + 1;
  await api("POST", "/ws/" + ws.id + "/rotate", { epoch, remove: removeUid || null, nameEnc: await K.encJSON(Kn, { name: ws.name }, "xcloud-name"), wpub: await K.exportJwk(wp.publicKey), encPriv: await K.encJSON(Kn, await K.exportJwk(wp.privateKey), "xcloud-wpriv"), hist: await K.encJSON(Kn, hist, "xcloud-hist"), wraps });
  await refreshWs(ws); await reencryptPending(ws);
  await change([{ e: "setting", id: "rotation", set: { epoch, at: Date.now(), by: S.me.id, removed: removeUid || "" } }]);
  emit("state");
  return epoch;
}
// Team: registro esportabile. Il server consegna solo testo cifrato; la decifratura e la verifica della catena avvengono qui.
export async function exportAudit() {
  const ws = S.ws;
  await sync();
  const j = await api("GET", "/ws/" + ws.id + "/export");
  let prev = "genesis", chainOk = true; const rows = [];
  for (const o of j.ops) {
    const ct = await K.sha256hex(JSON.stringify(o.body));
    if (o.prev !== prev || (await K.chainHash(prev, o.seq, o.author, ct)) !== o.hash || ct !== o.ct_hash) chainOk = false;
    prev = o.hash;
    let op = null; try { op = await decryptOp(o, ws); } catch {}
    const ch = op ? op.ch || [] : [];
    rows.push({ seq: o.seq, time: new Date(o.ts).toISOString(), author: o.author, hash: o.hash, prev: o.prev, entities: ch.map((c) => ({ entity: c.e, id: c.id, action: c.del ? "delete" : "set", fields: Object.keys(c.set || {}), title: (c.set && (c.set.title || c.set.name)) || "" })), decrypted: !!op });
  }
  return { workspace: ws.id, epoch: j.workspace.epoch, exportedAt: new Date(j.exportedAt).toISOString(), head: j.workspace.head, headHash: j.workspace.headHash, chainOk: chainOk && prev === j.workspace.headHash, anchors: j.anchors, rows };
}
export async function planInfo() { return api("GET", "/ws/" + S.ws.id + "/plan"); }
export async function pendingCount() { return S.ws ? (await pendDb.all()).filter((p) => p.ws === S.ws.id).length : 0; }
window.addEventListener("online", () => { S.online = true; sync(); });
window.addEventListener("offline", () => { S.online = false; emit("sync"); });
setInterval(() => { if (S.ws && navigator.onLine && document.visibilityState === "visible") sync().catch(() => {}); }, 20000);
export async function resetLocal(wsId) { await opsDb.clear(wsId); }

// ---------------- allegati ----------------
export async function uploadAttachment(file) {
  if (file.size > 8 * 1024 * 1024) throw new Error(t("err.toobig"));
  const bytes = new Uint8Array(await file.arrayBuffer());
  const box = await K.encBytes(S.ws.key, bytes, S.ws.id + ":blob");
  const iv = K.b64u.dec(box.iv), ct = K.b64u.dec(box.ct);
  const out = new Uint8Array(12 + ct.length); out.set(iv, 0); out.set(ct, 12);
  const j = await api("POST", "/ws/" + S.ws.id + "/blobs", out);
  return { blob: j.id, name: file.name.slice(0, 120), size: file.size, type: file.type || "application/octet-stream", ...(S.ws.epoch > 0 ? { k: S.ws.epoch } : {}) };
}
export async function downloadAttachment(a) {
  const raw = await api("GET", "/ws/" + S.ws.id + "/blobs/" + a.blob, undefined, { raw: true });
  const plain = await K.decBytes(S.ws.keys[a.k || 0], { iv: K.b64u.enc(raw.slice(0, 12)), ct: K.b64u.enc(raw.slice(12)) }, S.ws.id + ":blob");
  return new Blob([plain], { type: a.type });
}

// ---------------- automazioni ----------------
export async function loadAutomations() { if (!S.ws) return []; const j = await api("GET", "/ws/" + S.ws.id + "/automations"); S.automations = j.automations; emit("autos"); return j.automations; }
// Cambio di stato: condizioni verificate nel browser; al server vanno solo i campi minimi del task.
export async function statusChanged(task, from, to) {
  const ev = { type: "status", from, to };
  const ctx = { event: ev, task: { ...task, status: to } };
  for (const a of S.automations) {
    if (!a.enabled || a.def.trigger.type !== "status") continue;
    if (!E.statusTriggerMatches(a.def.trigger, ev) || !E.matchAll(a.def.conditions, ctx)) continue;
    const job = { ws: S.ws.id, aid: a.id, event: ev, task: { id: task.id, title: task.title, priority: task.priority, assignee: task.assignee, due: task.due, project: task.project } };
    const q = (await kv.get("runs")) || []; q.push(job); await kv.set("runs", q);
  }
  flushRuns().catch(() => {});
}
async function flushRuns() {
  if (!navigator.onLine) return;
  const q = (await kv.get("runs")) || []; if (!q.length) return;
  const rest = [];
  for (const j of q) { try { await api("POST", "/ws/" + j.ws + "/automations/" + j.aid + "/run", { event: j.event, task: j.task }); } catch (e) { if (!e.status) rest.push(j); } }
  await kv.set("runs", rest);
  if (q.length !== rest.length) setTimeout(() => sync(), 800);
}

// ---------------- Solana (RPC pubblico, solo lettura; firma solo nel wallet dell'utente) ----------------
const RPCS = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
export async function rpc(method, params) {
  let last;
  for (const u of RPCS) {
    try { const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result; }
    catch (e) { last = e; }
  }
  throw last;
}
export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
function cu16(n) { const out = []; while (true) { let b = n & 0x7f; n >>= 7; if (n) { out.push(b | 0x80); } else { out.push(b); break; } } return out; }
// Transazione legacy con una sola istruzione Memo, firmataria = il wallet dell'utente. Non firmata qui.
export async function buildMemoTx(payer, memo) {
  const bh = (await rpc("getLatestBlockhash", [{ commitment: "finalized" }])).value.blockhash;
  const data = new TextEncoder().encode(memo);
  const msg = [1, 0, 1, ...cu16(2), ...E.b58dec(payer), ...E.b58dec(MEMO_PROGRAM), ...E.b58dec(bh), ...cu16(1), 1, ...cu16(1), 0, ...cu16(data.length), ...data];
  const message = new Uint8Array(msg);
  const txb = new Uint8Array(1 + 64 + message.length); txb[0] = 1; txb.set(message, 65);
  return { message, tx: txb, blockhash: bh };
}
export async function signAndSendMemo(address, memo) {
  const { message, tx } = await buildMemoTx(address, memo);
  const w = wallets().find((x) => (x.accounts || []).some((a) => a.address === address)) || wallets()[0];
  if (w && w.features["solana:signAndSendTransaction"]) {
    let acc = (w.accounts || []).find((a) => a.address === address);
    if (!acc) { const r = await w.features["standard:connect"].connect(); acc = (r.accounts || []).find((a) => a.address === address); }
    if (!acc) throw new Error(t("err.wrongwallet"));
    const out = await w.features["solana:signAndSendTransaction"].signAndSendTransaction({ account: acc, transaction: tx, chain: "solana:mainnet" });
    const o = Array.isArray(out) ? out[0] : out;
    return E.b58enc(new Uint8Array(o.signature));
  }
  const p = window.phantom && window.phantom.solana;
  if (p && p.request) { await p.connect(); const r = await p.request({ method: "signAndSendTransaction", params: { message: E.b58enc(message) } }); return r.signature; }
  throw new Error(t("err.nowallet"));
}
export async function verifyMemo(sig, needle) {
  const tr = await rpc("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
  if (!tr) return { found: false };
  const logs = (tr.meta && tr.meta.logMessages) || [];
  return { found: true, ok: !tr.meta.err && logs.some((l) => l.includes(needle)), slot: tr.slot, time: tr.blockTime };
}
// Verifica pagamento Solana Pay: cerca la reference e controlla importo e destinatario.
export async function findPayment(inv) {
  const sigs = await rpc("getSignaturesForAddress", [inv.reference, { limit: 5 }]);
  for (const s of sigs || []) {
    if (s.err) continue;
    const tr = await rpc("getTransaction", [s.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
    if (!tr || tr.meta.err) continue;
    const keys = tr.transaction.message.accountKeys.map((k) => k.pubkey || k);
    if (inv.token === "SOL") {
      const i = keys.indexOf(inv.wallet); if (i < 0) continue;
      const delta = (tr.meta.postBalances[i] - tr.meta.preBalances[i]) / 1e9;
      if (delta + 1e-9 >= inv.total) return { sig: s.signature, amount: delta };
    } else {
      const f = (arr) => (arr || []).filter((b) => b.owner === inv.wallet && b.mint === E.USDC_MINT).reduce((a, b) => a + Number(b.uiTokenAmount.uiAmountString || 0), 0);
      const delta = f(tr.meta.postTokenBalances) - f(tr.meta.preTokenBalances);
      if (delta + 1e-6 >= inv.total) return { sig: s.signature, amount: delta };
    }
  }
  return null;
}
