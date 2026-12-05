// zdos-pay · estensione xCLOUD (abbonamenti Pro/Team con carta). Solo aggiunte: non tocca verifica metodo, Shop né ZDESK Pro.
// Le sessioni Checkout nascono da chiamate interne di zdos-xcloud (127.0.0.1); la chiave Stripe resta qui, mai in xCLOUD.
// © 2026 ZDOS1.3 · P.IVA 11040550961
const WS_RE = /^ws_[A-Za-z0-9_-]{6,40}$/;
const DAY = 86400000;
export const XCLOUD_PLANS = {
  pro: { name: "xCLOUD Pro", cents: 700 },
  team: { name: "xCLOUD Team", cents: 1200 },
};
export const XCLOUD_RETURN = "https://x-zdos.it/xcloud/app/#/plan";
const TERMS_NOTE = "Abbonamento mensile con rinnovo automatico fino a disdetta (anche prima del rinnovo, dalla gestione abbonamento in xCLOUD). Hai diritto di recesso entro 14 giorni dall'acquisto, che esercitati scrivendo al contatto indicato in https://x-zdos.it/legale/rimborsi/ ; se hai chiesto l'avvio immediato del servizio, il rimborso è proporzionale al servizio già usato. Termini: https://x-zdos.it/legale/termini/ (sezione 12).";

