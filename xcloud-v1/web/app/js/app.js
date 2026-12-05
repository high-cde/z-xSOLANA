// xCLOUD by ZDOS — app v1 (ZDOS1.3). Viste e flussi.
import * as C from "./core.js";
import { S, t, K, E, api, put, del, newId, live } from "./core.js";
import { h, $, toast, modal, confirmBox, field, fmtDate, fmtTime, dur, download, copy, md, qrSvg } from "./ui.js";
import { viewAutomations, viewAutomation, viewForms } from "./auto.js";
import { viewTime, viewInvoices, viewAudit, viewAI, viewSettings, viewNotifs } from "./more.js";
import { viewPlan } from "./plan.js";

const ST = E.STATUSES, PR = E.PRIORITIES;
export const stLabel = (s) => t("status." + s), prLabel = (p) => t("prio." + p);
export const projects = () => live(S.ws.state.project).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
export const tasks = () => live(S.ws.state.task);
export const projName = (id) => S.ws.state.project[id]?.name || "";
const ui = { proj: localStorage.getItem("xc.proj") || "", view: localStorage.getItem("xc.tview") || "kanban", q: "", month: null };

// ---------------- avvio ----------------
async function boot() {
  await C.initI18n();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try { await C.loadMe(); }
  catch (e) {
    if (e.status === 401) return showAuth();
    const c = await C.cachedMe(); if (!c) return showAuth(t("auth.offline"));
  }
  if (!S.keyring) return showKeySetup();
  const p = await C.rememberedPriv();
  if (p) { S.priv = p; return enterApp(); }
  showUnlock();
}
function screen(id) { ["boot", "auth", "app"].forEach((x) => { $("#" + x).hidden = x !== id; }); }

function showAuth(note) {
  screen("auth");
  const box = $("#authBox"); box.textContent = "";
  box.append(
    h("h1", null, "xCLOUD ", h("span", null, "by ZDOS")),
    h("p", { class: "xc-lead" }, t("auth.lead")),
    note ? h("p", { class: "xc-note warn" }, note) : null,
    h("div", { class: "xc-auth-actions", "data-firma-box": "" },
      h("button", { class: "xc-btn pri wide", type: "button", "data-zdos-firma": "" }, t("auth.wallet")),
      h("div", { class: "xc-wlist", "data-firma-wallets": "" }),
      h("p", { class: "xc-small", "data-firma-status": "", role: "status" })),
    h("a", { class: "xc-btn wide", href: "/auth/x/login?next=" + encodeURIComponent("/xcloud/app/") }, t("auth.x")),
    h("ul", { class: "xc-points" }, ["auth.p1", "auth.p2", "auth.p3"].map((k) => h("li", null, t(k)))),
    h("p", { class: "xc-small" }, h("a", { href: "/xcloud/" }, t("auth.about")), " · ", h("a", { href: "/legale/privacy/" }, t("auth.privacy"))));
  if (window.ZDOSFirma) window.ZDOSFirma.mount(box.querySelector("[data-firma-box]"), (err) => { if (!err) setTimeout(() => location.reload(), 300); });
}

