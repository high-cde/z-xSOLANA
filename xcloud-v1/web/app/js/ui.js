// xCLOUD — helper DOM (niente innerHTML con dati utente).
import { t } from "./core.js";
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export function toast(msg, kind) {
  const el = $("#toast"); el.textContent = msg; el.className = "xc-toast show" + (kind ? " " + kind : "");
  clearTimeout(el._t); el._t = setTimeout(() => { el.className = "xc-toast"; }, 3200);
}
export function modal(title, body, actions = []) {
  const m = $("#modal"); m.textContent = "";
  const close = () => { m.hidden = true; m.textContent = ""; document.body.classList.remove("noscroll"); document.dispatchEvent(new Event("xc:modalclose")); };
  const card = h("div", { class: "xc-modal-card", role: "dialog", "aria-modal": "true", "aria-label": title },
    h("div", { class: "xc-modal-head" }, h("h2", null, title), h("button", { class: "xc-icon", type: "button", "aria-label": t("ui.close"), onclick: close }, "✕")),
    h("div", { class: "xc-modal-body" }, body),
    actions.length ? h("div", { class: "xc-modal-foot" }, actions.map((a) => h("button", { type: "button", class: "xc-btn " + (a.kind || ""), onclick: async () => { const r = await a.fn?.(); if (r !== false) close(); } }, a.label))) : null);
  m.append(card); m.hidden = false; document.body.classList.add("noscroll");
  m.onclick = (e) => { if (e.target === m) close(); };
  const f = card.querySelector("input,textarea,select"); if (f) setTimeout(() => f.focus(), 30);
  return close;
}
export function confirmBox(msg) { return new Promise((res) => { modal(t("ui.confirm"), h("p", null, msg), [{ label: t("ui.cancel"), fn: () => res(false) }, { label: t("ui.ok"), kind: "pri", fn: () => res(true) }]); }); }
export function field(label, input, hint) { return h("label", { class: "xc-field" }, h("span", null, label), input, hint ? h("small", null, hint) : null); }
export function fmtDate(d) { if (!d) return ""; try { return new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString(undefined, { day: "2-digit", month: "short" }); } catch { return d; } }
export function fmtTime(ms) { return new Date(ms).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
export function dur(ms) { const m = Math.round(ms / 60000); return Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m"; }
export function download(name, blob) { const a = h("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
export async function copy(text) { try { await navigator.clipboard.writeText(text); toast(t("ui.copied")); } catch { modal(t("ui.copy"), h("textarea", { class: "xc-in", rows: 4, readonly: true }, text)); } }
// Markdown minimo e sicuro: costruisce nodi DOM, nessun HTML grezzo.
export function md(src) {
  const root = h("div", { class: "xc-md" });
  const inline = (s) => {
    const out = []; const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\((https?:\/\/[^)\s]+)\)|#t_[\w-]+)/g; let i = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > i) out.push(s.slice(i, m.index));
      const x = m[0];
      if (x.startsWith("**")) out.push(h("strong", null, x.slice(2, -2)));
      else if (x.startsWith("`")) out.push(h("code", null, x.slice(1, -1)));
      else if (x.startsWith("[")) { const lbl = x.slice(1, x.indexOf("]")); out.push(h("a", { href: m[2], target: "_blank", rel: "noopener noreferrer" }, lbl)); }
      else if (x.startsWith("#t_")) out.push(h("a", { href: "#/task/" + x.slice(1), class: "xc-tasklink" }, x));
      else out.push(h("em", null, x.slice(1, -1)));
      i = m.index + x.length;
    }
    if (i < s.length) out.push(s.slice(i)); return out;
  };
  let list = null, code = null;
  for (const line of String(src || "").split("\n")) {
    if (line.startsWith("```")) { if (code) { root.append(h("pre", null, h("code", null, code.join("\n")))); code = null; } else code = []; continue; }
    if (code) { code.push(line); continue; }
    const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)$/), cb = line.match(/^\s*- \[( |x)\]\s+(.*)$/i);
    if (cb) { if (!list) { list = h("ul", { class: "xc-check" }); root.append(list); } list.append(h("li", null, h("span", { class: "xc-cb" }, cb[1].trim() ? "☑" : "☐"), " ", inline(cb[2]))); continue; }
    if (li) { if (!list) { list = h("ul"); root.append(list); } list.append(h("li", null, inline(li[1]))); continue; }
    list = null;
    const hd = line.match(/^(#{1,3})\s+(.*)$/);
    if (hd) root.append(h("h" + (hd[1].length + 2), null, inline(hd[2])));
    else if (line.startsWith("> ")) root.append(h("blockquote", null, inline(line.slice(2))));
    else if (line.trim()) root.append(h("p", null, inline(line)));
  }
  if (code) root.append(h("pre", null, h("code", null, code.join("\n"))));
  return root;
}
export function qrSvg(text, size = 220) {
  const q = window.qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), c = size / (n + 8);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg"); svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("width", size); svg.setAttribute("height", size); svg.setAttribute("role", "img");
  const bg = document.createElementNS(ns, "rect"); bg.setAttribute("width", size); bg.setAttribute("height", size); bg.setAttribute("fill", "#fff"); svg.append(bg);
  let d = "";
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) d += `M${((col + 4) * c).toFixed(2)} ${((r + 4) * c).toFixed(2)}h${c.toFixed(2)}v${c.toFixed(2)}h-${c.toFixed(2)}z`;
  const p = document.createElementNS(ns, "path"); p.setAttribute("d", d); p.setAttribute("fill", "#1d1233"); svg.append(p);
  return svg;
}
