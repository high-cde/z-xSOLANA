// ZTag Pay · API HTTP (ascolta solo su 127.0.0.1, dietro nginx in x-zdos.it/api/tag/).
// Identità: firma wallet ZDOS (zdos-firma, SIWS) oppure Accedi con X (zdos-x-auth) + firma del wallet per il collegamento.
// Non custodial: nessuna chiave, nessun saldo, nessuna commissione. © 2026 ZDOS1.3
import crypto from "node:crypto";
import QRCode from "qrcode";
import * as R from "./rules.mjs";
import * as S from "./solana.mjs";

const NONCE_TTL = 5 * 60_000;
const MAX_BODY = 16 * 1024;
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const SEC = { "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", "Referrer-Policy": "strict-origin-when-cross-origin" };

export function createApp(deps) {
  const { db, conf, firmaSession, xSession } = deps;
  const now = deps.now || (() => Date.now());
  const SITE = conf.site || "x-zdos.it";
  const ORIGINS = new Set(["https://" + SITE, "https://www." + SITE, ...(conf.test_origins || [])]);
  const conns = {};
  const connection = (cluster) => {
    if (deps.connection) return deps.connection(cluster);
    const url = cluster === "devnet" ? conf.rpc_devnet : conf.rpc_mainnet;
    return conns[cluster] || (conns[cluster] = S.makeConnection(url));
  };
  const clusterOf = (v) => (v === "devnet" && conf.devnet_enabled ? "devnet" : "mainnet");

  // ---- rate limit in memoria ----
  const buckets = new Map();
  function limited(ip, key, max, win = 60_000) {
    const k = key + "|" + ip, t = now(); let b = buckets.get(k);
    if (!b || b.reset < t) { b = { n: 0, reset: t + win }; buckets.set(k, b); }
    return ++b.n > max;
  }
  const gcTimer = setInterval(() => { const t = now(); for (const [k, v] of buckets) if (v.reset < t) buckets.delete(k); for (const [k, v] of nonces) if (v.exp < t) nonces.delete(k); }, 60_000);
  gcTimer.unref && gcTimer.unref();
  const nonces = new Map(); // nonce -> {tag, wallet, exp, xid}

  // ---- utilità HTTP ----
  const send = (res, code, obj, extra = {}) => { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", ...SEC, ...extra }); res.end(JSON.stringify(obj)); };
  const fail = (res, code, errore, extra) => send(res, code, { ok: false, errore, ...(extra || {}) });
  function readJson(req) {
    return new Promise((resolve, reject) => {
      if (!/^application\/json/i.test(req.headers["content-type"] || "")) return reject(Object.assign(new Error("serve Content-Type application/json"), { code: 415 }));
      let n = 0; const chunks = [];
      req.on("data", (c) => { n += c.length; if (n > MAX_BODY) { reject(Object.assign(new Error("richiesta troppo grande"), { code: 413 })); req.destroy(); } else chunks.push(c); });
      req.on("end", () => { try { const j = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); resolve(j && typeof j === "object" ? j : {}); } catch { reject(Object.assign(new Error("JSON non valido"), { code: 400 })); } });
      req.on("error", reject);
    });
  }
  const clientIp = (req) => req.headers["x-real-ip"] || req.socket.remoteAddress || "?";
  const originOk = (req) => ORIGINS.has(req.headers.origin || "");
  const hip = (req) => R.ipHash(clientIp(req), conf.salt || "ztag");
  const clean = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

  const tagByWallet = (w) => db.prepare("SELECT * FROM tags WHERE wallet = ? AND stato = 'attivo'").get(w);
  const tagByName = (t) => db.prepare("SELECT * FROM tags WHERE tag = ?").get(t);
  const tagByX = (x) => db.prepare("SELECT * FROM tags WHERE x_id = ?").get(x);
  const publicTag = (r) => r && ({ tag: r.tag, nome: r.nome || null, wallet: r.wallet, avatar: r.x_avatar || null, x: r.x_username || null, via: r.via, dal: r.creato_il.slice(0, 10), stato: r.stato, prova: { messaggio: r.proof_message, firma: r.proof_signature } });

  async function who(req) {
    const [wallet, x] = await Promise.all([firmaSession(req).catch(() => null), xSession(req).catch(() => null)]);
    let tag = null;
    // con la firma wallet conta solo il $tag di quel wallet; senza, quello collegato all'account X
    if (wallet) tag = tagByWallet(wallet) || null;
    else if (x) { const t = tagByX(x.id); if (t && t.stato === "attivo") tag = t; }
    // il wallet "attivo" per richieste e storico: quello della sessione firma, altrimenti quello del $tag collegato a X
    return { wallet, x, tag, owner: wallet || (tag && tag.wallet) || null };
  }

  // ---- stato delle richieste (verifica on-chain con freno) ----
  async function refresh(r, force) {
    if (r.stato !== "aperta") return r;
    const t = now();
    if (Date.parse(r.scade_il) < t) {
      // ultima verifica prima di dichiararla scaduta
      if (t - r.checked_at > 15_000) { try { const p = await S.findPayment(connection(r.cluster), r); if (p) return markPaid(r, p); } catch {} }
      db.prepare("UPDATE requests SET stato='scaduta', checked_at=? WHERE id=? AND stato='aperta'").run(t, r.id);
      return { ...r, stato: "scaduta" };
    }
    if (!force && t - r.checked_at < 8_000) return r;
    db.prepare("UPDATE requests SET checked_at=? WHERE id=?").run(t, r.id);
    try { const p = await S.findPayment(connection(r.cluster), r); if (p) return markPaid(r, p); }
    catch (e) { if (deps.log) deps.log("verifica non riuscita", r.id, e.message); }
    return { ...r, checked_at: t };
  }
  function markPaid(r, p) {
    const at = p.blockTime ? iso(p.blockTime * 1000) : iso(now());
    db.prepare("UPDATE requests SET stato='pagata', signature=?, payer_wallet=?, pagata_il=? WHERE id=? AND stato='aperta'").run(p.signature, p.payer, at, r.id);
    return { ...r, stato: "pagata", signature: p.signature, payer_wallet: p.payer, pagata_il: at };
  }
  async function qrSvg(text) { return QRCode.toString(text, { type: "svg", errorCorrectionLevel: "M", margin: 2, color: { dark: "#1d1233", light: "#ffffff" } }); }
  function publicRequest(r) {
    const dec = R.TOKENS[r.token].decimals;
    const url = S.solanaPayUrl({ recipient: r.recipient_wallet, token: r.token, atomic: r.importo, reference: r.reference, cluster: r.cluster, label: "ZTag Pay", message: (r.recipient_tag ? "$" + r.recipient_tag : "ZTag Pay") + (r.memo ? " - " + r.memo : "") });
    return { id: r.id, cluster: r.cluster, destinatario: { wallet: r.recipient_wallet, tag: r.recipient_tag }, token: r.token, importo: R.fromAtomic(r.importo, dec), atomico: r.importo, decimali: dec, memo: r.memo, reference: r.reference, stato: r.stato, firma: r.signature, pagante: r.payer_wallet, pagante_tag: r.payer_wallet ? (tagByWallet(r.payer_wallet) || {}).tag || null : null, per_tag: r.payer_tag, split: r.split_id, creata: r.creato_il, scade: r.scade_il, pagata: r.pagata_il, link: "https://" + SITE + "/pay/tag/r/" + r.id, solana_pay: url };
  }
  function expiry(h) { const n = Math.round(Number(h)); const hh = Number.isFinite(n) ? Math.min(Math.max(n, 1), 24 * 30) : 24 * 7; return iso(now() + hh * 3600_000); }

  async function resolveTarget(q, cluster) {
    q = String(q || "").trim();
    let wallet = null, tag = null;
    if (/^[$@]/.test(q) || (!S.isPubkey(q) && q.length <= 21)) {
      const t = tagByName(R.normTag(q));
      if (!t) return { err: "Nessun $tag con questo nome." };
      if (t.stato !== "attivo") return { err: "Questo $tag è sospeso." };
      wallet = t.wallet; tag = t.tag;
    } else if (S.isPubkey(q)) { wallet = q; const t = tagByWallet(q); tag = t ? t.tag : null; }
    else return { err: "Scrivi un $tag o un indirizzo Solana valido." };
    const b = R.blockedReason(wallet);
    if (b) return { err: "Indirizzo bloccato: " + b + ". Non è un wallet personale." };
    let check = { esiste: null, avvisi: [], blocco: null };
    try { check = await S.inspectRecipient(connection(cluster), wallet); } catch { check.avvisi = ["verifica_non_disponibile"]; }
    if (check.blocco) return { err: check.blocco };
    const t = tag ? tagByName(tag) : null;
    return { wallet, tag, nome: t ? t.nome || null : null, avatar: t ? t.x_avatar || null : null, avvisi: check.avvisi };
  }

  // ---------------- router ----------------
  const histCache = new Map();
  return async function handle(req, res) {
    const url = new URL(req.url, "http://x");
    const p = url.pathname.replace(/\/+$/, "") || "/";
    const ip = clientIp(req);
    const m = req.method;
    if (m === "POST" && !originOk(req)) return fail(res, 403, "Origine della richiesta non ammessa.");
    if (m !== "GET" && m !== "POST") return fail(res, 405, "metodo non ammesso");
    if (limited(ip, "all", 120)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");

    if (p === "/api/tag/health") return send(res, 200, { ok: true, servizio: "zdos-ztag", versione: 1, devnet: !!conf.devnet_enabled, commissioni: 0, custodia: false });

    if (m === "GET" && p === "/api/tag/me") {
      const w = await who(req);
      return send(res, 200, { ok: true, wallet: w.wallet, x: w.x ? { id: w.x.id, username: w.x.username, name: w.x.name, avatar: w.x.avatar } : null, tag: publicTag(w.tag), owner: w.owner });
    }

    if (m === "GET" && p === "/api/tag/check") {
      if (limited(ip, "check", 60)) return fail(res, 429, "Troppe verifiche, riprova tra un minuto.");
      const tag = R.normTag(url.searchParams.get("tag"));
      const pb = R.tagProblem(tag);
      if (pb) return send(res, 200, { ok: true, tag, libero: false, motivo: pb });
      return send(res, 200, { ok: true, tag, libero: !tagByName(tag), motivo: tagByName(tag) ? "Già preso." : null });
    }

    let mt;
    if (m === "GET" && (mt = /^\/api\/tag\/u\/([a-z0-9_$@]{3,21})$/i.exec(p))) {
      if (limited(ip, "profile", 90)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");
      const t = tagByName(R.normTag(mt[1]));
      if (!t) return send(res, 200, { ok: false, trovato: false, errore: "Nessun $tag con questo nome." });
      if (t.stato !== "attivo") return send(res, 200, { ok: true, tag: { tag: t.tag, stato: "sospeso" } });
      return send(res, 200, { ok: true, tag: publicTag(t) });
    }

    if (m === "GET" && p === "/api/tag/resolve") {
      if (limited(ip, "resolve", 40)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");
      const r = await resolveTarget(url.searchParams.get("q"), clusterOf(url.searchParams.get("cluster")));
      if (r.err) return fail(res, 400, r.err);
      return send(res, 200, { ok: true, ...r });
    }

    if (m === "GET" && p === "/api/tag/qr") {
      if (limited(ip, "qr", 60)) return fail(res, 429, "Troppe richieste.");
      const d = url.searchParams.get("d") || "";
      if (d.length > 600 || !(/^solana:[1-9A-HJ-NP-Za-km-z]{32,44}(\?|$)/.test(d) || d.startsWith("https://" + SITE + "/"))) return fail(res, 400, "Contenuto del QR non ammesso.");
      const svg = await qrSvg(d);
      res.writeHead(200, { "Content-Type": "image/svg+xml", ...SEC, "Cache-Control": "public, max-age=300" });
      return res.end(svg);
    }

    // ---- richiesta / divisione: lettura pubblica (chi ha il link) ----
    if (m === "GET" && (mt = /^\/api\/tag\/requests\/([a-z0-9]{10})$/.exec(p))) {
      if (limited(ip, "req_get", 60)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");
      let r = db.prepare("SELECT * FROM requests WHERE id = ?").get(mt[1]);
      if (!r) return fail(res, 404, "Richiesta non trovata.");
      r = await refresh(r, url.searchParams.get("verifica") === "1");
      return send(res, 200, { ok: true, richiesta: publicRequest(r) });
    }
    if (m === "GET" && (mt = /^\/api\/tag\/splits\/([a-z0-9]{10})$/.exec(p))) {
      if (limited(ip, "req_get", 60)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");
      const s = db.prepare("SELECT * FROM splits WHERE id = ?").get(mt[1]);
      if (!s) return fail(res, 404, "Divisione non trovata.");
      const rows = db.prepare("SELECT * FROM requests WHERE split_id = ? ORDER BY rowid").all(s.id);
      const out = [];
      for (const r of rows) out.push(publicRequest(await refresh(r, false)));
      const dec = R.TOKENS[s.token].decimals;
      return send(res, 200, { ok: true, divisione: { id: s.id, cluster: s.cluster, titolo: s.titolo, token: s.token, totale: R.fromAtomic(s.totale, dec), destinatario: { wallet: s.creator_wallet, tag: s.creator_tag }, creata: s.creato_il, scade: s.scade_il, pagate: out.filter((x) => x.stato === "pagata").length, quote: out } });
    }

    if (m === "POST" && p === "/api/tag/report") {
      if (limited(ip, "report", 5, 3600_000)) return fail(res, 429, "Hai già inviato diverse segnalazioni: riprova più tardi.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const tag = R.normTag(b.tag);
      if (!tagByName(tag)) return fail(res, 404, "Nessun $tag con questo nome.");
      const motivi = ["truffa", "impersonificazione", "servizi_sessuali", "contenuti_illeciti", "altro"];
      const motivo = motivi.includes(b.motivo) ? b.motivo : "altro";
      db.prepare("INSERT INTO reports (tag, motivo, dettagli, ip_hash, at) VALUES (?,?,?,?,?)").run(tag, motivo, clean(b.dettagli, 500), hip(req), iso(now()));
      return send(res, 200, { ok: true, messaggio: "Segnalazione ricevuta. La controlla una persona dello staff ZDOS1.3." });
    }

    // ---- transazione non firmata (chiunque può pagare un destinatario valido) ----
    if (m === "POST" && p === "/api/tag/tx") {
      if (limited(ip, "tx", 20)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const cluster = clusterOf(b.cluster);
      if (!S.isPubkey(b.payer)) return fail(res, 400, "Wallet che paga non valido.");
      let target, token, atomic, reference;
      if (b.richiesta) {
        const r0 = db.prepare("SELECT * FROM requests WHERE id = ?").get(String(b.richiesta));
        if (!r0) return fail(res, 404, "Richiesta non trovata.");
        const r = await refresh(r0, true);
        if (r.stato !== "aperta") return fail(res, 409, "La richiesta è " + r.stato + ".");
        if (r.payer_tag && b.payer) { /* qualsiasi wallet può saldare la quota: la reference la lega alla richiesta */ }
        target = { wallet: r.recipient_wallet, tag: r.recipient_tag }; token = r.token; atomic = BigInt(r.importo); reference = r.reference;
        if (R.blockedReason(target.wallet)) return fail(res, 400, "Destinatario bloccato.");
        b.cluster = r.cluster;
      } else {
        target = await resolveTarget(b.a, cluster);
        if (target.err) return fail(res, 400, target.err);
        token = b.token === "SOL" ? "SOL" : b.token === "USDC" ? "USDC" : null;
        const a = R.amountProblem(token, b.importo);
        if (a.err) return fail(res, 400, a.err);
        atomic = a.atomic; reference = S.newReference();
      }
      if (target.wallet === b.payer) return fail(res, 400, "Non puoi pagare te stesso.");
      try {
        const out = await S.buildTransfer(connection(clusterOf(b.cluster)), { payer: b.payer, recipient: target.wallet, token, atomic, reference, cluster: clusterOf(b.cluster) });
        return send(res, 200, { ok: true, cluster: clusterOf(b.cluster), transazione: out.base64, reference, destinatario: target.wallet, tag: target.tag || null, token, importo: R.fromAtomic(atomic, R.TOKENS[token].decimals), scade_blocco: out.lastValidBlockHeight });
      } catch (e) { return fail(res, e.status || 502, e.status ? e.message : "Rete Solana non raggiungibile, riprova."); }
    }

    // ---- inoltro di una transazione firmata nel wallet (solo se il wallet non la invia da sé) ----
    if (m === "POST" && p === "/api/tag/submit") {
      if (limited(ip, "submit", 10)) return fail(res, 429, "Troppe richieste, riprova tra un minuto.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const raw = Buffer.from(String(b.transazione || ""), "base64");
      if (raw.length < 100 || raw.length > 1232) return fail(res, 400, "Transazione non valida.");
      try { const sig = await connection(clusterOf(b.cluster)).sendRawTransaction(raw, { skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3 }); return send(res, 200, { ok: true, firma: sig }); }
      catch (e) { return fail(res, 400, "La rete ha rifiutato la transazione: " + clean(e.message, 200)); }
    }

    // ---------------- da qui serve una sessione ----------------
    if (m === "POST" && p === "/api/tag/claim/start") {
      if (limited(ip, "claim_start", 10, 600_000)) return fail(res, 429, "Troppi tentativi, riprova tra qualche minuto.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const w = await who(req);
      if (!w.wallet && !w.x) return fail(res, 401, "Accedi con il wallet o con X.");
      const tag = R.normTag(b.tag), wallet = String(b.wallet || w.wallet || "");
      const pb = R.tagProblem(tag); if (pb) return fail(res, 400, pb);
      if (!S.isPubkey(wallet)) return fail(res, 400, "Indirizzo del wallet non valido.");
      if (R.blockedReason(wallet)) return fail(res, 400, "Questo indirizzo non può avere un $tag.");
      if (w.wallet && w.wallet !== wallet) return fail(res, 400, "Il wallet da collegare deve essere quello con cui hai fatto l'accesso.");
      if (tagByName(tag)) return fail(res, 409, "Questo $tag è già preso.");
      const tw = db.prepare("SELECT tag FROM tags WHERE wallet = ?").get(wallet);
      if (tw) return fail(res, 409, "Questo wallet ha già il $tag $" + tw.tag + ". Prima rilascialo.");
      if (w.x) { const tx = tagByX(w.x.id); if (tx) return fail(res, 409, "Il tuo account X è già collegato a $" + tx.tag + "."); }
      const nonce = crypto.randomBytes(16).toString("hex");
      const message = R.linkMessage({ tag, wallet, site: SITE, nonce, issuedAt: iso(now()) });
      nonces.set(nonce, { tag, wallet, exp: now() + NONCE_TTL, xid: w.x ? w.x.id : null });
      return send(res, 200, { ok: true, messaggio: message, scade: iso(now() + NONCE_TTL) });
    }

    if (m === "POST" && p === "/api/tag/claim") {
      if (limited(ip, "claim", 10, 600_000)) return fail(res, 429, "Troppi tentativi, riprova tra qualche minuto.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const w = await who(req);
      if (!w.wallet && !w.x) return fail(res, 401, "Accedi con il wallet o con X.");
      const f = R.parseLinkMessage(b.messaggio);
      if (!f) return fail(res, 400, "Messaggio di collegamento non riconosciuto.");
      const rec = nonces.get(f.nonce);
      if (!rec) return fail(res, 400, "Codice monouso sconosciuto o già usato: ricomincia.");
      nonces.delete(f.nonce);
      if (rec.exp < now()) return fail(res, 400, "Tempo scaduto: ricomincia.");
      if (rec.tag !== f.tag || rec.wallet !== f.wallet || f.site !== SITE) return fail(res, 400, "Messaggio non coerente con la richiesta.");
      if (w.wallet && w.wallet !== f.wallet) return fail(res, 400, "Il wallet firmatario deve essere quello dell'accesso.");
      if ((rec.xid || null) !== (w.x ? w.x.id : null)) return fail(res, 400, "Sessione cambiata durante il collegamento: ricomincia.");
      const sig = R.decodeSig(b.firma);
      if (!sig) return fail(res, 400, "Firma non valida nel formato (base64, 64 byte).");
      if (!R.verifyEd25519(b.messaggio, sig, S.pubBytes(f.wallet))) return fail(res, 401, "La firma non corrisponde al wallet.");
      // freno persistente: massimo 3 $tag creati al giorno per IP
      const h = hip(req);
      const n = db.prepare("SELECT COUNT(*) AS n FROM claims_log WHERE ip_hash = ? AND at > ?").get(h, now() - 86400_000).n;
      if (n >= (conf.max_claims_per_ip_day || 3)) return fail(res, 429, "Limite giornaliero di nuovi $tag raggiunto da questa rete.");
      const t = iso(now());
      try {
        db.prepare("INSERT INTO tags (tag, wallet, nome, x_id, x_username, x_avatar, via, proof_message, proof_signature, ip_hash, creato_il, aggiornato_il) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
          .run(f.tag, f.wallet, clean(b.nome || (w.x && w.x.name) || "", 40), w.x ? w.x.id : null, w.x ? w.x.username : null, w.x && /^https:\/\/(pbs|abs)\.twimg\.com\//.test(w.x.avatar || "") ? w.x.avatar : null, w.wallet ? "wallet" : "x", b.messaggio, sig.toString("base64"), h, t, t);
      } catch (e) {
        if (/UNIQUE/.test(e.message)) return fail(res, 409, "$tag, wallet o account X già usati.");
        throw e;
      }
      db.prepare("INSERT INTO claims_log (ip_hash, wallet, tag, at) VALUES (?,?,?,?)").run(h, f.wallet, f.tag, now());
      return send(res, 200, { ok: true, tag: publicTag(tagByName(f.tag)) });
    }

    const w = (m === "POST" || p.startsWith("/api/tag/my") || p === "/api/tag/history") ? await who(req) : null;
    const mine = w && w.tag; // $tag dell'utente (se c'è)

    if (m === "POST" && p === "/api/tag/profile") {
      if (!mine) return fail(res, 401, "Serve il tuo $tag (accedi con il wallet o con X).");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      db.prepare("UPDATE tags SET nome = ?, aggiornato_il = ? WHERE tag = ?").run(clean(b.nome, 40), iso(now()), mine.tag);
      return send(res, 200, { ok: true, tag: publicTag(tagByName(mine.tag)) });
    }
    if (m === "POST" && p === "/api/tag/release") {
      if (!mine) return fail(res, 401, "Serve il tuo $tag (accedi con il wallet o con X).");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      if (R.normTag(b.conferma) !== mine.tag) return fail(res, 400, "Per conferma scrivi il tuo $tag.");
      db.prepare("DELETE FROM tags WHERE tag = ?").run(mine.tag);
      return send(res, 200, { ok: true });
    }

    if (m === "POST" && p === "/api/tag/requests") {
      if (!w.owner) return fail(res, 401, "Accedi con il wallet (o con X dopo aver collegato un $tag).");
      if (limited(ip, "req_new", 20, 600_000)) return fail(res, 429, "Troppe richieste create, riprova tra qualche minuto.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const cluster = clusterOf(b.cluster);
      const token = b.token === "SOL" ? "SOL" : b.token === "USDC" ? "USDC" : null;
      const a = R.amountProblem(token, b.importo); if (a.err) return fail(res, 400, a.err);
      const id = R.newId(), reference = S.newReference(), t = iso(now());
      db.prepare("INSERT INTO requests (id, reference, cluster, recipient_wallet, recipient_tag, token, importo, memo, creato_il, scade_il) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(id, reference, cluster, w.owner, mine ? mine.tag : null, token, a.atomic.toString(), clean(b.memo, 80), t, expiry(b.scadenza_ore));
      const r = publicRequest(db.prepare("SELECT * FROM requests WHERE id = ?").get(id));
      return send(res, 200, { ok: true, richiesta: r });
    }

    if (m === "POST" && p === "/api/tag/splits") {
      if (!w.owner) return fail(res, 401, "Accedi con il wallet (o con X dopo aver collegato un $tag).");
      if (limited(ip, "split_new", 10, 600_000)) return fail(res, 429, "Troppe divisioni create, riprova tra qualche minuto.");
      let b; try { b = await readJson(req); } catch (e) { return fail(res, e.code || 400, e.message); }
      const cluster = clusterOf(b.cluster);
      const token = b.token === "SOL" ? "SOL" : b.token === "USDC" ? "USDC" : null;
      if (!token) return fail(res, 400, "Token non supportato (SOL o USDC).");
      const parts = Array.isArray(b.persone) ? b.persone.slice(0, 21) : [];
      if (parts.length < 1 || parts.length > 20) return fail(res, 400, "Da 1 a 20 persone.");
      const rows = []; const seen = new Set(); let tot = 0n;
      for (const x of parts) {
        const tag = R.normTag(x && x.tag);
        const t = tagByName(tag);
        if (!t || t.stato !== "attivo") return fail(res, 400, "$" + (tag || "?") + " non esiste.");
        if (t.wallet === w.owner) return fail(res, 400, "Non aggiungere te stesso: la tua quota non serve chiederla.");
        if (seen.has(tag)) return fail(res, 400, "$" + tag + " compare due volte."); seen.add(tag);
        const a = R.amountProblem(token, x.importo); if (a.err) return fail(res, 400, "$" + tag + ": " + a.err);
        rows.push({ tag, atomic: a.atomic }); tot += a.atomic;
      }
      const sid = R.newId(), t = iso(now()), exp = expiry(b.scadenza_ore);
      const titolo = clean(b.titolo, 60) || "Conto diviso";
      db.exec("BEGIN");
      try {
        db.prepare("INSERT INTO splits (id, cluster, creator_wallet, creator_tag, titolo, token, totale, creato_il, scade_il) VALUES (?,?,?,?,?,?,?,?,?)").run(sid, cluster, w.owner, mine ? mine.tag : null, titolo, token, tot.toString(), t, exp);
        for (const r of rows) db.prepare("INSERT INTO requests (id, reference, cluster, recipient_wallet, recipient_tag, token, importo, memo, split_id, payer_tag, creato_il, scade_il) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
          .run(R.newId(), S.newReference(), cluster, w.owner, mine ? mine.tag : null, token, r.atomic.toString(), titolo, sid, r.tag, t, exp);
        db.exec("COMMIT");
      } catch (e) { db.exec("ROLLBACK"); throw e; }
      return send(res, 200, { ok: true, id: sid, link: "https://" + SITE + "/pay/tag/s/" + sid });
    }

    if (m === "POST" && (mt = /^\/api\/tag\/requests\/([a-z0-9]{10})\/annulla$/.exec(p))) {
      const r = db.prepare("SELECT * FROM requests WHERE id = ?").get(mt[1]);
      if (!r || !w.owner || r.recipient_wallet !== w.owner) return fail(res, 404, "Richiesta non trovata.");
      if (r.stato !== "aperta") return fail(res, 409, "La richiesta è " + r.stato + ".");
      db.prepare("UPDATE requests SET stato='annullata' WHERE id=?").run(r.id);
      return send(res, 200, { ok: true });
    }

    if (m === "GET" && p === "/api/tag/my/requests") {
      if (!w.owner) return fail(res, 401, "Accedi con il wallet o con X.");
      const rows = db.prepare("SELECT * FROM requests WHERE recipient_wallet = ? AND split_id IS NULL ORDER BY creato_il DESC LIMIT 30").all(w.owner);
      const splits = db.prepare("SELECT s.*, (SELECT COUNT(*) FROM requests r WHERE r.split_id = s.id) AS n, (SELECT COUNT(*) FROM requests r WHERE r.split_id = s.id AND r.stato='pagata') AS pagate FROM splits s WHERE creator_wallet = ? ORDER BY creato_il DESC LIMIT 20").all(w.owner);
      return send(res, 200, { ok: true, richieste: rows.map(publicRequest), divisioni: splits.map((s) => ({ id: s.id, titolo: s.titolo, token: s.token, totale: R.fromAtomic(s.totale, R.TOKENS[s.token].decimals), persone: s.n, pagate: s.pagate, creata: s.creato_il, cluster: s.cluster })) });
    }

    if (m === "GET" && p === "/api/tag/history") {
      if (!w.owner) return fail(res, 401, "Accedi con il wallet o con X.");
      if (limited(ip, "history", 6)) return fail(res, 429, "Storico richiesto troppe volte, riprova tra un minuto.");
      const cluster = clusterOf(url.searchParams.get("cluster"));
      const key = cluster + "|" + w.owner;
      let list = histCache.get(key);
      if (!list || list.t < now() - (conf.history_cache_ms ?? 30_000)) {
        try { list = { t: now(), v: await S.history(connection(cluster), w.owner, cluster, 15) }; histCache.set(key, list); }
        catch (e) { return fail(res, 502, "Rete Solana non raggiungibile, riprova tra poco."); }
      }
      const refs = db.prepare("SELECT id, reference, memo, split_id FROM requests WHERE recipient_wallet = ?").all(w.owner);
      const byRef = new Map(refs.map((r) => [r.reference, r]));
      const out = list.v.map((x) => {
        const r = x.keys.map((k) => byRef.get(k)).find(Boolean);
        const ct = x.controparte ? tagByWallet(x.controparte) : null;
        return { firma: x.signature, quando: x.time ? iso(x.time * 1000) : null, ok: x.ok, sol: R.fromAtomic(x.sol.replace("-", ""), 9), usdc: R.fromAtomic(x.usdc.replace("-", ""), 6), segno_sol: x.sol.startsWith("-") ? -1 : x.sol === "0" ? 0 : 1, segno_usdc: x.usdc.startsWith("-") ? -1 : x.usdc === "0" ? 0 : 1, commissione_rete: R.fromAtomic(x.fee, 9), controparte: x.controparte, controparte_tag: ct ? ct.tag : null, ztag: x.ztag || !!r, richiesta: r ? { id: r.id, memo: r.memo, split: r.split_id } : null };
      });
      return send(res, 200, { ok: true, wallet: w.owner, cluster, movimenti: out });
    }

    return fail(res, 404, "non trovato");
  };
}