function showKeySetup() {
  screen("auth");
  const box = $("#authBox"); box.textContent = "";
  const isSol = S.me.kind === "sol";
  const pass = h("input", { class: "xc-in", type: "password", autocomplete: "new-password", minlength: 10, placeholder: t("key.passph") });
  const pass2 = h("input", { class: "xc-in", type: "password", autocomplete: "new-password", placeholder: t("key.pass2") });
  const remember = h("input", { type: "checkbox", checked: true });
  const status = h("p", { class: "xc-small", role: "status" });
  async function go(useWallet) {
    try {
      const p = pass.value;
      if (!useWallet || p) { if (p.length < 10) throw new Error(t("key.short")); if (p !== pass2.value) throw new Error(t("key.mismatch")); }
      status.textContent = t("key.creating");
      const walletSig = useWallet ? await C.walletSignKey(S.me.id.slice(4)) : null;
      const { keyring, priv } = await C.createKeyring({ walletSig, pass: p || null });
      await api("PUT", "/me/keyring", { keyring });
      S.keyring = keyring; S.priv = priv;
      if (remember.checked) await C.rememberDevice(priv);
      await C.loadMe();
      enterApp(true);
    } catch (e) { status.textContent = e.message; status.className = "xc-small err"; }
  }
  box.append(
    h("h1", null, t("key.title")),
    h("p", { class: "xc-lead" }, t("key.lead")),
    h("p", { class: "xc-note" }, t("key.warn")),
    isSol ? h("button", { class: "xc-btn pri wide", type: "button", onclick: () => go(true) }, t("key.wallet")) : null,
    isSol ? h("p", { class: "xc-small" }, t("key.walletnote")) : null,
    field(isSol ? t("key.passopt") : t("key.pass"), pass), field(t("key.pass2"), pass2),
    h("label", { class: "xc-check1" }, remember, " ", t("key.remember")),
    h("button", { class: "xc-btn " + (isSol ? "" : "pri ") + "wide", type: "button", onclick: () => go(false) }, isSol ? t("key.passonly") : t("key.create")),
    status, logoutLink());
}
function showUnlock() {
  screen("auth");
  const box = $("#authBox"); box.textContent = "";
  const pass = h("input", { class: "xc-in", type: "password", autocomplete: "current-password", placeholder: t("key.pass") });
  const remember = h("input", { type: "checkbox", checked: true });
  const status = h("p", { class: "xc-small", role: "status" });
  async function go(useWallet) {
    try {
      status.textContent = t("key.unlocking");
      const walletSig = useWallet ? await C.walletSignKey(S.me.id.slice(4)) : null;
      const { priv } = await C.unlockKeyring(S.keyring, { walletSig, pass: useWallet ? null : pass.value });
      S.priv = priv; if (remember.checked) await C.rememberDevice(priv);
      enterApp();
    } catch (e) { status.textContent = e.message; status.className = "xc-small err"; }
  }
  box.append(h("h1", null, t("unlock.title")), h("p", { class: "xc-lead" }, t("unlock.lead", { who: S.me.label })),
    S.keyring.wraps.wallet ? h("button", { class: "xc-btn pri wide", type: "button", onclick: () => go(true) }, t("unlock.wallet")) : null,
    S.keyring.wraps.pass ? h("form", { class: "xc-stack", onsubmit: (e) => { e.preventDefault(); go(false); } }, field(t("key.pass"), pass), h("button", { class: "xc-btn wide", type: "submit" }, t("unlock.pass"))) : null,
    h("label", { class: "xc-check1" }, remember, " ", t("key.remember")), status, logoutLink());
}
function logoutLink() { return h("p", { class: "xc-small" }, h("a", { href: "#", onclick: (e) => { e.preventDefault(); logout(); } }, t("ui.logout"))); }
export async function logout() {
  try { await fetch("/api/firma/logout", { method: "POST", credentials: "same-origin" }); } catch {}
  try { await fetch("/auth/x/logout", { method: "POST", credentials: "same-origin" }); } catch {}
  await C.forgetDevice(); location.hash = ""; location.reload();
}

async function enterApp(first) {
  screen("app");
  await C.listWorkspaces();
  if (!S.workspaces.length) {
    const id = await C.createWorkspace(t("ws.default"));
    const meta = S.workspaces.find((w) => w.id === id);
    await C.openWorkspace(meta);
    const pid = newId("p");
    await C.change([{ e: "project", id: pid, set: { name: t("ws.firstproj"), color: "#7c4dff" } }]);
    ui.proj = "";
  } else {
    const last = localStorage.getItem("xc.ws." + S.me.id);
    await C.openWorkspace(S.workspaces.find((w) => w.id === last) || S.workspaces[0]);
  }
  renderShell();
  route();
}

