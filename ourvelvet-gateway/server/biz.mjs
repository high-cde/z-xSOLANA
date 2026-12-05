// Gateway · richieste di viaggio SFW (business travel + leisure) per x-zdos.it/viaggi/.
// Nessun pagamento, nessun login obbligatorio, nessun dato di documento. Salvataggio server-side (SQLite) e basta:
// ZDOS1.3 non vende pacchetti turistici in proprio, inoltra le richieste a partner abilitati. © 2026 ZDOS1.3 · Licenza ZSEL proprietaria.
import crypto from "node:crypto";

export const BIZ_PRIVACY_V = "2026-12-05";
export const BIZ_ORIGINS = new Set(["https://x-zdos.it"]);
export const BIZ_STATI = ["nuova", "in_lavorazione", "inoltrata_partner", "preventivo_inviato", "chiusa", "annullata"];
const SERVICES = new Set(["voli", "hotel", "treno", "auto", "transfer", "eventi"]);
const CABIN = new Set(["indifferente", "economy", "premium", "business"]);
const STARS = new Set(["indifferente", "3", "4", "5"]);
const FARE = new Set(["indifferente", "flessibile", "economica"]);
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,24}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const BAD = [/\bescort\w*/, /\bprostitu\w*/, /\bsesso a pagamento\b/, /\bprestazion\w* sessual\w*/, /\baccompagnatric\w*/, /\bhappy ending\b/, /\bbook (a|the) girl\b/];
const err = (code, msg) => Object.assign(new Error(msg), { code });
const str = (v, max, min = 0, label = "campo") => { const s = String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, "").trim(); if (s.length > max) throw err(400, `${label}: massimo ${max} caratteri`); if (s.length < min) throw err(400, `${label}: obbligatorio`); return s; };

