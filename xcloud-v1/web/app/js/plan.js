// xCLOUD — piano e abbonamento. Carta tramite Stripe Checkout (aperto da zdos-pay); USDC/SOL tramite Solana Pay verso la
// tesoreria ZDOS1.3: firmi nel tuo wallet, il piano si attiva quando il pagamento compare sulla blockchain.
import * as C from "./core.js";
import { S, t, api } from "./core.js";
import { h, $, toast, modal, field, fmtTime, copy, qrSvg } from "./ui.js";
import { route } from "./app.js";

const PRICE = { pro: 7, team: 12 };
const GB = (mb) => (mb >= 1024 ? mb / 1024 + " GB" : mb + " MB");
const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { day: "2-digit", month: "long", year: "numeric" });
const eur = (n) => n.toLocaleString(undefined, { style: "currency", currency: "EUR", minimumFractionDigits: n % 1 ? 2 : 0 });
const admin = () => S.ws.role === "owner" || S.ws.role === "admin";

// le funzioni elencate sono quelle che esistono davvero (vedi tests/billing-test.mjs e browser-e2e.py)
const FEATURES = {
  free: ["plan.f.core", "plan.f.free.lim"],
  pro: ["plan.f.pro.seats", "plan.f.pro.storage", "plan.f.pro.auto", "plan.f.pro.rotate"],
  team: ["plan.f.team.inc", "plan.f.team.storage", "plan.f.team.export", "plan.f.team.access"],
};

export async function viewPlan(v, arg) {
  $("#view").dataset.live = "0";
  const q = new URLSearchParams((location.hash.split("?")[1] || ""));
  let info;
  v.append(h("h1", null, t("plan.title")));
  const body = h("div", { class: "xc-stack" }, h("p", { class: "xc-small" }, t("ui.loading"))); v.append(body);
  try { info = await C.planInfo(); } catch (e) { body.textContent = ""; body.append(h("p", { class: "xc-note warn" }, e.message)); return; }
  body.textContent = "";
  if (q.get("esito") === "ok") {
    body.append(h("p", { class: "xc-note ok", role: "status" }, t("plan.cardok")));
    // il webhook di Stripe può arrivare dopo il ritorno: si riprova per un minuto
    let n = 0; const iv = setInterval(async () => { n++; try { const x = await C.planInfo(); if (x.plan !== "free" || n > 12 || !document.body.contains(body)) { clearInterval(iv); if (x.plan !== "free") route(true); } } catch {} }, 5000);
  }
  if (q.get("esito") === "annullato") body.append(h("p", { class: "xc-note" }, t("plan.cardcancel")));
  const cur = info.plan;
  // stato corrente
  const names = { free: t("plan.free"), pro: "Pro", team: "Team" };
  const L = info.limits, U = info.usage;
  const seatsTxt = cur === "free" ? t("plan.members", { n: U.members, max: L.members }) : t("plan.seatsused", { n: U.members, max: info.seats });
  body.append(h("section", { class: "xc-block" },
    h("h2", null, t("plan.current"), ": ", names[cur]),
    cur !== "free" ? h("p", null, t("plan.until", { d: fmtDay(info.until) })) : h("p", { class: "xc-small" }, t("plan.freenote")),
    h("ul", { class: "xc-small xc-plain" },
      h("li", null, seatsTxt),
      h("li", null, t("plan.storageused", { used: (U.storage / 1048576).toFixed(1) + " MB", max: GB(L.storageMB) })),
      h("li", null, t("plan.autoused", { n: U.automations, max: L.automations == null ? t("plan.unlimited") : L.automations })),
      h("li", null, t("plan.keyepoch", { n: info.epoch }))),
    info.periods.some((p) => p.src === "card") && admin() ? h("button", { class: "xc-btn sm", type: "button", onclick: manage }, t("plan.manage")) : null,
    info.periods.some((p) => p.src === "card") ? h("p", { class: "xc-small" }, t("plan.cancelnote")) : null));
  // listino
  const cards = h("div", { class: "xc-cards" });
  for (const id of ["free", "pro", "team"]) {
    const price = id === "free" ? t("plan.free") : eur(PRICE[id]);
    const seats = h("input", { class: "xc-in sm", type: "number", min: 1, max: 100, value: Math.max(1, U.members), "aria-label": t("plan.seats") });
    const months = h("select", { class: "xc-in sm", "aria-label": t("plan.months") }, [1, 2, 3, 6, 12].map((n) => h("option", { value: n }, t("plan.nmonths", { n }))));
    const mine = id === cur;
    cards.append(h("article", { class: "xc-auto" + (arg === id ? " xc-hl" : ""), id: "plan-" + id },
      h("div", { class: "xc-row sb" }, h("h3", null, names[id]), mine ? h("span", { class: "xc-chip" }, t("plan.yours")) : null),
      h("p", { class: "xc-price" }, price, id !== "free" ? h("small", null, " ", t("plan.permonth")) : null),
      h("ul", { class: "xc-small" }, FEATURES[id].map((k) => h("li", null, t(k)))),
      id === "free" ? null : !info.canBuy ? h("p", { class: "xc-small" }, t("plan.adminonly")) : h("div", { class: "xc-stack" },
        h("div", { class: "xc-row" }, field(t("plan.seats"), seats), field(t("plan.months"), months)),
        h("div", { class: "xc-row wrap" },
          info.card ? h("button", { class: "xc-btn pri sm", type: "button", onclick: () => card(id, +seats.value) }, t("plan.paycard")) : null,
          h("button", { class: "xc-btn sm" + (info.card ? "" : " pri"), type: "button", onclick: () => payCrypto(id, +seats.value, +months.value, "usdc") }, "USDC"),
          h("button", { class: "xc-btn sm", type: "button", onclick: () => payCrypto(id, +seats.value, +months.value, "sol") }, "SOL")),
        h("p", { class: "xc-small" }, t("plan.cardnote")))));
  }
  body.append(h("section", { class: "xc-block" }, h("h2", null, t("plan.choose")), cards,
    h("p", { class: "xc-small" }, t("plan.vat")),
    h("p", { class: "xc-small" }, t("plan.cryptonote")),
    h("p", { class: "xc-small" }, t("plan.withdraw"), " ", h("a", { href: "/legale/termini/", target: "_blank", rel: "noopener" }, t("set.terms")), " · ", h("a", { href: "/legale/rimborsi/", target: "_blank", rel: "noopener" }, t("plan.refunds")), " · ", h("a", { href: "/xcloud/prezzi/", target: "_blank", rel: "noopener" }, t("plan.pricing")))));
  // ordini recenti
  if (info.orders.length) body.append(h("section", { class: "xc-block" }, h("h2", null, t("plan.orders")), h("div", { class: "xc-list" }, info.orders.map((o) => h("div", { class: "xc-li" },
    h("span", { class: "xc-li-t" }, o.plan.toUpperCase() + " · " + t("plan.seatsn", { n: o.seats }) + " · " + t("plan.nmonths", { n: o.months }) + " · " + o.amount + " " + o.asset.toUpperCase(), h("div", { class: "xc-small" }, fmtTime(o.created))),
    h("span", { class: "xc-chip" }, t("plan.st." + (o.status === "pending" && o.expires + 3600000 < Date.now() ? "expired" : o.status))),
    o.status === "pending" && o.expires > Date.now() ? h("button", { class: "xc-btn xs", type: "button", onclick: () => orderModal(o) }, t("plan.resume")) : null)))));

  async function card(plan, seats) {
    try { const r = await api("POST", "/ws/" + S.ws.id + "/checkout/card", { plan, seats }); location.href = r.url; }
    catch (e) { toast(e.message, "err"); }
  }
  async function manage() {
    try { const r = await api("POST", "/ws/" + S.ws.id + "/portal"); location.href = r.url; }
    catch (e) { toast(e.message, "err"); }
  }
  async function payCrypto(plan, seats, months, asset) {
    try { const r = await api("POST", "/ws/" + S.ws.id + "/checkout/crypto", { plan, seats, months, asset }); orderModal(r.order); }
    catch (e) { toast(e.message, "err"); }
  }
}