// ---------------- guscio ----------------
const NAV = [["tasks", "☰", "nav.tasks"], ["docs", "✎", "nav.docs"], ["auto", "⚡", "nav.auto"], ["forms", "▤", "nav.forms"], ["time", "◷", "nav.time"], ["invoices", "◎", "nav.invoices"], ["audit", "⛓", "nav.audit"], ["ai", "✦", "nav.ai"], ["plan", "★", "nav.plan"], ["settings", "⚙", "nav.settings"]];
const BOTTOM = ["tasks", "docs", "auto", "more"];
function renderShell() {
  const side = $("#side"); side.textContent = "";
  side.append(h("nav", { class: "xc-nav", "aria-label": t("nav.label") }, NAV.map(([id, ic, k]) => h("a", { href: "#/" + id, dataset: { nav: id } }, h("i", { "aria-hidden": "true" }, ic), t(k)))),
    h("div", { class: "xc-side-foot" }, h("p", null, S.me.label), h("p", { class: "xc-small" }, h("a", { id: "planLink", href: "#/plan" }, t("plan.upgrade"))), h("p", { class: "xc-small" }, "ZDOS1.3 · ", h("a", { href: "/legale/privacy/" }, t("auth.privacy")))));
  C.planInfo().then((i) => { const a = $("#planLink"); if (a) a.textContent = i.plan === "free" ? t("plan.upgrade") : t("plan.yourplan", { p: i.plan === "team" ? "Team" : "Pro" }); }).catch(() => {});
  const bot = $("#bottom"); bot.textContent = "";
  for (const id of BOTTOM) {
    const n = NAV.find((x) => x[0] === id);
    if (id === "more") bot.append(h("button", { type: "button", onclick: moreMenu, dataset: { nav: "more" } }, h("i", { "aria-hidden": "true" }, "⋯"), t("nav.more")));
    else bot.append(h("a", { href: "#/" + id, dataset: { nav: id } }, h("i", { "aria-hidden": "true" }, n[1]), t(n[2])));
  }
  $("#wsBtn").onclick = wsMenu;
  $("#bell").onclick = () => { location.hash = "#/notifs"; };
  $("#syncBtn").onclick = () => C.sync().then(() => toast(S.online ? t("sync.done") : t("sync.offline")));
  updateTop();
}
function moreMenu() {
  modal(t("nav.more"), h("div", { class: "xc-grid2" }, NAV.filter(([id]) => !BOTTOM.includes(id)).map(([id, ic, k]) => h("a", { class: "xc-tile", href: "#/" + id, onclick: () => { $("#modal").hidden = true; document.body.classList.remove("noscroll"); } }, h("i", { "aria-hidden": "true" }, ic), t(k)))));
}
async function wsMenu() {
  const list = h("div", { class: "xc-stack" });
  for (const w of S.workspaces) list.append(h("button", { type: "button", class: "xc-btn wide" + (w.id === S.ws.id ? " pri" : ""), onclick: async () => { $("#modal").hidden = true; await C.openWorkspace(w); updateTop(); route(); } }, await C.wsName(w), " · ", t("role." + w.role)));
  const name = h("input", { class: "xc-in", placeholder: t("ws.newph"), maxlength: 60 });
  modal(t("ws.title"), h("div", null, list, h("hr"), field(t("ws.new"), name)), [{ label: t("ws.create"), kind: "pri", fn: async () => { if (!name.value.trim()) return false; const id = await C.createWorkspace(name.value.trim()); await C.openWorkspace(S.workspaces.find((w) => w.id === id)); updateTop(); route(); toast(t("ws.created")); } }]);
}
function updateTop() {
  if (!S.ws) return;
  $("#wsName").textContent = S.ws.name;
  const unread = live(S.ws.state.notif).filter((n) => !n.read).length;
  const b = $("#bellN"); b.textContent = unread || ""; b.hidden = !unread;
  const sb = $("#syncBtn");
  const pend = S.pending || 0;
  sb.className = "xc-sync " + (!S.online ? "off" : pend ? "pend" : "ok");
  sb.title = !S.online ? t("sync.offline") : pend ? t("sync.pending", { n: pend }) : t("sync.ok");
  sb.setAttribute("aria-label", sb.title);
  $("#syncTxt").textContent = !S.online ? t("sync.offshort") : pend ? String(pend) : "";
}
S.listeners.add((w) => { if (w === "sync" || w === "state") updateTop(); if (w === "state" && !document.querySelector("#modal:not([hidden])") && !document.activeElement?.matches("input,textarea,select")) softRerender(); });
document.addEventListener("xc:modalclose", () => softRerender());
let rr; function softRerender() { clearTimeout(rr); rr = setTimeout(() => { const r = $("#view"); if (r && r.dataset.live === "1") route(true); }, 250); }

// ---------------- router ----------------
window.addEventListener("hashchange", () => route(false, true));
let lastRoute = { h: "", ts: 0 };
export function route(soft, fromHash) {
  if (!S.ws) return;
  if (fromHash && lastRoute.h === location.hash && Date.now() - lastRoute.ts < 400) return; // doppio evento di navigazione
  lastRoute = { h: location.hash, ts: Date.now() };
  const [, name = "tasks", arg] = (location.hash || "#/tasks").split("?")[0].split("/");
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === name || (name === "task" && a.dataset.nav === "tasks") || (name === "doc" && a.dataset.nav === "docs")));
  const root = $("#view"); const y = window.scrollY;
  root.textContent = ""; root.dataset.live = "1";
  // contenitore nuovo a ogni navigazione: le viste asincrone di una navigazione precedente scrivono in un nodo staccato
  const v = h("div", { class: "xc-page" }); root.append(v);
  const views = { tasks: viewTasks, task: () => viewTask(v, arg), docs: viewDocs, doc: () => viewDoc(v, arg), auto: viewAutomations, automation: () => viewAutomation(v, arg), forms: viewForms, time: viewTime, invoices: viewInvoices, audit: viewAudit, ai: viewAI, plan: () => viewPlan(v, arg), settings: viewSettings, notifs: viewNotifs };
  try { const r = (views[name] || viewTasks)(v); if (r && r.catch) r.catch((e) => { console.error(e); v.append(h("p", { class: "xc-note warn" }, e.message)); }); } catch (e) { console.error(e); v.append(h("p", { class: "xc-note warn" }, e.message)); }
  if (soft) window.scrollTo(0, y); else window.scrollTo(0, 0);
  if (!soft) root.focus({ preventScroll: true });
}

