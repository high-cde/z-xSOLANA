// Premi OurVelvet · gestore HTTP (127.0.0.1). © 2026 ZDOS1.3 · P.IVA 11040550961
// Anteprima: nessun premio viene erogato finché "programma" non è "attivo" E il fornitore è pronto.
// Identità: sessione della firma wallet (zdos-firma). Staff: chiave iniettata da nginx dietro htpasswd-velvet-staff.
// Nessun legame con token: i buoni non dipendono da acquisto, possesso o scambio di alcun token.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { makeProvider } from "./provider.mjs";

const WALLET_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ID_RE = /^[a-z0-9]{10}$/;
const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const HOUR = 3600000, DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
const clean = (s, max) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
const rid = (n = 10) => { const a = "abcdefghijkmnpqrstuvwxyz23456789"; const b = crypto.randomBytes(n); let s = ""; for (let i = 0; i < n; i++) s += a[b[i] % a.length]; return s; };
const short = (w) => w.slice(0, 4) + "…" + w.slice(-4);

export const PREMI_DEFAULT = [
  { id: "amazon-it-2", titolo: "Buono Amazon.it", valore_cent: 200, punti: 40, attivo: true, nota: "Buono digitale per amazon.it, inviato per email." },
  { id: "amazon-it-5", titolo: "Buono Amazon.it", valore_cent: 500, punti: 100, attivo: true, nota: "Buono digitale per amazon.it, inviato per email." },
  { id: "googleplay-5", titolo: "Buono Google Play", valore_cent: 500, punti: 100, attivo: false, nota: "In valutazione: la disponibilità in Italia dipende dal fornitore." },
  { id: "paypal-5", titolo: "5 € su PayPal", valore_cent: 500, punti: 100, attivo: false, nota: "In valutazione: dipende dal fornitore e dalle regole PayPal." },
];

export function romeMonth(ms) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit" }).formatToParts(new Date(ms));
  return p.find((x) => x.type === "year").value + "-" + p.find((x) => x.type === "month").value;
}