// Richiesta Solana Pay: QR + link. Il pagamento lo firmi tu nel tuo wallet; qui si controlla solo la blockchain (sola lettura).
export function orderModal(o) {
  const st = h("p", { class: "xc-note", role: "status" }, t("plan.waiting"));
  const left = h("span", null);
  let stop = false;
  const upd = () => { const s = Math.max(0, Math.round((o.expires - Date.now()) / 1000)); left.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  upd(); const tick = setInterval(upd, 1000);
  async function poll() {
    if (stop) return;
    try {
      const r = await api("GET", "/ws/" + S.ws.id + "/orders/" + o.id);
      if (r.order.status === "paid") { stop = true; clearInterval(tick); st.className = "xc-note ok"; st.textContent = t("plan.paid"); toast(t("plan.paid")); setTimeout(() => { $("#modal").hidden = true; document.body.classList.remove("noscroll"); route(true); }, 1800); return; }
      if (r.order.status === "expired") { stop = true; clearInterval(tick); st.className = "xc-note warn"; st.textContent = t("plan.expired"); return; }
    } catch (e) { st.textContent = e.message; }
    setTimeout(poll, 7000);
  }
  poll();
  const close = modal(t("plan.paywith", { asset: o.asset.toUpperCase() }), h("div", { class: "xc-stack" },
    h("p", null, h("b", null, o.amount + " " + o.asset.toUpperCase()), " · ", o.plan.toUpperCase(), " · ", t("plan.seatsn", { n: o.seats }), " · ", t("plan.nmonths", { n: o.months }), " (", eur(o.eurCents / 100), ")"),
    h("div", { class: "xc-qr" }, qrSvg(o.url, 220)),
    h("div", { class: "xc-row wrap" }, h("a", { class: "xc-btn pri sm", href: o.url }, t("inv.openwallet")), h("button", { class: "xc-btn sm", type: "button", onclick: () => copy(o.url) }, t("pay.copylink"))),
    h("code", { class: "xc-code" }, o.url),
    h("p", { class: "xc-small" }, t("plan.treasury"), ": ", h("span", { class: "mono" }, o.treasury)),
    h("p", { class: "xc-small" }, t("plan.quotefixed"), " ", left),
    st,
    h("p", { class: "xc-small" }, t("plan.cryptonote"))));
  const obs = new MutationObserver(() => { if ($("#modal").hidden) { stop = true; clearInterval(tick); obs.disconnect(); } });
  obs.observe($("#modal"), { attributes: true, attributeFilter: ["hidden"] });
  return close;
}
