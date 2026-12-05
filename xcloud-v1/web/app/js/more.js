// xCLOUD — tempo, fatture Solana Pay, registro verificabile, assistente AI, impostazioni, notifiche.
import * as C from "./core.js";
import { S, t, K, E, api, put, del, newId, live } from "./core.js";
import { h, $, toast, modal, confirmBox, field, fmtDate, fmtTime, dur, download, copy, md, qrSvg } from "./ui.js";
import { route, projects, tasks, projName, logout, updateTop, loadMembers, quickTask } from "./app.js";

const prefs = () => S.ws.state.setting.prefs || {};
const csvCell = (v) => { const s = String(v ?? ""); return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

// ---------------- tempo ----------------
export function viewTime(v) {
  const entries = live(S.ws.state.time).sort((a, b) => b.start - a.start);
  const running = entries.filter((e) => !e.end);
  const range = h("select", { class: "xc-in sm", onchange: () => draw() }, [["7", "time.r7"], ["30", "time.r30"], ["all", "time.rall"]].map(([x, k]) => h("option", { value: x }, t(k))));
  const list = h("div");
  function inRange() { const r = range.value; if (r === "all") return entries; const from = Date.now() - Number(r) * 86400000; return entries.filter((e) => e.start >= from); }
  function draw() {
    list.textContent = "";
    const es = inRange();
    const tot = es.reduce((a, e) => a + ((e.end || Date.now()) - e.start), 0);
    const byProj = {}; es.forEach((e) => { const k = projName(e.project) || "—"; byProj[k] = (byProj[k] || 0) + ((e.end || Date.now()) - e.start); });
    list.append(h("p", null, t("time.total"), ": ", h("b", null, dur(tot))), h("div", { class: "xc-meta" }, Object.entries(byProj).map(([k, ms]) => h("span", { class: "xc-chip" }, k + " · " + dur(ms)))),
      h("div", { class: "xc-list" }, es.map((e) => { const tk = S.ws.state.task[e.task]; return h("div", { class: "xc-li" }, h("span", { class: "xc-li-t" }, tk ? h("a", { href: "#/task/" + tk.id }, tk.title) : (e.note || "—")), h("span", { class: "xc-small" }, fmtTime(e.start)), h("b", null, e.end ? dur(e.end - e.start) : "▶ " + dur(Date.now() - e.start)), h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.delete"), onclick: async () => { if (await confirmBox(t("time.delq"))) { await del("time", e.id); route(true); } } }, "✕")); })));
  }
  draw();
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("time.title")), h("div", { class: "xc-row" }, h("button", { class: "xc-btn sm", type: "button", onclick: manual }, "+ ", t("time.manual")), h("button", { class: "xc-btn pri sm", type: "button", onclick: exportCsv }, t("time.csv")))),
    running.length ? h("div", { class: "xc-note" }, t("time.running"), " ", running.map((e) => h("button", { class: "xc-btn xs warn", type: "button", onclick: async () => { await put("time", e.id, { end: Date.now() }); route(true); } }, "■ ", S.ws.state.task[e.task]?.title || e.note || "—"))) : null,
    h("div", { class: "xc-toolbar" }, range), list);
  function manual() {
    const task = h("select", { class: "xc-in" }, h("option", { value: "" }, "—"), tasks().map((x) => h("option", { value: x.id }, x.title)));
    const day = h("input", { class: "xc-in", type: "date", value: E.romeDay() });
    const mins = h("input", { class: "xc-in", type: "number", min: 1, max: 1440, value: 30 });
    const note = h("input", { class: "xc-in", maxlength: 200 });
    modal(t("time.manual"), h("div", { class: "xc-stack" }, field(t("time.task"), task), h("div", { class: "xc-row2" }, field(t("time.day"), day), field(t("time.minutes"), mins)), field(t("time.note"), note)), [{ label: t("ui.save"), kind: "pri", fn: async () => { const st = new Date(day.value + "T09:00:00").getTime(); const tk = S.ws.state.task[task.value]; await put("time", newId("tm"), { task: task.value, project: tk?.project || "", start: st, end: st + Number(mins.value) * 60000, user: S.me.id, note: note.value }); route(true); } }]);
  }
  function exportCsv() {
    const rows = [["data", "inizio", "fine", "minuti", "progetto", "task", "nota", "utente"]];
    for (const e of inRange().filter((x) => x.end)) rows.push([new Date(e.start).toISOString().slice(0, 10), new Date(e.start).toISOString(), new Date(e.end).toISOString(), Math.round((e.end - e.start) / 60000), projName(e.project), S.ws.state.task[e.task]?.title || "", e.note || "", e.user || ""]);
    download("xcloud-tempo-" + E.romeDay() + ".csv", new Blob(["\ufeff" + rows.map((r) => r.map(csvCell).join(";")).join("\n")], { type: "text/csv;charset=utf-8" }));
  }
}

// ---------------- fatture con Solana Pay ----------------
export function viewInvoices(v) {
  const invs = live(S.ws.state.invoice).sort((a, b) => (b.created || 0) - (a.created || 0));
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("nav.invoices")), h("button", { class: "xc-btn pri sm", type: "button", onclick: () => invoiceEditor() }, "+ ", t("inv.new"))), h("p", { class: "xc-note" }, t("inv.note")));
  if (!invs.length) v.append(h("div", { class: "xc-empty" }, h("p", null, t("inv.empty"))));
  v.append(h("div", { class: "xc-cards" }, invs.map((i) => h("article", { class: "xc-auto" }, h("div", { class: "xc-row sb" }, h("b", null, i.number + " · " + (i.client || "—")), h("span", { class: "xc-chip " + (i.status === "paid" ? "okc" : "") }, t("inv.st." + (i.status || "open")))), h("p", null, h("b", null, i.total + " " + i.token), " · ", h("span", { class: "xc-small" }, fmtDate(new Date(i.created).toISOString()))), h("div", { class: "xc-row" }, h("button", { class: "xc-btn xs", type: "button", onclick: () => showInvoice(i) }, t("ui.open")))))));
}
function invoiceEditor() {
  const n = live(S.ws.state.invoice).length + 1;
  const num = h("input", { class: "xc-in", value: new Date().getFullYear() + "-" + String(n).padStart(3, "0") });
  const client = h("input", { class: "xc-in", maxlength: 120 });
  const token = h("select", { class: "xc-in" }, h("option", { value: "USDC" }, "USDC"), h("option", { value: "SOL" }, "SOL"));
  const wallet = h("input", { class: "xc-in mono", value: prefs().wallet || "", placeholder: t("pay.wallet") });
  const items = [{ desc: "", qty: 1, price: "" }];
  const rows = h("div", { class: "xc-stack" });
  const totEl = h("b");
  function total() { return +items.reduce((a, x) => a + Number(x.qty || 0) * Number(String(x.price).replace(",", ".") || 0), 0).toFixed(6); }
  function draw() { rows.textContent = ""; items.forEach((x, i) => rows.append(h("div", { class: "xc-condrow" }, h("input", { class: "xc-in sm", placeholder: t("inv.desc"), value: x.desc, oninput: (e) => { x.desc = e.target.value; } }), h("input", { class: "xc-in sm", type: "number", min: 0, step: "any", value: x.qty, "aria-label": t("inv.qty"), oninput: (e) => { x.qty = e.target.value; totEl.textContent = total(); } }), h("input", { class: "xc-in sm", inputmode: "decimal", placeholder: t("inv.price"), value: x.price, oninput: (e) => { x.price = e.target.value; totEl.textContent = total(); } }), h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.remove"), onclick: () => { items.splice(i, 1); draw(); } }, "✕")))); totEl.textContent = total(); }
  draw();
  modal(t("inv.new"), h("div", { class: "xc-stack" }, h("div", { class: "xc-row2" }, field(t("inv.number"), num), field("Token", token)), field(t("inv.client"), client), field(t("pay.wallet"), wallet, t("pay.noncustodial")), h("h3", null, t("inv.items")), rows, h("button", { class: "xc-btn xs", type: "button", onclick: () => { items.push({ desc: "", qty: 1, price: "" }); draw(); } }, "+ ", t("inv.additem")), h("p", null, t("inv.total"), ": ", totEl, " ", h("span", { class: "xc-small" }, t("inv.nofiscal")))),
    [{ label: t("ui.save"), kind: "pri", fn: async () => {
      try {
        const tot = total(); if (!(tot > 0)) throw new Error(t("inv.zero"));
        if (!E.isSolAddress(wallet.value.trim())) throw new Error(t("pay.badwallet"));
        const reference = E.b58enc(K.randomBytes(32));
        const url = E.solanaPayUrl({ recipient: wallet.value.trim(), amount: tot, token: token.value, reference, label: (S.ws.name || "xCLOUD").slice(0, 40), message: t("inv.word") + " " + num.value });
        const id = newId("inv");
        await put("invoice", id, { number: num.value, client: client.value, items: items.filter((x) => x.desc || x.price), total: tot, token: token.value, wallet: wallet.value.trim(), reference, url, status: "open", created: Date.now() });
        if (!prefs().wallet) await put("setting", "prefs", { wallet: wallet.value.trim() });
        setTimeout(() => showInvoice(S.ws.state.invoice[id]), 50);
      } catch (e) { toast(e.message, "err"); return false; }
    } }]);
}
function showInvoice(i) {
  const st = h("p", { class: "xc-small", role: "status" });
  const body = h("div", { class: "xc-stack xc-inv" },
    h("p", null, h("b", null, t("inv.word") + " " + i.number), " · ", i.client || ""),
    h("table", { class: "xc-table" }, h("tbody", null, (i.items || []).map((x) => h("tr", null, h("td", null, x.desc), h("td", null, x.qty + " × " + x.price), h("td", null, +(x.qty * Number(String(x.price).replace(",", "."))).toFixed(6)))), h("tr", null, h("td", null, h("b", null, t("inv.total"))), h("td"), h("td", null, h("b", null, i.total + " " + i.token))))),
    i.status === "paid" ? h("p", { class: "xc-note ok" }, t("inv.paid"), " ", h("a", { href: "https://solscan.io/tx/" + i.paidSig, target: "_blank", rel: "noopener" }, i.paidSig.slice(0, 10) + "…")) : h("div", { class: "xc-qr" }, qrSvg(i.url, 220)),
    h("code", { class: "xc-code" }, i.url),
    h("div", { class: "xc-row wrap" }, h("button", { class: "xc-btn xs", type: "button", onclick: () => copy(i.url) }, t("inv.copylink")), h("a", { class: "xc-btn xs", href: i.url }, t("inv.openwallet")),
      i.status !== "paid" ? h("button", { class: "xc-btn xs pri", type: "button", onclick: async () => { st.textContent = t("inv.checking"); try { const p = await C.findPayment(i); if (p) { await put("invoice", i.id, { status: "paid", paidSig: p.sig, paidAt: Date.now() }); st.textContent = t("inv.paid"); toast(t("inv.paid")); } else st.textContent = t("inv.notyet"); } catch (e) { st.textContent = e.message; } } }, t("inv.check")) : null,
      h("button", { class: "xc-btn xs danger", type: "button", onclick: async () => { if (await confirmBox(t("inv.delq"))) { await del("invoice", i.id); $("#modal").hidden = true; route(true); } } }, t("ui.delete"))),
    st, h("p", { class: "xc-small" }, t("inv.howcheck")));
  modal(t("inv.word") + " " + i.number, body);
}

// ---------------- registro verificabile ----------------
export async function viewAudit(v) {
  $("#view").dataset.live = "0";
  const ws = S.ws;
  v.append(h("h1", null, t("nav.audit")), h("p", { class: "xc-lead" }, t("audit.lead")),
    h("div", { class: "xc-note " + (ws.chainOk ? "ok" : "warn") }, ws.chainOk ? t("audit.chainok", { n: ws.seq }) : t("audit.chainko", { at: ws.chainErr || "?" })),
    h("p", { class: "xc-small mono" }, t("audit.head"), ": ", ws.headHash.slice(0, 16), "…"),
    ws.role === "owner" || ws.role === "admin" ? h("div", { class: "xc-row wrap" }, h("button", { class: "xc-btn sm", type: "button", onclick: exportLog }, t("audit.export")), h("span", { class: "xc-small" }, t("audit.exportteam"))) : null);
  async function exportLog() {
    try {
      const b = await C.exportAudit();
      const day = E.romeDay();
      const csv = ["seq;ora;autore;entita;id;azione;campi;titolo;hash"].concat(b.rows.flatMap((r) => (r.entities.length ? r.entities : [{ entity: "", id: "", action: r.decrypted ? "" : "non-decifrabile", fields: [], title: "" }]).map((e) => [r.seq, r.time, r.author, e.entity, e.id, e.action, e.fields.join(","), String(e.title).replace(/[;\n\r"]/g, " "), r.hash].join(";")))).join("\n");
      download("xcloud-registro-" + ws.id + "-" + day + ".csv", new Blob([csv], { type: "text/csv" }));
      download("xcloud-registro-" + ws.id + "-" + day + ".json", new Blob([JSON.stringify(b, null, 1)], { type: "application/json" }));
      toast(b.chainOk ? t("audit.exportok") : t("audit.exportko"), b.chainOk ? "" : "err");
    } catch (e) { toast(e.message, "err"); }
  }
  const box = h("div", { class: "xc-cards" }, h("p", { class: "xc-small" }, t("ui.loading"))); v.append(box);
  try {
    const r = await api("GET", "/ws/" + ws.id + "/audit");
    box.textContent = "";
    if (!r.days.length) box.append(h("p", { class: "xc-small" }, t("audit.empty")));
    for (const d of r.days) {
      const anchor = r.anchors.find((a) => a.day === d.day);
      const res = h("p", { class: "xc-small", role: "status" });
      box.append(h("article", { class: "xc-auto" }, h("div", { class: "xc-row sb" }, h("b", null, d.day), h("span", { class: "xc-small" }, t("audit.ops", { n: d.n }) + " · seq " + d.a + "–" + d.b)),
        anchor ? h("p", { class: "xc-small" }, "⚓ ", t("audit.anchored"), " ", h("a", { href: "https://solscan.io/tx/" + anchor.sig, target: "_blank", rel: "noopener" }, anchor.sig.slice(0, 10) + "…")) : null,
        h("div", { class: "xc-row wrap" },
          h("button", { class: "xc-btn xs", type: "button", onclick: async () => { res.textContent = t("audit.verifying"); const out = await verifyDay(d.day); res.textContent = out.ok ? t("audit.dayok", { root: out.root.slice(0, 16) }) : t("audit.dayko") + " " + (out.why || ""); res.className = "xc-small " + (out.ok ? "okt" : "err"); } }, t("audit.verify")),
          !anchor && (ws.role === "owner" || ws.role === "admin") ? h("button", { class: "xc-btn xs pri", type: "button", onclick: () => anchorDay(d.day, res) }, "⚓ ", t("audit.anchor")) : null,
          anchor ? h("button", { class: "xc-btn xs", type: "button", onclick: async () => { res.textContent = t("audit.verifying"); try { const m = await C.verifyMemo(anchor.sig, anchor.root); res.textContent = m.found ? (m.ok ? t("audit.memook", { slot: m.slot }) : t("audit.memoko")) : t("audit.memonf"); } catch (e) { res.textContent = e.message; } } }, t("audit.checkchain")) : null),
        res));
    }
  } catch (e) { box.textContent = ""; box.append(h("p", { class: "xc-note warn" }, e.message)); }
}
// Ricalcola la radice di Merkle dagli hash della catena verificata in locale e la confronta con il server.
async function verifyDay(day) {
  await C.sync();
  const local = S.ws.hashes.filter((x) => E.romeDay(new Date(x.ts)) === day).map((x) => x.hash);
  const r = await api("GET", "/ws/" + S.ws.id + "/audit?day=" + day);
  const root = await K.merkleRoot(local);
  if (!S.ws.chainOk) return { ok: false, why: t("audit.chainbroken") };
  if (JSON.stringify(local) !== JSON.stringify(r.leaves)) return { ok: false, why: t("audit.leavesdiff") };
  return { ok: root === r.root, root, why: root === r.root ? "" : t("audit.rootdiff") };
}
async function anchorDay(day, res) {
  const out = await verifyDay(day);
  if (!out.ok) { res.textContent = t("audit.dayko"); return; }
  const memo = "xCLOUD|" + S.ws.id + "|" + day + "|" + out.root;
  const addr = S.me.kind === "sol" ? S.me.id.slice(4) : "";
  modal(t("audit.anchor"), h("div", { class: "xc-stack" }, h("p", null, t("audit.anchorexp")), h("code", { class: "xc-code" }, memo), h("p", { class: "xc-small" }, t("audit.anchorcost")), !addr ? h("p", { class: "xc-note warn" }, t("audit.needwallet")) : null),
    addr ? [{ label: t("audit.sign"), kind: "pri", fn: async () => {
      try {
        res.textContent = t("audit.waitwallet");
        const sig = await C.signAndSendMemo(addr, memo);
        await api("POST", "/ws/" + S.ws.id + "/anchors", { day, root: out.root, sig });
        toast(t("audit.anchoredok")); route(true);
      } catch (e) { res.textContent = /reject|denied|cancel/i.test(e.message) ? t("audit.cancelled") : e.message; }
    } }] : []);
}

// ---------------- assistente AI ----------------
export function viewAI(v) {
  $("#view").dataset.live = "0";
  const out = h("div", { class: "xc-ai-out" });
  const proj = h("select", { class: "xc-in" }, h("option", { value: "" }, t("tasks.allproj")), projects().map((p) => h("option", { value: p.id }, p.name)));
  const goal = h("textarea", { class: "xc-in", rows: 3, placeholder: t("ai.goalph") });
  const brief = h("textarea", { class: "xc-in", rows: 3, placeholder: t("ai.docph") });
  async function ask(task, text, after) {
    if (!(await confirmBox(t("ai.consent")))) return;
    out.textContent = t("ai.thinking");
    try {
      const r = await api("POST", "/ws/" + S.ws.id + "/ai", { task, text, lang: C.lang() });
      out.textContent = "";
      out.append(h("p", { class: "xc-note" }, r.label, r.degraded ? " · " + t("ai.degraded") : ""), md(r.text), after ? after(r) : null);
    } catch (e) { out.textContent = e.message; }
  }
  v.append(h("h1", null, t("nav.ai")), h("p", { class: "xc-note" }, t("ai.privacy")),
    h("section", { class: "xc-block" }, h("h2", null, t("ai.summary")), field(t("tasks.project"), proj), h("button", { class: "xc-btn pri sm", type: "button", onclick: () => {
      const ts = tasks().filter((x) => !proj.value || x.project === proj.value);
      if (!ts.length) return toast(t("ai.notasks"), "err");
      const text = (proj.value ? "Progetto: " + projName(proj.value) + "\n" : "") + ts.slice(0, 80).map((x) => `- [${x.status}] ${x.title} (priorità ${x.priority || "med"}${x.due ? ", scadenza " + x.due : ""})`).join("\n");
      ask("summary", text);
    } }, t("ai.go"))),
    h("section", { class: "xc-block" }, h("h2", null, t("ai.breakdown")), goal, h("button", { class: "xc-btn pri sm", type: "button", onclick: () => { if (!goal.value.trim()) return; ask("breakdown", goal.value.trim(), (r) => {
      const items = r.text.split("\n").filter((l) => /^\s*(?:[-*]|\d+[.)])\s+/.test(l)).map((l) => l.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "").replace(/\*\*/g, "").trim()).filter(Boolean).slice(0, 15);
      if (!items.length) return null;
      return h("button", { class: "xc-btn sm", type: "button", onclick: async () => {
        const pid = newId("t");
        const ch = [{ e: "task", id: pid, set: { title: goal.value.trim().slice(0, 200), status: "todo", priority: "med", project: proj.value, created: Date.now(), source: t("ai.label") } }];
        items.forEach((it, i) => ch.push({ e: "task", id: newId("t"), set: { title: it.slice(0, 200), status: "todo", priority: "med", parent: pid, project: proj.value, created: Date.now() + i, source: t("ai.label") } }));
        await C.change(ch); toast(t("ai.created", { n: items.length })); location.hash = "#/task/" + pid;
      } }, t("ai.createtasks", { n: items.length }));
    }); } }, t("ai.go"))),
    h("section", { class: "xc-block" }, h("h2", null, t("ai.doc")), brief, h("button", { class: "xc-btn pri sm", type: "button", onclick: () => { if (!brief.value.trim()) return; ask("doc", brief.value.trim(), (r) => h("button", { class: "xc-btn sm", type: "button", onclick: async () => { const id = newId("d"); await put("doc", id, { title: brief.value.trim().slice(0, 80), body: r.text + "\n\n---\n_" + r.label + "_", tasks: [], ai: true, updated: Date.now() }); location.hash = "#/doc/" + id; } }, t("ai.savedoc"))); } }, t("ai.go"))),
    out);
}

// ---------------- notifiche ----------------
export function viewNotifs(v) {
  const ns = live(S.ws.state.notif).sort((a, b) => (b.at || 0) - (a.at || 0));
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("nav.notifs")), ns.some((n) => !n.read) ? h("button", { class: "xc-btn sm", type: "button", onclick: async () => { await C.change(ns.filter((n) => !n.read).map((n) => ({ e: "notif", id: n.id, set: { read: true } }))); route(true); } }, t("notif.readall")) : null));
  if (!ns.length) v.append(h("div", { class: "xc-empty" }, h("p", null, t("notif.empty"))));
  v.append(h("div", { class: "xc-list" }, ns.map((n) => h("div", { class: "xc-li notif" + (n.read ? "" : " unread") },
    h("span", { class: "xc-ico", "aria-hidden": "true" }, n.kind === "pay" ? "◎" : n.kind === "x" ? "𝕏" : "•"),
    h("div", { class: "xc-li-t" }, h("div", null, n.text), h("div", { class: "xc-small" }, fmtTime(n.at || 0)),
      n.link ? h("div", { class: "xc-row wrap" }, h("a", { class: "xc-btn xs", href: n.link, target: n.kind === "x" ? "_blank" : null, rel: "noopener" }, n.kind === "x" ? t("notif.openx") : t("inv.openwallet")), h("button", { class: "xc-btn xs", type: "button", onclick: () => copy(n.link) }, t("ui.copy")), n.kind === "pay" ? h("button", { class: "xc-btn xs", type: "button", onclick: () => modal("Solana Pay", h("div", { class: "xc-qr" }, qrSvg(n.link, 220))) }, "QR") : null) : null),
    !n.read ? h("button", { class: "xc-icon", type: "button", "aria-label": t("notif.read"), onclick: async () => { await put("notif", n.id, { read: true }); route(true); } }, "✓") : null))));
}

// ---------------- impostazioni ----------------
export async function viewSettings(v) {
  $("#view").dataset.live = "0";
  const ws = S.ws; const admin = ws.role === "owner" || ws.role === "admin";
  const name = h("input", { class: "xc-in", value: ws.name, maxlength: 60, disabled: !admin });
  const wallet = h("input", { class: "xc-in mono", value: prefs().wallet || "", placeholder: t("pay.wallet") });
  const langSel = h("select", { class: "xc-in", onchange: (e) => C.setLang(e.target.value) }, [["it", "Italiano"], ["en", "English"]].map(([c, l]) => h("option", { value: c, selected: C.lang() === c }, l)));
  const inv = h("input", { class: "xc-in", placeholder: t("set.inviteph") });
  const role = h("select", { class: "xc-in sm" }, h("option", { value: "member" }, t("role.member")), h("option", { value: "admin" }, t("role.admin")));
  const mbox = h("div", { class: "xc-list" });
  async function drawMembers() { mbox.textContent = ""; for (const m of await loadMembers()) mbox.append(h("div", { class: "xc-li" }, h("span", { class: "xc-li-t" }, m.label || m.uid), h("span", { class: "xc-chip" }, t("role." + m.role)), admin && m.role !== "owner" ? h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.remove"), onclick: () => removeMember(m) }, "✕") : null)); }
  async function removeMember(m) {
    let rot = false; try { rot = (await C.planInfo()).limits.rotation; } catch {}
    const plain = async () => { try { await api("DELETE", "/ws/" + ws.id + "/members/" + encodeURIComponent(m.uid)); toast(t("set.removed")); drawMembers(); } catch (e) { toast(e.message, "err"); } };
    if (!rot) { if (await confirmBox(t("set.removeq") + " " + t("set.rotatepro"))) await plain(); return; }
    modal(t("set.removetitle"), h("div", { class: "xc-stack" }, h("p", null, t("set.removerot")), h("p", { class: "xc-small" }, t("set.rotatenote"))), [
      { label: t("ui.cancel") },
      { label: t("set.removeonly"), fn: plain },
      { label: t("set.removeandrotate"), kind: "pri", fn: async () => { try { await C.rotateKey(m.uid); toast(t("set.rotated")); route(true); } catch (e) { toast(e.message, "err"); return false; } } }]);
  }
  drawMembers();
  const addPass = h("input", { class: "xc-in", type: "password", autocomplete: "new-password", placeholder: t("key.passph") });
  v.append(h("h1", null, t("nav.settings")),
    h("section", { class: "xc-block" }, h("h2", null, t("set.ws")), field(t("ui.name"), name), admin ? h("button", { class: "xc-btn sm", type: "button", onclick: async () => { await C.renameWorkspace(name.value.trim() || ws.name); updateTop(); toast(t("ui.saved")); } }, t("ui.save")) : null,
      h("p", { class: "xc-small" }, t("set.role"), ": ", t("role." + ws.role), " · ID ", ws.id)),
    h("section", { class: "xc-block" }, h("h2", null, t("set.members")), mbox, admin ? h("div", { class: "xc-stack" }, h("div", { class: "xc-row" }, inv, role), h("button", { class: "xc-btn sm pri", type: "button", onclick: async () => { try { const u = await C.inviteMember(inv.value.trim(), role.value); toast(t("set.invited", { who: u.label })); inv.value = ""; drawMembers(); } catch (e) { toast(e.message, "err"); } } }, t("set.invite")), h("p", { class: "xc-small" }, t("set.invitenote"))) : null),
    h("section", { class: "xc-block" }, h("h2", null, t("set.pay")), field(t("pay.wallet"), wallet, t("pay.noncustodial")), h("button", { class: "xc-btn sm", type: "button", onclick: async () => { if (wallet.value && !E.isSolAddress(wallet.value.trim())) return toast(t("pay.badwallet"), "err"); await put("setting", "prefs", { wallet: wallet.value.trim() }); toast(t("ui.saved")); } }, t("ui.save"))),
    h("section", { class: "xc-block" }, h("h2", null, t("set.lang")), langSel),
    h("section", { class: "xc-block" }, h("h2", null, t("set.security")),
      h("p", { class: "xc-small" }, t("set.keyinfo"), " ", Object.keys(S.keyring.wraps).map((k) => t("set.wrap." + k)).join(" + ")),
      !S.keyring.wraps.pass ? h("div", { class: "xc-stack" }, field(t("set.addpass"), addPass), h("button", { class: "xc-btn sm", type: "button", onclick: async () => {
        try { if (addPass.value.length < 10) throw new Error(t("key.short")); const sig = S.me.kind === "sol" ? await C.walletSignKey(S.me.id.slice(4)) : null; const { masterRaw } = await C.unlockKeyring(S.keyring, { walletSig: sig }); const k = await C.addWrap(S.keyring, masterRaw, { pass: addPass.value }); await api("PUT", "/me/keyring", { keyring: k }); S.keyring = k; toast(t("ui.saved")); route(true); } catch (e) { toast(e.message, "err"); }
      } }, t("set.addpassbtn"))) : null,
      admin ? h("div", { class: "xc-stack" }, h("p", { class: "xc-small" }, t("plan.keyepoch", { n: ws.epoch }), " · ", t("set.rotatenote")), h("button", { class: "xc-btn sm", type: "button", onclick: async () => {
        let rot = false; try { rot = (await C.planInfo()).limits.rotation; } catch {}
        if (!rot) return toast(t("set.rotatepro"), "err");
        if (!(await confirmBox(t("set.rotateq")))) return;
        try { await C.rotateKey(null); toast(t("set.rotated")); route(true); } catch (e) { toast(e.message, "err"); }
      } }, t("set.rotate"))) : null,
      admin ? h("div", { class: "xc-stack" }, field(t("set.access"), h("select", { class: "xc-in", onchange: async (e) => { try { await api("PUT", "/ws/" + ws.id + "/access", { access: e.target.value }); toast(t("ui.saved")); } catch (er) { toast(er.message, "err"); e.target.value = "any"; } } }, [["any", t("set.access.any")], ["x", t("set.access.x")], ["wallet", t("set.access.wallet")]].map(([c, l]) => h("option", { value: c, selected: (ws.meta.access || "any") === c }, l))), t("set.accessnote"))) : null,
      h("div", { class: "xc-row wrap" }, h("button", { class: "xc-btn sm", type: "button", onclick: async () => { await C.forgetDevice(); toast(t("set.forgot")); location.reload(); } }, t("set.forget")), h("button", { class: "xc-btn sm", type: "button", onclick: logout }, t("ui.logout")))),
    h("section", { class: "xc-block" }, h("h2", null, t("set.data")),
      h("button", { class: "xc-btn sm", type: "button", onclick: () => { const st = {}; for (const [k, m] of Object.entries(ws.state)) st[k] = live(m).map(({ _t, ...x }) => x); download("xcloud-" + ws.id + "-" + E.romeDay() + ".json", new Blob([JSON.stringify({ workspace: ws.name, exported: new Date().toISOString(), data: st }, null, 1)], { type: "application/json" })); } }, t("set.export")),
      h("p", { class: "xc-small" }, t("set.exportnote")),
      ws.role === "owner" ? h("button", { class: "xc-btn sm danger", type: "button", onclick: async () => { if (!(await confirmBox(t("set.delwsq", { name: ws.name })))) return; await api("DELETE", "/ws/" + ws.id); await C.resetLocal(ws.id); localStorage.removeItem("xc.ws." + S.me.id); location.reload(); } }, t("set.delws")) : h("button", { class: "xc-btn sm", type: "button", onclick: async () => { if (!(await confirmBox(t("set.leaveq")))) return; await api("DELETE", "/ws/" + ws.id + "/members/" + encodeURIComponent(S.me.id)); location.reload(); } }, t("set.leave"))),
    h("p", { class: "xc-small" }, "xCLOUD v1 · ZDOS1.3 · P.IVA 11040550961 · ", h("a", { href: "/legale/termini/" }, t("set.terms")), " · ", h("a", { href: "/legale/privacy/" }, t("auth.privacy"))));
}