// P.IVA italiana: 11 cifre con cifra di controllo; estero: prefisso paese + 2–12 alfanumerici.
export function pivaOk(v) {
  const s = String(v || "").replace(/[\s.-]/g, "").toUpperCase();
  const m = /^(IT)?(\d{11})$/.exec(s);
  if (m) { let sum = 0; for (let i = 0; i < 11; i++) { let d = +m[2][i]; if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } sum += d; } return sum % 10 === 0 ? "IT" + m[2] : null; }
  return /^[A-Z]{2}[A-Z0-9]{2,12}$/.test(s) && !s.startsWith("IT") ? s : null;
}
function dates(b) {
  const df = b.dateFrom ? String(b.dateFrom) : null, dt = b.dateTo ? String(b.dateTo) : null;
  if ((df && !DATE_RE.test(df)) || (dt && !DATE_RE.test(dt))) throw err(400, "date non valide");
  if (df && dt && dt < df) throw err(400, "la data di ritorno è prima della partenza");
  return [df, dt];
}
export function cleanBiz(b) {
  if (b.sito) throw err(400, "richiesta non valida");                       // honeypot
  if (b.privacy !== BIZ_PRIVACY_V) throw err(400, "serve il consenso al trattamento dei dati per rispondere alla richiesta");
  const kind = b.kind === "leisure" ? "leisure" : "business";
  const name = str(b.name, 80, 2, "nome"), email = str(b.email, 254, 5, "email").toLowerCase();
  if (!EMAIL_RE.test(email)) throw err(400, "email non valida");
  const phone = str(b.phone, 30, 0, "telefono"); if (phone && !/^[+\d][\d\s().-]{5,28}$/.test(phone)) throw err(400, "telefono non valido");
  const from = str(b.from, 80, 0, "partenza"), to = str(b.to, 120, 2, "destinazione");
  const [df, dt] = dates(b);
  const services = Array.isArray(b.services) ? [...new Set(b.services.map(String).filter((x) => SERVICES.has(x)))] : [];
  if (!services.length) throw err(400, "scegli almeno un servizio (voli, hotel, treno, auto…)");
  const trav = Math.trunc(+b.travellers || 0); if (trav < 1 || trav > 100) throw err(400, "viaggiatori: da 1 a 100");
  const kids = kind === "leisure" ? Math.trunc(+b.children || 0) : 0; if (kids < 0 || kids > 20) throw err(400, "bambini non validi");
  const budget = b.budgetEur == null || b.budgetEur === "" ? null : Math.trunc(+b.budgetEur); if (budget != null && !(budget >= 50 && budget <= 1000000)) throw err(400, "budget non valido");
  const note = str(b.note, 1500, 0, "note");
  const pol = b.kind === "leisure" ? "" : String(b.policy || "");
  const n = (note + " " + pol).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); for (const r of BAD) if (r.test(n)) throw err(422, "ZDOS1.3 si occupa solo di viaggi, alloggi, trasporti ed eventi. Riformula la richiesta.");
  const o = { kind, name, email, phone, from, to, df, dt, flexible: b.flexible === true, services, trav, kids, budget, note, company: null, piva: null, sdi: null, pec: null, address: null, costCentre: null, po: null, policy: null };
  if (kind === "business") {
    o.company = str(b.company, 120, 2, "ragione sociale");
    o.piva = pivaOk(b.piva); if (!o.piva) throw err(400, "partita IVA non valida (11 cifre per l'Italia, oppure VAT estero con prefisso paese)");
    o.sdi = str(b.sdi, 7, 0, "codice SDI").toUpperCase(); if (o.sdi && !/^[A-Z0-9]{7}$/.test(o.sdi)) throw err(400, "codice SDI: 7 caratteri");
    o.pec = str(b.pec, 254, 0, "PEC").toLowerCase(); if (o.pec && !EMAIL_RE.test(o.pec)) throw err(400, "PEC non valida");
    o.address = str(b.address, 200, 0, "indirizzo di fatturazione");
    o.costCentre = str(b.costCentre, 40, 0, "centro di costo"); o.po = str(b.po, 40, 0, "riferimento ordine");
    const cabin = CABIN.has(b.cabin) ? b.cabin : "indifferente", stars = STARS.has(String(b.stars)) ? String(b.stars) : "indifferente", fare = FARE.has(b.fare) ? b.fare : "indifferente";
    o.policy = { cabina: cabin, stelleHotel: stars, tariffa: fare, approvazioneInterna: b.approval === true, trasfertaRicorrente: b.recurring === true, extra: str(b.policy, 800, 0, "policy aziendale") };
  }
  return o;
}
export function initBiz(db, now) {
  db.exec(`CREATE TABLE IF NOT EXISTS biz_requests(id TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'nuova', name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT,
    company TEXT, piva TEXT, sdi TEXT, pec TEXT, address TEXT, cost_centre TEXT, po TEXT, travellers INTEGER NOT NULL, children INTEGER NOT NULL DEFAULT 0,
    from_place TEXT, to_place TEXT NOT NULL, date_from TEXT, date_to TEXT, flexible INTEGER NOT NULL DEFAULT 0, services TEXT NOT NULL, policy TEXT, budget_eur INTEGER,
    note TEXT NOT NULL DEFAULT '', staff_note TEXT, privacy_v TEXT NOT NULL, test INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS biz_status ON biz_requests(status, created);`);
  const ins = db.prepare(`INSERT INTO biz_requests(id,kind,name,email,phone,company,piva,sdi,pec,address,cost_centre,po,travellers,children,from_place,to_place,date_from,date_to,flexible,services,policy,budget_eur,note,privacy_v,test,created,updated)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const purge = () => db.prepare("DELETE FROM biz_requests WHERE created < ?").run(now() - 365 * 86400).changes;
  purge(); setInterval(purge, 6 * 3600e3).unref();
  return {
    create(o) {
      const id = "BZ-" + crypto.randomBytes(4).toString("hex").toUpperCase(), t = now(), test = /\[test\]/i.test(o.note) ? 1 : 0;
      ins.run(id, o.kind, o.name, o.email, o.phone || null, o.company, o.piva, o.sdi || null, o.pec || null, o.address || null, o.costCentre || null, o.po || null, o.trav, o.kids, o.from || null, o.to, o.df, o.dt,
        o.flexible ? 1 : 0, JSON.stringify(o.services), o.policy ? JSON.stringify(o.policy) : null, o.budget, o.note, BIZ_PRIVACY_V, test, t, t);
      return id;
    },
    remove(id, email) { return db.prepare("DELETE FROM biz_requests WHERE id=? AND email=?").run(id, String(email || "").toLowerCase()).changes; },
    list(status) { const q = status && BIZ_STATI.includes(status) ? db.prepare("SELECT * FROM biz_requests WHERE status=? ORDER BY created DESC LIMIT 200").all(status) : db.prepare("SELECT * FROM biz_requests ORDER BY created DESC LIMIT 200").all(); return q.map(view); },
    get(id) { const r = db.prepare("SELECT * FROM biz_requests WHERE id=?").get(id); return r ? view(r) : null; },
    setStatus(id, st, note) { return db.prepare("UPDATE biz_requests SET status=?, staff_note=COALESCE(?, staff_note), updated=? WHERE id=?").run(st, note == null ? null : String(note).slice(0, 1000), now(), id).changes; },
  };
}
const view = (r) => ({ id: r.id, tipo: r.kind, stato: r.status, nome: r.name, email: r.email, telefono: r.phone, azienda: r.company, piva: r.piva, sdi: r.sdi, pec: r.pec, indirizzoFatturazione: r.address,
  centroDiCosto: r.cost_centre, riferimentoOrdine: r.po, viaggiatori: r.travellers, bambini: r.children, da: r.from_place, a: r.to_place, dal: r.date_from, al: r.date_to, flessibile: !!r.flexible,
  servizi: JSON.parse(r.services), policy: r.policy ? JSON.parse(r.policy) : null, budgetEur: r.budget_eur, note: r.note, notaStaff: r.staff_note, test: !!r.test, creata: r.created, aggiornata: r.updated });
