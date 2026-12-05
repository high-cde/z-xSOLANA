// xCLOUD — automazioni visuali e moduli pubblici.
import * as C from "./core.js";
import { S, t, E, api } from "./core.js";
import { h, $, toast, modal, confirmBox, field, fmtTime, copy } from "./ui.js";
import { route } from "./app.js";

const TRIG = E.TRIGGERS.filter((x) => x !== "manual");
const FIELDS = {
  status: ["task.title", "task.priority", "task.project", "task.assignee", "task.due"],
  cron: ["today", "now"],
  webhook: ["payload.type", "payload.text", "payload.amount", "payload.email"],
  form: ["fields.email", "fields.nome", "fields.messaggio", "form.title"],
};
function trigSummary(tr) {
  if (tr.type === "status") return t("auto.t.status") + (tr.from ? " " + t("auto.from") + " " + t("status." + tr.from) : "") + (tr.to ? " → " + t("status." + tr.to) : "");
  if (tr.type === "cron") return t("auto.t.cron") + " · " + tr.cron;
  if (tr.type === "form") return t("auto.t.form") + (tr.form ? "" : " · " + t("auto.anyform"));
  return t("auto.t." + tr.type);
}

export async function viewAutomations(v) {
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("nav.auto")), canAdmin() ? h("button", { class: "xc-btn pri sm", type: "button", onclick: () => { sessionStorage.removeItem("xc.tpl"); location.hash = "#/automation/new"; } }, "+ ", t("auto.new")) : null),
    h("p", { class: "xc-note" }, t("auto.privacy")));
  const box = h("div", { class: "xc-cards" }, h("p", { class: "xc-small" }, t("ui.loading")));
  v.append(box);
  $("#view").dataset.live = "0";
  try {
    const list = await C.loadAutomations();
    box.textContent = "";
    if (!list.length) box.append(h("div", { class: "xc-empty" }, h("p", null, t("auto.empty")), h("div", { class: "xc-row" }, TEMPLATES.map((tp) => h("button", { class: "xc-btn sm", type: "button", onclick: () => { sessionStorage.setItem("xc.tpl", JSON.stringify(tp.def())); location.hash = "#/automation/new"; } }, t(tp.k))))));
    for (const a of list) box.append(h("article", { class: "xc-auto" + (a.enabled ? "" : " off") },
      h("div", { class: "xc-row sb" }, h("b", null, a.def.name), h("label", { class: "xc-switch" }, h("input", { type: "checkbox", checked: a.enabled, disabled: !canAdmin(), "aria-label": t("auto.enabled"), onchange: async (e) => { try { await api("PUT", "/ws/" + S.ws.id + "/automations/" + a.id, { enabled: e.target.checked }); toast(e.target.checked ? t("auto.on") : t("auto.off")); C.loadAutomations(); } catch (er) { toast(er.message, "err"); } } }), h("span", null))),
      flow(a.def),
      h("div", { class: "xc-row sb" }, h("span", { class: "xc-small" }, a.last ? (a.last.ok ? "✓ " : "✕ ") + t("auto.lastrun") + " " + fmtTime(a.last.at) : t("auto.never")), h("a", { class: "xc-btn sm", href: "#/automation/" + a.id }, t("ui.open")))));
  } catch (e) { box.textContent = ""; box.append(h("p", { class: "xc-note warn" }, S.online ? e.message : t("auto.needonline"))); }
}
const canAdmin = () => S.ws.role === "owner" || S.ws.role === "admin";
function flow(def) {
  return h("div", { class: "xc-flow" },
    h("div", { class: "xc-node trig" }, h("small", null, t("auto.when")), trigSummary(def.trigger)),
    def.conditions.length ? h("div", { class: "xc-node cond" }, h("small", null, t("auto.if")), def.conditions.map((c) => c.field + " " + t("op." + c.op) + " " + (c.value ?? "")).join(" · ")) : null,
    def.actions.map((a) => h("div", { class: "xc-node act" }, h("small", null, t("auto.then")), t("act." + a.type))));
}
const TEMPLATES = [
  { k: "tpl.review", def: () => ({ name: t("tpl.review"), trigger: { type: "status", to: "review" }, conditions: [], actions: [{ type: "notify", text: "In revisione: {{task.title}}" }] }) },
  { k: "tpl.daily", def: () => ({ name: t("tpl.daily"), trigger: { type: "cron", cron: "0 9 * * 1-5" }, conditions: [], actions: [{ type: "create_task", title: "Stand-up {{today}}", status: "todo", priority: "med", due_in_days: 0 }] }) },
  { k: "tpl.hook", def: () => ({ name: t("tpl.hook"), trigger: { type: "webhook" }, conditions: [], actions: [{ type: "create_task", title: "{{payload.text}}", status: "todo", priority: "high" }, { type: "notify", text: "Nuovo evento webhook" }] }) },
  { k: "tpl.done", def: () => ({ name: t("tpl.done"), trigger: { type: "status", to: "done" }, conditions: [], actions: [{ type: "x_draft", text: "Completato: {{task.title}} #xCLOUD" }] }) },
];