// ---------------- task ----------------
export function filteredTasks() {
  const q = ui.q.toLowerCase();
  return tasks().filter((x) => !x.parent && (!ui.proj || x.project === ui.proj) && (!q || (x.title || "").toLowerCase().includes(q) || (x.desc || "").toLowerCase().includes(q)));
}
const prioRank = (p) => PR.length - PR.indexOf(p || "med");
function viewTasks(v) {
  const sel = h("select", { class: "xc-in sm", "aria-label": t("tasks.project"), onchange: (e) => { ui.proj = e.target.value; localStorage.setItem("xc.proj", ui.proj); route(true); } },
    h("option", { value: "" }, t("tasks.allproj")), projects().map((p) => h("option", { value: p.id, selected: p.id === ui.proj }, p.name)));
  const tabs = h("div", { class: "xc-tabs", role: "tablist" }, ["kanban", "list", "calendar"].map((k) => h("button", { type: "button", role: "tab", "aria-selected": String(ui.view === k), class: ui.view === k ? "on" : "", onclick: () => { ui.view = k; localStorage.setItem("xc.tview", k); route(true); } }, t("tasks." + k))));
  const search = h("input", { class: "xc-in sm", type: "search", placeholder: t("tasks.search"), value: ui.q, oninput: (e) => { ui.q = e.target.value; clearTimeout(search._t); search._t = setTimeout(() => { route(true); const s = $("#view input[type=search]"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 300); } });
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("nav.tasks")), h("div", { class: "xc-row" }, h("button", { class: "xc-btn sm", type: "button", onclick: newProject }, "+ ", t("tasks.newproj")), h("button", { class: "xc-btn pri sm", type: "button", onclick: () => quickTask() }, "+ ", t("tasks.new")))),
    h("div", { class: "xc-toolbar" }, sel, search, tabs));
  if (!tasks().length) v.append(h("div", { class: "xc-empty" }, h("p", null, t("tasks.empty")), h("button", { class: "xc-btn pri", type: "button", onclick: () => quickTask() }, t("tasks.new"))));
  if (ui.view === "kanban") kanban(v); else if (ui.view === "list") listView(v); else calendar(v);
}
function newProject() {
  const name = h("input", { class: "xc-in", maxlength: 60, placeholder: t("tasks.projph") });
  const color = h("input", { type: "color", value: "#7c4dff", class: "xc-color" });
  modal(t("tasks.newproj"), h("div", null, field(t("ui.name"), name), field(t("ui.color"), color)), [{ label: t("ui.save"), kind: "pri", fn: async () => { if (!name.value.trim()) return false; const id = newId("p"); await put("project", id, { name: name.value.trim(), color: color.value }); ui.proj = id; localStorage.setItem("xc.proj", id); route(true); } }]);
}
export function quickTask(preset = {}) {
  const title = h("input", { class: "xc-in", maxlength: 200, placeholder: t("tasks.titleph") });
  const due = h("input", { class: "xc-in", type: "date", value: preset.due || "" });
  const prio = h("select", { class: "xc-in" }, PR.map((p) => h("option", { value: p, selected: p === "med" }, prLabel(p))));
  const proj = h("select", { class: "xc-in" }, h("option", { value: "" }, "—"), projects().map((p) => h("option", { value: p.id, selected: p.id === (preset.project ?? ui.proj) }, p.name)));
  modal(preset.parent ? t("tasks.newsub") : t("tasks.new"), h("form", { class: "xc-stack", onsubmit: (e) => { e.preventDefault(); $("#modal .xc-modal-foot .pri")?.click(); } }, field(t("ui.title"), title), h("div", { class: "xc-row2" }, field(t("tasks.due"), due), field(t("tasks.prio"), prio)), preset.parent ? null : field(t("tasks.project"), proj)),
    [{ label: t("ui.add"), kind: "pri", fn: async () => {
      if (!title.value.trim()) return false;
      const id = newId("t");
      await put("task", id, { title: title.value.trim(), status: preset.status || "todo", priority: prio.value, due: due.value, project: preset.parent ? (S.ws.state.task[preset.parent]?.project || "") : proj.value, parent: preset.parent || "", assignee: "", created: Date.now(), order: Date.now() });
      toast(t("tasks.added"));
    } }]);
}
export async function setStatus(task, to) {
  const from = task.status || "todo"; if (from === to) return;
  await put("task", task.id, { status: to, ...(to === "done" ? { doneAt: Date.now() } : {}) });
  C.statusChanged(task, from, to);
}
function card(x) {
  const subs = tasks().filter((s) => s.parent === x.id), done = subs.filter((s) => s.status === "done").length;
  const overdue = x.due && x.status !== "done" && x.due < E.romeDay();
  const c = h("article", { class: "xc-card prio-" + (x.priority || "med"), draggable: "true", tabindex: "0", dataset: { id: x.id }, onclick: (e) => { if (!e.target.closest("select,button")) location.hash = "#/task/" + x.id; }, onkeydown: (e) => { if (e.key === "Enter") location.hash = "#/task/" + x.id; } },
    h("div", { class: "xc-card-t" }, x.title || "—"),
    h("div", { class: "xc-meta" },
      x.project && !ui.proj ? h("span", { class: "xc-chip", style: "--c:" + (S.ws.state.project[x.project]?.color || "#7c4dff") }, projName(x.project)) : null,
      h("span", { class: "xc-chip p-" + (x.priority || "med") }, prLabel(x.priority || "med")),
      x.due ? h("span", { class: "xc-chip" + (overdue ? " late" : "") }, "⏱ ", fmtDate(x.due)) : null,
      subs.length ? h("span", { class: "xc-chip" }, "☑ ", done + "/" + subs.length) : null,
      x.assignee ? h("span", { class: "xc-chip" }, "@ ", memberLabel(x.assignee)) : null,
      (x.attachments || []).length ? h("span", { class: "xc-chip" }, "📎 ", x.attachments.length) : null),
    h("select", { class: "xc-in xs xc-move", "aria-label": t("tasks.status"), onchange: (e) => setStatus(x, e.target.value) }, ST.map((s) => h("option", { value: s, selected: s === (x.status || "todo") }, stLabel(s)))));
  c.addEventListener("dragstart", (e) => { e.dataTransfer.setData("text/plain", x.id); c.classList.add("drag"); });
  c.addEventListener("dragend", () => c.classList.remove("drag"));
  return c;
}
function kanban(v) {
  const all = filteredTasks();
  const board = h("div", { class: "xc-board" });
  for (const s of ST) {
    const items = all.filter((x) => (x.status || "todo") === s).sort((a, b) => prioRank(b.priority) - prioRank(a.priority) || (a.due || "9").localeCompare(b.due || "9"));
    const col = h("section", { class: "xc-col", dataset: { st: s }, "aria-label": stLabel(s) }, h("h2", null, stLabel(s), h("span", null, items.length)), items.map(card), h("button", { class: "xc-add", type: "button", onclick: () => quickTask({ status: s }) }, "+ ", t("ui.add")));
    col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("over"); });
    col.addEventListener("dragleave", () => col.classList.remove("over"));
    col.addEventListener("drop", (e) => { e.preventDefault(); col.classList.remove("over"); const id = e.dataTransfer.getData("text/plain"); const x = S.ws.state.task[id]; if (x) setStatus(x, s); });
    board.append(col);
  }
  v.append(board);
}
function listView(v) {
  const all = filteredTasks().sort((a, b) => ST.indexOf(a.status || "todo") - ST.indexOf(b.status || "todo") || (a.due || "9").localeCompare(b.due || "9"));
  const tb = h("div", { class: "xc-list" });
  for (const x of all) tb.append(h("div", { class: "xc-li" + (x.status === "done" ? " done" : "") },
    h("input", { type: "checkbox", checked: x.status === "done", "aria-label": t("tasks.markdone"), onchange: (e) => setStatus(x, e.target.checked ? "done" : "todo") }),
    h("a", { href: "#/task/" + x.id, class: "xc-li-t" }, x.title || "—"),
    h("span", { class: "xc-chip p-" + (x.priority || "med") }, prLabel(x.priority || "med")),
    h("span", { class: "xc-small" }, stLabel(x.status || "todo")),
    h("span", { class: "xc-small" }, x.due ? fmtDate(x.due) : "")));
  v.append(tb);
}
function calendar(v) {
  const today = new Date(); if (!ui.month) ui.month = [today.getFullYear(), today.getMonth()];
  const [y, m] = ui.month; const first = new Date(y, m, 1); const start = (first.getDay() + 6) % 7; const days = new Date(y, m + 1, 0).getDate();
  const all = filteredTasks().filter((x) => x.due);
  const g = h("div", { class: "xc-cal" });
  const wd = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "short" }));
  wd.forEach((d) => g.append(h("div", { class: "xc-cal-h" }, d)));
  for (let i = 0; i < start; i++) g.append(h("div", { class: "xc-cal-d mute" }));
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const its = all.filter((x) => x.due === ds);
    g.append(h("div", { class: "xc-cal-d" + (ds === E.romeDay() ? " today" : ""), onclick: (e) => { if (!e.target.closest("a")) quickTask({ due: ds }); } }, h("b", null, d), its.slice(0, 3).map((x) => h("a", { href: "#/task/" + x.id, class: "xc-cal-i" + (x.status === "done" ? " done" : "") }, x.title)), its.length > 3 ? h("small", null, "+" + (its.length - 3)) : null));
  }
  v.append(h("div", { class: "xc-row xc-calnav" }, h("button", { class: "xc-btn sm", type: "button", "aria-label": t("cal.prev"), onclick: () => { ui.month = m === 0 ? [y - 1, 11] : [y, m - 1]; route(true); } }, "‹"), h("b", null, first.toLocaleDateString(undefined, { month: "long", year: "numeric" })), h("button", { class: "xc-btn sm", type: "button", "aria-label": t("cal.next"), onclick: () => { ui.month = m === 11 ? [y + 1, 0] : [y, m + 1]; route(true); } }, "›")), g);
}
export function memberLabel(id) { const m = (S.members || []).find((x) => x.uid === id); return m ? (m.label || id) : (id.startsWith("sol:") ? id.slice(4, 8) + "…" : id); }
async function loadMembers() { try { S.members = (await api("GET", "/ws/" + S.ws.id + "/members")).members; } catch {} return S.members || []; }