export function createXcloud({ db, now, log, stripe, restrictedKey, send, readBody, isInternal }) {
  const iso = (ms) => new Date(ms).toISOString();

  function subRef(obj) { // il campo è obj.subscription (API fino al 2025-03) o obj.parent.subscription_details.subscription (API recenti)
    if (typeof obj.subscription === "string") return obj.subscription;
    const p = obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.subscription;
    return typeof p === "string" ? p : null;
  }

  // ---- webhook: ritorna una stringa se l'evento è di xCLOUD, null se non lo è (il flusso esistente prosegue invariato) ----
  function applyEvent(ev, obj) {
    if (ev.type === "checkout.session.completed" && obj.mode === "subscription" && obj.metadata && obj.metadata.xcloud === "1") {
      const s = db.prepare("SELECT ws, piano, posti FROM xcloud_sessioni WHERE session_id=?").get(obj.id);
      if (!s) return "xcloud_sessione_sconosciuta";
      if (obj.payment_status !== "paid" && obj.payment_status !== "no_payment_required") return "xcloud_in_attesa_pagamento";
      const sub = typeof obj.subscription === "string" ? obj.subscription : null;
      if (!sub) return "xcloud_senza_abbonamento";
      const plan = XCLOUD_PLANS[s.piano];
      if (!plan || Number(obj.amount_total) !== plan.cents * s.posti || String(obj.currency).toLowerCase() !== "eur") return "xcloud_importo_non_corrispondente";
      const cus = typeof obj.customer === "string" ? obj.customer : null;
      db.prepare(`INSERT INTO xcloud_abbonamenti (subscription_id, ws, piano, posti, fino_al, stato, customer_id, creato_il, aggiornato_il, livemode)
        VALUES (?,?,?,?,?, 'attivo', ?, ?, ?, ?)
        ON CONFLICT(subscription_id) DO UPDATE SET stato='attivo', customer_id=COALESCE(excluded.customer_id, xcloud_abbonamenti.customer_id), aggiornato_il=excluded.aggiornato_il,
          fino_al=MAX(xcloud_abbonamenti.fino_al, excluded.fino_al)`)
        .run(sub, s.ws, s.piano, s.posti, iso(now() + 33 * DAY), cus, iso(now()), iso(now()), ev.livemode ? 1 : 0);
      return "xcloud_attivato";
    }
    if (ev.type === "invoice.paid") {
      const sub = subRef(obj);
      const r = sub && db.prepare("SELECT subscription_id, fino_al FROM xcloud_abbonamenti WHERE subscription_id=?").get(sub);
      if (!r) return null;
      let end = null;
      const lines = obj.lines && Array.isArray(obj.lines.data) ? obj.lines.data : [];
      for (const l of lines) if (l && l.period && Number.isFinite(l.period.end)) end = Math.max(end || 0, l.period.end * 1000);
      const until = end != null ? end + 2 * DAY : now() + 33 * DAY;
      db.prepare("UPDATE xcloud_abbonamenti SET fino_al=?, stato='attivo', aggiornato_il=? WHERE subscription_id=?")
        .run(iso(Math.max(until, Date.parse(r.fino_al) || 0)), iso(now()), sub);
      return "xcloud_rinnovato";
    }
    if (ev.type === "customer.subscription.deleted" && obj.id) {
      const r = db.prepare("SELECT fino_al FROM xcloud_abbonamenti WHERE subscription_id=?").get(obj.id);
      if (!r) return null;
      db.prepare("UPDATE xcloud_abbonamenti SET stato='disdetto', fino_al=?, aggiornato_il=? WHERE subscription_id=?")
        .run(iso(Math.min(Date.parse(r.fino_al) || now(), now())), iso(now()), obj.id);
      return "xcloud_disdetto";
    }
    return null;
  }

  function active(ws) {
    return db.prepare("SELECT subscription_id, piano, posti, fino_al, stato FROM xcloud_abbonamenti WHERE ws=? AND fino_al>? ORDER BY fino_al DESC").all(ws, iso(now()));
  }

  async function body(req, max = 2048) { try { return JSON.parse((await readBody(req, max)).toString("utf8")); } catch { return null; } }

  // ---- rotte interne (solo localhost; nginx risponde 404 su /api/pay/internal/) ----
  async function route(req, res, p, m, url) {
    if (!p.startsWith("/api/pay/internal/xcloud")) return false;
    if (!isInternal(req)) { send(res, 404, { ok: false }); return true; }
    if (m === "GET" && p === "/api/pay/internal/xcloud") {
      const ws = url.searchParams.get("ws") || "";
      if (!WS_RE.test(ws)) { send(res, 400, { ok: false }); return true; }
      send(res, 200, { ok: true, subs: active(ws) });
      return true;
    }
    const rk = restrictedKey();
    if (!rk) { send(res, 503, { ok: false, errore: "chiave mancante" }); return true; }
    if (m === "POST" && p === "/api/pay/internal/xcloud/session") {
      const b = await body(req);
      const plan = b && XCLOUD_PLANS[b.plan];
      const seats = b && b.seats;
      if (!b || !plan || !WS_RE.test(String(b.ws || "")) || !Number.isInteger(seats) || seats < 1 || seats > 100) { send(res, 400, { ok: false, errore: "parametri non validi" }); return true; }
      const meta = { xcloud: "1", ws: b.ws, plan: b.plan, seats: String(seats) };
      const params = {
        mode: "subscription", locale: "it", client_reference_id: b.ws,
        line_items: { 0: { quantity: seats, price_data: { currency: "eur", unit_amount: plan.cents, recurring: { interval: "month" }, product_data: { name: plan.name + " · per utente, al mese · ZDOS1.3" } } } },
        success_url: XCLOUD_RETURN + "?esito=ok", cancel_url: XCLOUD_RETURN + "?esito=annullato",
        expires_at: Math.floor(now() / 1000) + 60 * 60,
        billing_address_collection: "auto",
        custom_text: { submit: { message: TERMS_NOTE } },
        metadata: meta, subscription_data: { metadata: meta, description: plan.name + " · workspace " + b.ws },
      };
      try {
        const cs = await stripe(rk, "/v1/checkout/sessions", params);
        db.prepare("INSERT OR REPLACE INTO xcloud_sessioni (session_id, ws, piano, posti, creato_il, livemode) VALUES (?,?,?,?,?,?)").run(cs.id, b.ws, b.plan, seats, iso(now()), cs.livemode ? 1 : 0);
        send(res, 200, { ok: true, url: cs.url, session_id: cs.id, livemode: !!cs.livemode });
      } catch (e) {
        log("xcloud/session errore:", String(e && e.message).slice(0, 200));
        send(res, 502, { ok: false, errore: "stripe: " + String(e && e.message).slice(0, 120) });
      }
      return true;
    }
    if (m === "POST" && p === "/api/pay/internal/xcloud/expire") {
      const b = await body(req);
      const sid = b && String(b.session_id || "");
      if (!sid || !db.prepare("SELECT 1 FROM xcloud_sessioni WHERE session_id=?").get(sid)) { send(res, 404, { ok: false }); return true; }
      try { await stripe(rk, "/v1/checkout/sessions/" + sid + "/expire", {}); send(res, 200, { ok: true }); }
      catch (e) { send(res, 502, { ok: false, errore: String(e.message).slice(0, 100) }); }
      return true;
    }
    if (m === "POST" && p === "/api/pay/internal/xcloud/portal") { // gestione abbonamento (disdetta, metodo di pagamento): serve il permesso "Customer portal" sulla chiave ristretta
      const b = await body(req);
      const ws = b && String(b.ws || "");
      if (!WS_RE.test(ws)) { send(res, 400, { ok: false }); return true; }
      const r = db.prepare("SELECT customer_id FROM xcloud_abbonamenti WHERE ws=? AND customer_id IS NOT NULL ORDER BY aggiornato_il DESC LIMIT 1").get(ws);
      if (!r) { send(res, 404, { ok: false, errore: "nessun abbonamento con carta per questo workspace" }); return true; }
      try {
        const s = await stripe(rk, "/v1/billing_portal/sessions", { customer: r.customer_id, return_url: XCLOUD_RETURN });
        send(res, 200, { ok: true, url: s.url });
      } catch (e) {
        log("xcloud/portal errore:", String(e && e.message).slice(0, 200));
        send(res, 502, { ok: false, errore: "portale non disponibile" });
      }
      return true;
    }
    send(res, 404, { ok: false });
    return true;
  }
  return { applyEvent, route, active };
}