export async function viewAutomation(v, id) {
  $("#view").dataset.live = "0";
  let a = null;
  if (id !== "new") { await C.loadAutomations().catch(() => {}); a = S.automations.find((x) => x.id === id); if (!a) { v.append(h("p", { class: "xc-note" }, t("auto.notfound"))); return; } }
  const tpl = id === "new" ? sessionStorage.getItem("xc.tpl") : null;
  const def = structuredClone(a ? a.def : (tpl ? JSON.parse(tpl) : { name: "", trigger: { type: "status", to: "done" }, conditions: [], actions: [{ type: "notify", text: "{{task.title}}" }] }));
  const ro = !canAdmin();
  let forms = [];
  try { forms = (await api("GET", "/ws/" + S.ws.id + "/forms")).forms; } catch {}
  const wrap = h("div");
  function draw() {
    wrap.textContent = "";
    const name = h("input", { class: "xc-in", value: def.name, maxlength: 80, placeholder: t("auto.nameph"), oninput: (e) => { def.name = e.target.value; } });
    const ttype = h("select", { class: "xc-in", onchange: (e) => { def.trigger = { type: e.target.value }; if (def.trigger.type === "cron") def.trigger.cron = "0 9 * * 1-5"; draw(); } }, TRIG.map((x) => h("option", { value: x, selected: x === def.trigger.type }, t("auto.t." + x))));
    const tcfg = h("div", { class: "xc-stack" });
    const tr = def.trigger;
    if (tr.type === "status") {
      const sel = (k) => h("select", { class: "xc-in", onchange: (e) => { tr[k] = e.target.value || undefined; } }, h("option", { value: "" }, t("auto.any")), E.STATUSES.map((s) => h("option", { value: s, selected: tr[k] === s }, t("status." + s))));
      tcfg.append(h("div", { class: "xc-row2" }, field(t("auto.from"), sel("from")), field(t("auto.to"), sel("to"))), h("p", { class: "xc-small" }, t("auto.statusnote")));
    } else if (tr.type === "cron") {
      const presets = [["*/5 * * * *", "cron.5m"], ["0 * * * *", "cron.h"], ["0 9 * * *", "cron.d9"], ["0 9 * * 1-5", "cron.wd9"], ["0 9 * * 1", "cron.mon"]];
      const cron = h("input", { class: "xc-in mono", value: tr.cron || "", oninput: (e) => { tr.cron = e.target.value; } });
      tcfg.append(field(t("auto.cron"), cron, t("auto.cronhint")), h("div", { class: "xc-row wrap" }, presets.map(([c, k]) => h("button", { class: "xc-btn xs", type: "button", onclick: () => { tr.cron = c; cron.value = c; } }, t(k)))));
    } else if (tr.type === "form") {
      tcfg.append(field(t("auto.form"), h("select", { class: "xc-in", onchange: (e) => { tr.form = e.target.value || undefined; } }, h("option", { value: "" }, t("auto.anyform")), forms.map((f) => h("option", { value: f.id, selected: tr.form === f.id }, f.def.title)))));
    } else if (tr.type === "webhook") {
      tcfg.append(a?.hook ? h("div", { class: "xc-stack" }, h("p", { class: "xc-small" }, t("auto.hookurl")), h("code", { class: "xc-code" }, a.hook), h("div", { class: "xc-row" }, h("button", { class: "xc-btn xs", type: "button", onclick: () => copy(a.hook) }, t("ui.copy")), h("button", { class: "xc-btn xs", type: "button", onclick: () => copy("curl -X POST -H 'Content-Type: application/json' -d '{\"text\":\"Ciao da curl\"}' " + a.hook) }, t("auto.copycurl"))), h("p", { class: "xc-small" }, t("auto.hooknote"))) : h("p", { class: "xc-small" }, t("auto.hooksave")));
    }
    const conds = h("div", { class: "xc-stack" });
    def.conditions.forEach((c, i) => {
      const dl = "dl-" + i;
      conds.append(h("div", { class: "xc-condrow" },
        h("input", { class: "xc-in sm", value: c.field, list: dl, placeholder: t("auto.field"), oninput: (e) => { c.field = e.target.value; } }), h("datalist", { id: dl }, (FIELDS[tr.type] || []).map((f) => h("option", { value: f }))),
        h("select", { class: "xc-in sm", onchange: (e) => { c.op = e.target.value; } }, E.OPS.map((o) => h("option", { value: o, selected: c.op === o }, t("op." + o)))),
        h("input", { class: "xc-in sm", value: c.value ?? "", placeholder: t("auto.value"), oninput: (e) => { c.value = e.target.value; } }),
        h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.remove"), onclick: () => { def.conditions.splice(i, 1); draw(); } }, "✕")));
    });
    const acts = h("div", { class: "xc-stack" });
    def.actions.forEach((x, i) => acts.append(actionEditor(x, i)));
    const addAct = h("select", { class: "xc-in sm", "aria-label": t("auto.addact"), onchange: (e) => { if (!e.target.value) return; def.actions.push(defaultAction(e.target.value)); draw(); } }, h("option", { value: "" }, "+ " + t("auto.addact")), E.ACTIONS.map((x) => h("option", { value: x }, t("act." + x))));
    wrap.append(
      field(t("ui.name"), name),
      h("div", { class: "xc-block trig" }, h("h2", null, "1 · ", t("auto.when")), ttype, tcfg),
      h("div", { class: "xc-arrow", "aria-hidden": "true" }, "↓"),
      h("div", { class: "xc-block cond" }, h("h2", null, "2 · ", t("auto.if"), " ", h("span", { class: "xc-small" }, t("auto.optional"))), conds, h("button", { class: "xc-btn xs", type: "button", onclick: () => { def.conditions.push({ field: (FIELDS[tr.type] || ["task.title"])[0], op: "eq", value: "" }); draw(); } }, "+ ", t("auto.addcond")), h("p", { class: "xc-small" }, t("auto.vars"))),
      h("div", { class: "xc-arrow", "aria-hidden": "true" }, "↓"),
      h("div", { class: "xc-block act" }, h("h2", null, "3 · ", t("auto.then")), acts, def.actions.length < 8 ? addAct : null));
    if (ro) wrap.querySelectorAll("input,select,button,textarea").forEach((el) => { el.disabled = true; });
  }
  function actionEditor(x, i) {
    const f = (k, label, attrs = {}, hint) => field(label, h(attrs.tag || "input", { class: "xc-in", value: x[k] ?? "", ...attrs, tag: null, oninput: (e) => { x[k] = e.target.value; } }, attrs.tag === "textarea" ? (x[k] ?? "") : null), hint);
    const sel = (k, label, opts, lab) => field(label, h("select", { class: "xc-in", onchange: (e) => { x[k] = e.target.value; } }, opts.map((o) => h("option", { value: o, selected: x[k] === o }, lab ? lab(o) : o))));
    const body = h("div", { class: "xc-stack" });
    if (x.type === "create_task") body.append(f("title", t("ui.title"), {}, t("auto.tplhint")), f("desc", t("tasks.desc"), { tag: "textarea", rows: 2 }), h("div", { class: "xc-row2" }, sel("status", t("tasks.status"), E.STATUSES, (s) => t("status." + s)), sel("priority", t("tasks.prio"), E.PRIORITIES, (p) => t("prio." + p))), f("due_in_days", t("auto.duein"), { type: "number", min: 0, max: 365 }));
    if (x.type === "update_task") body.append(f("task_id", t("auto.taskid"), {}, t("auto.taskidhint")), h("div", { class: "xc-row2" }, sel("status", t("tasks.status"), ["", ...E.STATUSES], (s) => s ? t("status." + s) : "—"), sel("priority", t("tasks.prio"), ["", ...E.PRIORITIES], (p) => p ? t("prio." + p) : "—")), f("comment", t("auto.comment"), { tag: "textarea", rows: 2 }));
    if (x.type === "webhook") body.append(f("url", "URL https", { type: "url", placeholder: "https://…" }), f("body", t("auto.whbody"), { tag: "textarea", rows: 2 }), h("p", { class: "xc-small" }, t("auto.whnote")));
    if (x.type === "solana_pay") body.append(f("wallet", t("pay.wallet"), { class: "xc-in mono", placeholder: "Solana address" }), h("div", { class: "xc-row2" }, f("amount", t("pay.amount"), { inputmode: "decimal" }), sel("token", "Token", ["USDC", "SOL"])), f("label", t("pay.label")), f("message", t("pay.message")), h("p", { class: "xc-small" }, t("pay.noncustodial")));
    if (x.type === "notify") body.append(f("text", t("auto.text"), { tag: "textarea", rows: 2 }));
    if (x.type === "x_draft") body.append(f("text", t("auto.xtext"), { tag: "textarea", rows: 3, maxlength: 280 }), h("p", { class: "xc-small" }, t("auto.xnote")));
    return h("div", { class: "xc-actbox" }, h("div", { class: "xc-row sb" }, h("b", null, (i + 1) + ". " + t("act." + x.type)), h("div", { class: "xc-row" }, i > 0 ? h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.up"), onclick: () => { def.actions.splice(i - 1, 0, def.actions.splice(i, 1)[0]); draw(); } }, "↑") : null, h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.remove"), onclick: () => { def.actions.splice(i, 1); draw(); } }, "✕"))), body);
  }
  function defaultAction(type) {
    const w = C.live(S.ws.state.setting).find((s) => s.id === "prefs")?.wallet || "";
    return { create_task: { type, title: "", status: "todo", priority: "med" }, update_task: { type, task_id: "{{task.id}}" }, webhook: { type, url: "" }, solana_pay: { type, wallet: w, amount: "", token: "USDC", label: "" }, notify: { type, text: "" }, x_draft: { type, text: "" } }[type];
  }
  draw();
  const runsBox = h("div", { class: "xc-stack" });
  async function loadRuns() {
    if (!a) return; runsBox.textContent = "";
    try {
      const r = await api("GET", "/ws/" + S.ws.id + "/automations/" + a.id + "/runs");
      if (!r.runs.length) runsBox.append(h("p", { class: "xc-small" }, t("auto.norun")));
      for (const x of r.runs) runsBox.append(h("details", { class: "xc-run " + (x.ok ? "ok" : "ko") }, h("summary", null, (x.ok ? "✓ " : "✕ ") + fmtTime(x.at) + " · " + t("auto.t." + x.trigger)), h("ul", null, x.steps.map((s) => h("li", null, (s.ok ? "✓ " : "✕ ") + (t("act." + s.type) !== "act." + s.type ? t("act." + s.type) : s.type) + " — " + s.info)))));
    } catch (e) { runsBox.append(h("p", { class: "xc-small" }, e.message)); }
  }
  async function save() {
    try {
      E.validateAutomation(def);
      const r = a ? await api("PUT", "/ws/" + S.ws.id + "/automations/" + a.id, { def }) : await api("POST", "/ws/" + S.ws.id + "/automations", { def });
      toast(t("ui.saved")); await C.loadAutomations();
      sessionStorage.removeItem("xc.tpl");
      location.hash = "#/automation/" + r.automation.id; if (a) route();
    } catch (e) { toast(e.message, "err"); }
  }
  v.append(h("a", { href: "#/auto", class: "xc-back" }, "← ", t("nav.auto")), h("h1", null, a ? def.name : t("auto.new")), wrap,
    !ro ? h("div", { class: "xc-row xc-sticky" }, h("button", { class: "xc-btn pri", type: "button", onclick: save }, t("ui.save")),
      a ? h("button", { class: "xc-btn", type: "button", onclick: async () => { try { const r = await api("POST", "/ws/" + S.ws.id + "/automations/" + a.id + "/run", { event: { type: "manual" } }); toast(r.run.ok ? t("auto.ranok") : t("auto.ranko"), r.run.ok ? "" : "err"); loadRuns(); setTimeout(() => C.sync(), 500); } catch (e) { toast(e.message, "err"); } } }, "▶ ", t("auto.runnow")) : null,
      a ? h("button", { class: "xc-btn danger", type: "button", onclick: async () => { if (!(await confirmBox(t("auto.delq")))) return; await api("DELETE", "/ws/" + S.ws.id + "/automations/" + a.id); await C.loadAutomations(); location.hash = "#/auto"; } }, t("ui.delete")) : null) : h("p", { class: "xc-note" }, t("auto.ro")),
    a ? h("section", { class: "xc-sec" }, h("div", { class: "xc-row sb" }, h("h2", null, t("auto.runs")), h("button", { class: "xc-btn xs", type: "button", onclick: loadRuns }, "↻")), runsBox) : null);
  loadRuns();
}