export function createApp(deps) {
  const { db, confDir, firmaSession } = deps;
  const now = deps.now || (() => Date.now());
  const log = deps.log || ((...a) => console.log("[zdos-premi]", ...a));
  const fetchImpl = deps.fetchImpl || fetch;

  // ---- configurazione (riletta quando cambia il file) ----
  const cache = new Map();
  function readCached(name, parse, fallback) {
    const f = path.join(confDir, name);
    try { const st = fs.statSync(f); const c = cache.get(f); if (c && c.m === st.mtimeMs) return c.v; const v = parse(fs.readFileSync(f, "utf8")); cache.set(f, { m: st.mtimeMs, v }); return v; }
    catch { return fallback; }
  }
  const secret = (name) => readCached(name, (t) => { const v = t.trim(); if (v.length < 16) throw new Error("corto"); return v; }, null);
  const intIn = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
  function conf() {
    return readCached("config.json", (t) => {
      const j = JSON.parse(t);
      const premi = Array.isArray(j.premi) && j.premi.length ? j.premi : PREMI_DEFAULT;
      return {
        site: typeof j.site === "string" ? j.site : "ourvelvet.online",
        programma: j.programma === "attivo" ? "attivo" : "preview",
        budget_mensile_eur: intIn(j.budget_mensile_eur, 0, 1000, 50),
        tetto_utente_mensile_eur: intIn(j.tetto_utente_mensile_eur, 1, 50, 5),
        attesa_ore: intIn(j.attesa_ore, 0, 720, 72),
        anzianita_giorni: intIn(j.anzianita_giorni, 0, 365, 7),
        provider: j.provider === "tremendous" ? "tremendous" : "manuale",
        provider_url: typeof j.provider_url === "string" ? j.provider_url : "",
        provider_prodotti: j.provider_prodotti && typeof j.provider_prodotti === "object" ? j.provider_prodotti : {},
        premi: premi.slice(0, 5).map((p) => ({ id: String(p.id), titolo: clean(p.titolo, 60), valore_cent: intIn(p.valore_cent, 100, 2500, 200), punti: intIn(p.punti, 1, 5000, 40), attivo: p.attivo === true, nota: clean(p.nota, 160) })),
      };
    }, { site: "ourvelvet.online", programma: "preview", budget_mensile_eur: 50, tetto_utente_mensile_eur: 5, attesa_ore: 72, anzianita_giorni: 7, provider: "manuale", provider_url: "", provider_prodotti: {}, premi: PREMI_DEFAULT });
  }
  const provider = () => { const c = conf(); return makeProvider(c, secret, fetchImpl); };
  const premioOf = (id) => conf().premi.find((p) => p.id === id);
  /** Il programma eroga solo se attivo E il fornitore è pronto per quel premio. */
  const deliverable = (premio) => conf().programma === "attivo" && provider().ready(premio.id);

  // ---- HTTP util ----
  const H = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Type": "application/json; charset=utf-8" };
  function send(res, code, obj) { res.writeHead(code, H); res.end(JSON.stringify(obj)); }
  const fail = (res, code, errore, codice) => send(res, code, { ok: false, errore, codice });
  const buckets = new Map();
  function limited(key, max, win = 60000) { const t = now(); const b = buckets.get(key); if (!b || b.r < t) { buckets.set(key, { n: 1, r: t + win }); return false; } return ++b.n > max; }
  const sweepBuckets = () => { const t = now(); for (const [k, v] of buckets) if (v.r < t) buckets.delete(k); };
  const ipOf = (req) => String(req.headers["x-real-ip"] || req.socket.remoteAddress || "?");
  const isInternal = (req) => !req.headers["x-real-ip"] && !req.headers["x-forwarded-for"];
  function readJson(req, max = 8192) {
    return new Promise((resolve, reject) => {
      const chunks = []; let n = 0;
      req.on("data", (c) => { n += c.length; if (n > max) { reject(Object.assign(new Error("corpo troppo grande"), { code: 413 })); req.destroy(); } else chunks.push(c); });
      req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); } catch { reject(Object.assign(new Error("JSON non valido"), { code: 400 })); } });
      req.on("error", reject);
    });
  }
  function originOk(req) { const o = req.headers.origin; if (!o) return true; const s = conf().site; return o === "https://" + s || o === "https://www." + s; }
  function adminOk(req) {
    const key = secret("admin.key"); const got = String(req.headers["x-premi-admin"] || "");
    if (!key || !got) return false;
    const a = Buffer.from(key), b = Buffer.from(got);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  async function me(req) {
    const s = await firmaSession(req);
    if (!s || !s.autenticato || !WALLET_RE.test(String(s.address || ""))) return null;
    return s.address;
  }

  // ---- modelli ----
  const ACTIVE = "('in_coda','approvato','erogato')";
  function saldo(wallet) {
    const tot = Number(db.prepare("SELECT COALESCE(SUM(punti),0) n FROM punti WHERE wallet=?").get(wallet).n);
    const ris = Number(db.prepare(`SELECT COALESCE(SUM(punti),0) n FROM richieste WHERE wallet=? AND stato IN ${ACTIVE}`).get(wallet).n);
    const first = db.prepare("SELECT MIN(creato_il) t FROM punti WHERE wallet=?").get(wallet).t;
    return { totale: tot, usati: ris, disponibili: Math.max(0, tot - ris), prima_attivita: first || null };
  }
  function budget(mese = romeMonth(now())) {
    const c = conf();
    const usato = Number(db.prepare(`SELECT COALESCE(SUM(valore_cent),0) n FROM richieste WHERE mese=? AND demo=0 AND stato IN ${ACTIVE}`).get(mese).n);
    const tot = c.budget_mensile_eur * 100;
    return { mese, mensile_eur: c.budget_mensile_eur, usato_eur: usato / 100, residuo_eur: Math.max(0, tot - usato) / 100, _usato_cent: usato, _tot_cent: tot };
  }
  const pubBudget = (b) => ({ mese: b.mese, mensile_eur: b.mensile_eur, usato_eur: b.usato_eur, residuo_eur: b.residuo_eur });
  const pubRichiesta = (r) => ({ id: r.id, premio: r.premio, valore_eur: r.valore_cent / 100, punti: r.punti, stato: r.stato, creato_il: r.creato_il, approvabile_dal: r.approvabile_dal, nota: r.nota || null, demo: !!r.demo });
  function stato() {
    const c = conf();
    return {
      ok: true, programma: c.programma, erogazione: c.programma === "attivo" ? "attiva" : "nessun premio ancora erogato",
      budget: pubBudget(budget()), tetto_utente_mensile_eur: c.tetto_utente_mensile_eur, attesa_ore: c.attesa_ore, anzianita_giorni: c.anzianita_giorni,
      premi: c.premi.map((p) => ({ id: p.id, titolo: p.titolo, valore_eur: p.valore_cent / 100, punti: p.punti, attivo: p.attivo, nota: p.nota, consegna: p.attivo && deliverable(p) })),
    };
  }

  // ---- azioni ----
  function richiedi(wallet, body) {
    const c = conf(); const t = now();
    const p = premioOf(String(body.premio || ""));
    if (!p) return { code: 404, errore: "Premio non trovato." };
    if (!p.attivo) return { code: 409, errore: "Questo premio non è ancora disponibile.", codice: "non_attivo" };
    if (body.maggiorenne !== true || body.regole !== true) return { code: 400, errore: "Conferma di essere maggiorenne e di aver letto le regole.", codice: "conferme" };
    const email = clean(body.email, 254).toLowerCase();
    if (!EMAIL_RE.test(email)) return { code: 400, errore: "Indirizzo email non valido.", codice: "email" };
    const open = db.prepare("SELECT id FROM richieste WHERE wallet=? AND stato IN ('in_coda','approvato')").get(wallet);
    if (open) return { code: 409, errore: "Hai già una richiesta aperta: attendi la decisione dello staff.", codice: "aperta" };
    const s = saldo(wallet);
    if (!s.prima_attivita || t - Date.parse(s.prima_attivita) < c.anzianita_giorni * DAY) return { code: 409, errore: `Servono almeno ${c.anzianita_giorni} giorni dalla tua prima attività verificata.`, codice: "anzianita" };
    if (s.disponibili < p.punti) return { code: 409, errore: `Punti insufficienti: servono ${p.punti}, ne hai ${s.disponibili}.`, codice: "punti" };
    const mese = romeMonth(t);
    const speso = Number(db.prepare(`SELECT COALESCE(SUM(valore_cent),0) n FROM richieste WHERE wallet=? AND mese=? AND stato IN ${ACTIVE}`).get(wallet, mese).n);
    if (speso + p.valore_cent > c.tetto_utente_mensile_eur * 100) return { code: 409, errore: `Tetto mensile per persona: ${c.tetto_utente_mensile_eur} €.`, codice: "tetto" };
    const demo = c.programma === "attivo" ? 0 : 1;
    if (!demo) { const b = budget(mese); if (b._usato_cent + p.valore_cent > b._tot_cent) return { code: 409, errore: "Il budget premi di questo mese è esaurito. Riprova il mese prossimo.", codice: "budget" }; }
    const id = rid();
    db.prepare("INSERT INTO richieste (id,wallet,premio,valore_cent,punti,email,stato,mese,creato_il,approvabile_dal,demo) VALUES (?,?,?,?,?,?,'in_coda',?,?,?,?)")
      .run(id, wallet, p.id, p.valore_cent, p.punti, email, mese, iso(t), iso(t + c.attesa_ore * HOUR), demo);
    log("richiesta", { id, premio: p.id, wallet: short(wallet), demo });
    return { code: 200, richiesta: pubRichiesta(db.prepare("SELECT * FROM richieste WHERE id=?").get(id)), messaggio: demo ? "Richiesta registrata in anteprima: nessun premio viene erogato finché il programma non è attivo." : "Richiesta in coda: lo staff la controlla dopo il periodo di attesa." };
  }
  function annulla(wallet, id) {
    const r = db.prepare("SELECT * FROM richieste WHERE id=? AND wallet=?").get(id, wallet);
    if (!r) return { code: 404, errore: "Richiesta non trovata." };
    if (r.stato !== "in_coda") return { code: 409, errore: "Si può annullare solo una richiesta ancora in coda." };
    db.prepare("UPDATE richieste SET stato='annullato', email=NULL, deciso_il=? WHERE id=?").run(iso(now()), id);
    return { code: 200 };
  }
  function addPoints(wallet, fonte, punti, motivo, staff) {
    if (!WALLET_RE.test(wallet)) return { code: 400, errore: "Wallet non valido." };
    if (!["staff", "radar", "creator", "merito"].includes(fonte)) return { code: 400, errore: "Fonte non valida." };
    if (!Number.isInteger(punti) || punti === 0 || Math.abs(punti) > 500) return { code: 400, errore: "Punti non validi (1–500, anche negativi per correggere)." };
    const m = clean(motivo, 200); if (m.length < 5) return { code: 400, errore: "Scrivi il motivo (almeno 5 caratteri)." };
    if (punti < 0) { const s = saldo(wallet); if (s.totale + punti < 0) return { code: 409, errore: "Il saldo non può andare sotto zero." }; }
    db.prepare("INSERT INTO punti (wallet,fonte,punti,motivo,staff,creato_il) VALUES (?,?,?,?,?,?)").run(wallet, fonte, punti, m, staff || null, iso(now()));
    return { code: 200, saldo: saldo(wallet) };
  }
  function decide(id, azione, staff, body) {
    const r = db.prepare("SELECT * FROM richieste WHERE id=?").get(id);
    if (!r) return { code: 404, errore: "Richiesta non trovata." };
    const t = now(); const nota = clean(body.nota, 300);
    if (azione === "rifiuta") {
      if (!["in_coda", "approvato"].includes(r.stato)) return { code: 409, errore: "Già chiusa." };
      if (nota.length < 3) return { code: 400, errore: "Scrivi il motivo del rifiuto." };
      db.prepare("UPDATE richieste SET stato='rifiutato', email=NULL, deciso_il=?, deciso_da=?, nota=? WHERE id=?").run(iso(t), staff, nota, id);
      return { code: 200 };
    }
    if (azione === "approva") {
      if (r.stato !== "in_coda") return { code: 409, errore: "Non è in coda." };
      if (t < Date.parse(r.approvabile_dal)) return { code: 409, errore: "Periodo di attesa non ancora trascorso (dal " + r.approvabile_dal + ")." };
      db.prepare("UPDATE richieste SET stato='approvato', deciso_il=?, deciso_da=?, nota=? WHERE id=?").run(iso(t), staff, nota || null, id);
      return { code: 200 };
    }
    return { code: 400, errore: "Azione non valida." };
  }
  async function eroga(id, staff, body) {
    const r = db.prepare("SELECT * FROM richieste WHERE id=?").get(id);
    if (!r) return { code: 404, errore: "Richiesta non trovata." };
    if (r.stato !== "approvato") return { code: 409, errore: "Va prima approvata." };
    if (r.demo) return { code: 409, errore: "Richiesta di anteprima: non può essere erogata.", codice: "demo" };
    const p = premioOf(r.premio);
    if (!p) return { code: 409, errore: "Premio non più in catalogo." };
    if (conf().programma !== "attivo") return { code: 409, errore: "Programma in anteprima: nessun premio viene erogato.", codice: "preview" };
    if (!provider().ready(p.id)) return { code: 409, errore: "Fornitore non pronto (chiave o prodotto mancanti).", codice: "fornitore" };
    const b = budget(r.mese);
    if (b._usato_cent > b._tot_cent) return { code: 409, errore: "Budget del mese superato.", codice: "budget" };
    try {
      const out = await provider().deliver({ richiesta: r, premio: p, rif: body.rif });
      db.prepare("UPDATE richieste SET stato='erogato', email=NULL, deciso_il=?, deciso_da=?, rif_fornitore=? WHERE id=?").run(iso(now()), staff, out.rif, id);
      log("erogato", { id, premio: p.id, rif: out.rif });
      return { code: 200, rif: out.rif };
    } catch (e) {
      log("errore fornitore", { id, err: String(e.message).slice(0, 160) });
      return { code: 502, errore: "Il fornitore ha rifiutato l'ordine: " + String(e.message).slice(0, 160) };
    }
  }
  function overview() {
    const c = conf();
    return {
      ok: true,
      config: { programma: c.programma, provider: c.provider, fornitore_chiave: !!secret("provider.key"), budget_mensile_eur: c.budget_mensile_eur, tetto_utente_mensile_eur: c.tetto_utente_mensile_eur, attesa_ore: c.attesa_ore, anzianita_giorni: c.anzianita_giorni },
      budget: pubBudget(budget()),
      premi: stato().premi,
      coda: db.prepare("SELECT * FROM richieste WHERE stato IN ('in_coda','approvato') ORDER BY creato_il").all().map((r) => ({ ...pubRichiesta(r), wallet: r.wallet, email: r.email, saldo: saldo(r.wallet) })),
      recenti: db.prepare("SELECT * FROM richieste WHERE stato IN ('erogato','rifiutato','annullato') ORDER BY COALESCE(deciso_il,creato_il) DESC LIMIT 30").all().map((r) => ({ ...pubRichiesta(r), wallet: short(r.wallet), rif: r.rif_fornitore, deciso_da: r.deciso_da })),
      punti_recenti: db.prepare("SELECT wallet,fonte,punti,motivo,staff,creato_il FROM punti ORDER BY id DESC LIMIT 30").all(),
    };
  }

  // ---- routing ----
  async function handle(req, res) {
    try {
      const u = new URL(req.url, "http://x");
      let p = u.pathname.replace(/^\/api\/premi/, "") || "/";
      const m = req.method;
      if (m === "GET" && (p === "/health" || p === "/")) return send(res, 200, { ok: true, servizio: "zdos-premi", versione: 1, programma: conf().programma });
      if (m === "POST" && !originOk(req)) return fail(res, 403, "origine non consentita");

      // interno (solo 127.0.0.1, mai da nginx pubblico): altri servizi accreditano punti verificati
      if (p === "/internal/punti" && m === "POST") {
        if (!isInternal(req)) return fail(res, 403, "vietato");
        const b = await readJson(req); const r = addPoints(String(b.wallet || ""), String(b.fonte || ""), b.punti, b.motivo, "servizio:" + clean(b.fonte, 20));
        return r.code === 200 ? send(res, 200, { ok: true, saldo: r.saldo }) : fail(res, r.code, r.errore);
      }
      // staff
      if (p.startsWith("/admin/")) {
        if (!adminOk(req)) return fail(res, 403, "vietato");
        const staff = clean(req.headers["x-staff-user"], 40) || "staff";
        if (m === "GET" && p === "/admin/overview") return send(res, 200, overview());
        let mm;
        if (m === "POST" && (mm = p.match(/^\/admin\/richieste\/([a-z0-9]{10})\/(approva|rifiuta)$/))) { const r = decide(mm[1], mm[2], staff, await readJson(req)); return r.code === 200 ? send(res, 200, { ok: true }) : fail(res, r.code, r.errore); }
        if (m === "POST" && (mm = p.match(/^\/admin\/richieste\/([a-z0-9]{10})\/eroga$/))) { const r = await eroga(mm[1], staff, await readJson(req)); return r.code === 200 ? send(res, 200, { ok: true, rif: r.rif }) : fail(res, r.code, r.errore, r.codice); }
        if (m === "POST" && p === "/admin/punti") { const b = await readJson(req); const r = addPoints(String(b.wallet || "").trim(), "staff", b.punti, b.motivo, staff); return r.code === 200 ? send(res, 200, { ok: true, saldo: r.saldo }) : fail(res, r.code, r.errore); }
        return fail(res, 404, "non trovato");
      }
      // pubblico
      const ip = ipOf(req);
      if (limited("ip:" + ip, 90)) return fail(res, 429, "troppe richieste, riprova tra un minuto");
      if (m === "GET" && p === "/stato") return send(res, 200, stato());
      if (m === "GET" && p === "/me") {
        const w = await me(req);
        if (!w) return send(res, 200, { ok: true, autenticato: false });
        const s = saldo(w); const c = conf(); const mese = romeMonth(now());
        const speso = Number(db.prepare(`SELECT COALESCE(SUM(valore_cent),0) n FROM richieste WHERE wallet=? AND mese=? AND stato IN ${ACTIVE}`).get(w, mese).n);
        const ok = !!s.prima_attivita && now() - Date.parse(s.prima_attivita) >= c.anzianita_giorni * DAY;
        const storico = db.prepare("SELECT * FROM richieste WHERE wallet=? ORDER BY creato_il DESC LIMIT 20").all(w).map(pubRichiesta);
        const punti = db.prepare("SELECT fonte,punti,motivo,creato_il FROM punti WHERE wallet=? ORDER BY id DESC LIMIT 20").all(w);
        return send(res, 200, { ok: true, autenticato: true, wallet: short(w), saldo: s, anzianita_ok: ok, speso_mese_eur: speso / 100, tetto_utente_mensile_eur: c.tetto_utente_mensile_eur, richieste: storico, punti });
      }
      if (m === "POST" && (p === "/richiedi" || p === "/annulla")) {
        const w = await me(req);
        if (!w) return fail(res, 401, "Accedi con la firma del wallet.", "login");
        if (limited("w:" + w, 12, 3600000)) return fail(res, 429, "troppi tentativi, riprova più tardi");
        const b = await readJson(req);
        const r = p === "/richiedi" ? richiedi(w, b) : annulla(w, String(b.id || ""));
        if (r.code !== 200) return fail(res, r.code, r.errore, r.codice);
        return send(res, 200, { ok: true, richiesta: r.richiesta, messaggio: r.messaggio });
      }
      return fail(res, 404, "non trovato");
    } catch (e) {
      if (e && e.code === 413) return fail(res, 413, "corpo troppo grande");
      if (e && e.code === 400) return fail(res, 400, "richiesta non valida");
      log("errore", { err: String(e && e.message).slice(0, 160) });
      return fail(res, 500, "errore interno");
    }
  }
  return { handle, sweep: sweepBuckets, _internals: { saldo, budget, conf, addPoints, richiedi, decide, eroga, stato } };
}