function viewTask(v, id) { const x = S.ws.state.task[id];
  if (!x || x._del) { v.append(h("p", { class: "xc-note" }, t("tasks.notfound")), h("a", { href: "#/tasks" }, "← ", t("nav.tasks"))); return; }
  $("#view").dataset.live = "0";
  const title = h("input", { class: "xc-in xc-title", value: x.title || "", maxlength: 200, "aria-label": t("ui.title"), onchange: (e) => put("task", id, { title: e.target.value.trim() || x.title }) });
  const st = h("select", { class: "xc-in", onchange: (e) => setStatus(x, e.target.value) }, ST.map((s) => h("option", { value: s, selected: s === (x.status || "todo") }, stLabel(s))));
  const pr = h("select", { class: "xc-in", onchange: (e) => put("task", id, { priority: e.target.value }) }, PR.map((p) => h("option", { value: p, selected: p === (x.priority || "med") }, prLabel(p))));
  const due = h("input", { class: "xc-in", type: "date", value: x.due || "", onchange: (e) => put("task", id, { due: e.target.value }) });
  const proj = h("select", { class: "xc-in", onchange: (e) => put("task", id, { project: e.target.value }) }, h("option", { value: "" }, "—"), projects().map((p) => h("option", { value: p.id, selected: p.id === x.project }, p.name)));
  const asg = h("select", { class: "xc-in", onchange: (e) => put("task", id, { assignee: e.target.value }) }, h("option", { value: "" }, t("tasks.nobody")));
  loadMembers().then((ms) => { ms.forEach((m) => asg.append(h("option", { value: m.uid, selected: m.uid === x.assignee }, m.label || m.uid))); });
  const desc = h("textarea", { class: "xc-in", rows: 6, placeholder: t("tasks.descph") }, x.desc || "");
  const prev = h("div", { class: "xc-prev" }, md(x.desc || ""));
  desc.addEventListener("input", () => { prev.textContent = ""; prev.append(md(desc.value)); });
  desc.addEventListener("change", () => put("task", id, { desc: desc.value }));
  const subs = tasks().filter((s) => s.parent === id);
  const comments = live(S.ws.state.comment).filter((c) => c.task === id).sort((a, b) => a.at - b.at);
  const ctext = h("textarea", { class: "xc-in", rows: 2, placeholder: t("tasks.commentph") });
  const fileIn = h("input", { type: "file", class: "xc-hide", onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { toast(t("att.uploading")); const a = await C.uploadAttachment(f); await put("task", id, { attachments: [...(S.ws.state.task[id].attachments || []), a] }); toast(t("att.done")); route(true); } catch (er) { toast(er.message, "err"); }
  } });
  const linkedDocs = live(S.ws.state.doc).filter((d) => (d.tasks || []).includes(id));
  const times = live(S.ws.state.time).filter((e) => e.task === id);
  const total = times.reduce((a, e) => a + ((e.end || Date.now()) - e.start), 0);
  const running = times.find((e) => !e.end && e.user === S.me.id);
  v.append(
    h("a", { href: "#/tasks", class: "xc-back" }, "← ", t("nav.tasks")),
    title,
    h("div", { class: "xc-grid-f" }, field(t("tasks.status"), st), field(t("tasks.prio"), pr), field(t("tasks.due"), due), field(t("tasks.project"), proj), field(t("tasks.assignee"), asg)),
    x.source ? h("p", { class: "xc-small" }, t("tasks.source"), ": ", x.source) : null,
    h("section", { class: "xc-sec" }, h("h2", null, t("tasks.desc")), desc, h("details", null, h("summary", null, t("ui.preview")), prev)),
    h("section", { class: "xc-sec" }, h("h2", null, t("tasks.subtasks"), " ", h("span", { class: "xc-small" }, subs.filter((s) => s.status === "done").length + "/" + subs.length)),
      h("div", { class: "xc-list" }, subs.map((s) => h("div", { class: "xc-li" + (s.status === "done" ? " done" : "") }, h("input", { type: "checkbox", checked: s.status === "done", "aria-label": t("tasks.markdone"), onchange: (e) => setStatus(s, e.target.checked ? "done" : "todo") }), h("a", { href: "#/task/" + s.id, class: "xc-li-t" }, s.title)))),
      h("button", { class: "xc-btn sm", type: "button", onclick: () => quickTask({ parent: id }) }, "+ ", t("tasks.newsub"))),
    h("section", { class: "xc-sec" }, h("h2", null, t("time.title")), h("p", null, t("time.total"), ": ", h("b", null, dur(total))),
      h("button", { class: "xc-btn sm " + (running ? "warn" : "pri"), type: "button", onclick: async () => { if (running) await put("time", running.id, { end: Date.now() }); else await put("time", newId("tm"), { task: id, project: x.project || "", start: Date.now(), end: null, user: S.me.id, note: "" }); route(true); } }, running ? "■ " + t("time.stop") : "▶ " + t("time.start"))),
    h("section", { class: "xc-sec" }, h("h2", null, t("att.title")),
      h("div", { class: "xc-list" }, (x.attachments || []).map((a, i) => h("div", { class: "xc-li" }, h("button", { class: "xc-link", type: "button", onclick: async () => { try { download(a.name, await C.downloadAttachment(a)); } catch (e) { toast(e.message, "err"); } } }, "📎 ", a.name), h("span", { class: "xc-small" }, Math.ceil(a.size / 1024) + " KB"), h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.delete"), onclick: async () => { if (!(await confirmBox(t("att.del")))) return; try { await api("DELETE", "/ws/" + S.ws.id + "/blobs/" + a.blob); } catch {} await put("task", id, { attachments: (x.attachments || []).filter((_, j) => j !== i) }); route(true); } }, "✕")))),
      h("button", { class: "xc-btn sm", type: "button", onclick: () => fileIn.click() }, "+ ", t("att.add")), fileIn, h("p", { class: "xc-small" }, t("att.note"))),
    h("section", { class: "xc-sec" }, h("h2", null, t("docs.linked")), linkedDocs.length ? h("ul", null, linkedDocs.map((d) => h("li", null, h("a", { href: "#/doc/" + d.id }, d.title || "—")))) : h("p", { class: "xc-small" }, t("docs.nolinked")),
      h("button", { class: "xc-btn sm", type: "button", onclick: async () => { const did = newId("d"); await put("doc", did, { title: x.title, body: "# " + x.title + "\n\n", tasks: [id], updated: Date.now() }); location.hash = "#/doc/" + did; } }, "+ ", t("docs.newfor"))),
    h("section", { class: "xc-sec" }, h("h2", null, t("tasks.comments")),
      h("div", { class: "xc-comments" }, comments.map((c) => h("div", { class: "xc-comment" }, h("div", { class: "xc-small" }, String(c.by || "").startsWith("auto:") ? t("tasks.byauto") : memberLabel(c.by), " · ", fmtTime(c.at)), md(c.text)))),
      ctext, h("button", { class: "xc-btn sm pri", type: "button", onclick: async () => { if (!ctext.value.trim()) return; await put("comment", newId("c"), { task: id, text: ctext.value.trim(), by: S.me.id, at: Date.now() }); route(true); } }, t("tasks.comment"))),
    h("div", { class: "xc-row" }, h("button", { class: "xc-btn sm danger", type: "button", onclick: async () => { if (!(await confirmBox(t("tasks.delq")))) return; const ch = [{ e: "task", id, del: true }, ...subs.map((s) => ({ e: "task", id: s.id, del: true }))]; await C.change(ch); location.hash = "#/tasks"; } }, t("ui.delete")), h("span", { class: "xc-small" }, "ID ", id)));
}

// ---------------- documenti ----------------
function viewDocs(v) {
  const docs = live(S.ws.state.doc).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  v.append(h("div", { class: "xc-head" }, h("h1", null, t("nav.docs")), h("button", { class: "xc-btn pri sm", type: "button", onclick: async () => { const id = newId("d"); await put("doc", id, { title: t("docs.untitled"), body: "", tasks: [], updated: Date.now() }); location.hash = "#/doc/" + id; } }, "+ ", t("docs.new"))));
  if (!docs.length) v.append(h("div", { class: "xc-empty" }, h("p", null, t("docs.empty"))));
  v.append(h("div", { class: "xc-cards" }, docs.map((d) => h("a", { class: "xc-doc", href: "#/doc/" + d.id }, h("b", null, d.title || "—"), h("span", { class: "xc-small" }, fmtTime(d.updated || 0), (d.tasks || []).length ? " · " + t("docs.ntasks", { n: d.tasks.length }) : "", d.ai ? " · " + t("ai.label") : "")))));
}
function viewDoc(v, id) { const d = S.ws.state.doc[id];
  if (!d || d._del) { v.append(h("p", { class: "xc-note" }, t("docs.notfound"))); return; }
  $("#view").dataset.live = "0";
  const title = h("input", { class: "xc-in xc-title", value: d.title || "", maxlength: 160, "aria-label": t("ui.title"), onchange: (e) => put("doc", id, { title: e.target.value, updated: Date.now() }) });
  const body = h("textarea", { class: "xc-in xc-editor", rows: 16, placeholder: t("docs.ph") }, d.body || "");
  const prev = h("div", { class: "xc-prev" }, md(d.body || ""));
  let tmr; body.addEventListener("input", () => { prev.textContent = ""; prev.append(md(body.value)); clearTimeout(tmr); tmr = setTimeout(() => put("doc", id, { body: body.value, updated: Date.now() }), 900); });
  const mode = h("div", { class: "xc-tabs" }, h("button", { type: "button", class: "on", onclick: (e) => { body.hidden = false; prev.hidden = true; e.target.classList.add("on"); e.target.nextSibling.classList.remove("on"); } }, t("docs.edit")), h("button", { type: "button", onclick: (e) => { body.hidden = true; prev.hidden = false; e.target.classList.add("on"); e.target.previousSibling.classList.remove("on"); } }, t("ui.preview")));
  prev.hidden = true;
  const linkSel = h("select", { class: "xc-in sm", "aria-label": t("docs.link") }, h("option", { value: "" }, t("docs.link")), tasks().filter((x) => !(d.tasks || []).includes(x.id)).map((x) => h("option", { value: x.id }, x.title)));
  linkSel.onchange = async () => { if (!linkSel.value) return; await put("doc", id, { tasks: [...(d.tasks || []), linkSel.value], updated: Date.now() }); route(true); };
  v.append(h("a", { href: "#/docs", class: "xc-back" }, "← ", t("nav.docs")), d.ai ? h("p", { class: "xc-note" }, t("ai.doclabel")) : null, title, mode, body, prev,
    h("section", { class: "xc-sec" }, h("h2", null, t("docs.tasks")), h("div", { class: "xc-meta" }, (d.tasks || []).map((tid) => S.ws.state.task[tid] && !S.ws.state.task[tid]._del ? h("span", { class: "xc-chip" }, h("a", { href: "#/task/" + tid }, S.ws.state.task[tid].title), " ", h("button", { class: "xc-x", type: "button", "aria-label": t("ui.remove"), onclick: async () => { await put("doc", id, { tasks: d.tasks.filter((z) => z !== tid) }); route(true); } }, "×")) : null)), linkSel,
      h("p", { class: "xc-small" }, t("docs.tip"))),
    h("div", { class: "xc-row" }, h("button", { class: "xc-btn sm", type: "button", onclick: () => download((d.title || "doc") + ".md", new Blob([body.value], { type: "text/markdown" })) }, t("docs.export")), h("button", { class: "xc-btn sm danger", type: "button", onclick: async () => { if (!(await confirmBox(t("docs.delq")))) return; await del("doc", id); location.hash = "#/docs"; } }, t("ui.delete"))));
}

export { ui, updateTop, loadMembers };
document.addEventListener("DOMContentLoaded", () => boot().catch((e) => { console.error(e); $("#boot").textContent = e.message; }));