// ---------------- moduli ----------------
export async function viewForms(v) {
  $("#view").dataset.live = "0";
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("nav.forms")), canAdmin() ? h("button", { class: "xc-btn pri sm", type: "button", onclick: () => formEditor() }, "+ ", t("forms.new")) : null), h("p", { class: "xc-note" }, t("forms.note")));
  const box = h("div", { class: "xc-cards" }); v.append(box);
  try {
    const { forms } = await api("GET", "/ws/" + S.ws.id + "/forms");
    if (!forms.length) box.append(h("div", { class: "xc-empty" }, h("p", null, t("forms.empty"))));
    for (const f of forms) box.append(h("article", { class: "xc-auto" + (f.enabled ? "" : " off") }, h("div", { class: "xc-row sb" }, h("b", null, f.def.title), h("span", { class: "xc-small" }, t("forms.subs", { n: f.submissions }))),
      h("code", { class: "xc-code" }, f.url),
      h("div", { class: "xc-row wrap" }, h("button", { class: "xc-btn xs", type: "button", onclick: () => copy(f.url) }, t("ui.copy")), h("a", { class: "xc-btn xs", href: f.url, target: "_blank", rel: "noopener" }, t("ui.open")),
        canAdmin() ? h("button", { class: "xc-btn xs", type: "button", onclick: () => formEditor(f) }, t("ui.edit")) : null,
        canAdmin() ? h("button", { class: "xc-btn xs", type: "button", onclick: async () => { await api("PUT", "/ws/" + S.ws.id + "/forms/" + f.id, { enabled: !f.enabled }); route(true); } }, f.enabled ? t("forms.close") : t("forms.open")) : null,
        canAdmin() ? h("button", { class: "xc-btn xs danger", type: "button", onclick: async () => { if (!(await confirmBox(t("forms.delq")))) return; await api("DELETE", "/ws/" + S.ws.id + "/forms/" + f.id); route(true); } }, t("ui.delete")) : null)));
  } catch (e) { box.append(h("p", { class: "xc-note warn" }, S.online ? e.message : t("auto.needonline"))); }
}
function formEditor(f) {
  const def = structuredClone(f ? f.def : { title: "", intro: "", thanks: "", priority: "med", fields: [{ name: "nome", label: "Nome", type: "text", required: true }, { name: "email", label: "Email", type: "email", required: true }, { name: "messaggio", label: "Messaggio", type: "textarea", required: false }] });
  const box = h("div", { class: "xc-stack" });
  function draw() {
    box.textContent = "";
    box.append(field(t("ui.title"), h("input", { class: "xc-in", value: def.title, maxlength: 120, oninput: (e) => { def.title = e.target.value; } })),
      field(t("forms.intro"), h("textarea", { class: "xc-in", rows: 2, oninput: (e) => { def.intro = e.target.value; } }, def.intro || "")),
      h("h3", null, t("forms.fields")),
      def.fields.map((x, i) => h("div", { class: "xc-condrow" },
        h("input", { class: "xc-in sm", value: x.label, placeholder: t("forms.label"), oninput: (e) => { x.label = e.target.value; if (!f) x.name = slug(e.target.value) || "campo" + i; } }),
        h("select", { class: "xc-in sm", onchange: (e) => { x.type = e.target.value; draw(); } }, ["text", "textarea", "email", "number", "date", "select"].map((ty) => h("option", { value: ty, selected: x.type === ty }, t("ft." + ty)))),
        x.type === "select" ? h("input", { class: "xc-in sm", value: (x.options || []).join(", "), placeholder: t("forms.options"), oninput: (e) => { x.options = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); } }) : null,
        h("label", { class: "xc-check1" }, h("input", { type: "checkbox", checked: x.required, onchange: (e) => { x.required = e.target.checked; } }), " ", t("forms.req")),
        h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.remove"), onclick: () => { def.fields.splice(i, 1); draw(); } }, "✕"))),
      h("button", { class: "xc-btn xs", type: "button", onclick: () => { def.fields.push({ name: "campo" + (def.fields.length + 1), label: "", type: "text", required: false }); draw(); } }, "+ ", t("forms.addfield")),
      field(t("forms.thanks"), h("input", { class: "xc-in", value: def.thanks || "", oninput: (e) => { def.thanks = e.target.value; } })),
      h("p", { class: "xc-small" }, t("forms.encnote")));
  }
  draw();
  modal(f ? t("ui.edit") : t("forms.new"), box, [{ label: t("ui.save"), kind: "pri", fn: async () => { try { def.fields.forEach((x, i) => { if (!/^[a-z][a-z0-9_]{0,30}$/.test(x.name)) x.name = "campo" + (i + 1); }); if (f) await api("PUT", "/ws/" + S.ws.id + "/forms/" + f.id, { def }); else await api("POST", "/ws/" + S.ws.id + "/forms", { def }); toast(t("ui.saved")); route(true); } catch (e) { toast(e.message, "err"); return false; } } }]);
}
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "c$1").slice(0, 30);
