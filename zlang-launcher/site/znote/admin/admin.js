/* Pannello admin ZNOTE. Chiama solo /launcher/znote/admin/api/ (stesso origine, già autenticato). */
const $ = (id) => document.getElementById(id);
const L = "/launcher/znote/admin/api/ledger";
const C = "/launcher/znote/admin/api/overview";
const fmtRome = (ts) => {
  const d = typeof ts === "number" ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return "n/d";
  return new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "medium" }).format(d) + " (Europa/Roma)";
};
const short = (s, n = 6) => (!s ? "n/d" : s.length <= n * 2 + 1 ? s : s.slice(0, n) + "…" + s.slice(-n));
const nd = (v) => (v == null || v === "" ? "n/d" : String(v));
const itNum = (s) => {
  if (s == null || s === "") return "n/d";
  const n = Number(s);
  if (!Number.isFinite(n)) return String(s);
  return n.toLocaleString("it-IT");
};

async function api(url, opt) {
  const r = await fetch(url, { credentials: "same-origin", ...opt });
  if (r.status === 401) throw new Error("Non autenticato");
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { throw new Error("Risposta non valida"); }
  if (!r.ok) throw new Error(j.error || "Errore " + r.status);
  return j;
}

function kpi(label, value) {
  return `<div class="kpi"><b>${value}</b><span>${label}</span></div>`;
}

function renderZnote(d) {
  const s = d.servizio || {}, sup = d.supply || {}, og = d.oggi || {};
  $("kpis").innerHTML = [
    kpi("Stato mining", s.miningInPausa ? "In pausa" : "Attivo"),
    kpi("Emesso (test)", nd(sup.mintedTest)),
    kpi("Share oggi", nd(og.shares)),
    kpi("Wallet attivi oggi", nd(og.walletAttivi)),
    kpi("Wallet totali", nd(d.wallets && d.wallets.totale)),
    kpi("Share totali", nd(d.sharesTotali)),
    kpi("Era / premio", (sup.era != null ? sup.era : "n/d") + " / " + nd(sup.rewardPerShare)),
    kpi("Tetto / giorno", nd(og.tettoGiornaliero)),
  ].join("");
  $("btnPause").hidden = !!s.miningInPausa;
  $("btnResume").hidden = !s.miningInPausa;

  const classes = d.difficolta || {};
  $("diff").innerHTML = "<ul class='list'>" + Object.keys(classes).map((k) => {
    const c = classes[k];
    return `<li><span><b>${k}</b> · base ${nd(c.base)} · min ${nd(c.min)} · max ${nd(c.max)}</span><span>attivi ${nd(c.attivi)} · media ${nd(c.media)}</span></li>`;
  }).join("") + "</ul>";

  const a = d.ancora || {};
  $("memo").textContent = a.memo || "n/d";
  const pay = $("btnPay");
  if (a.solanaPay) { pay.href = a.solanaPay; pay.removeAttribute("aria-disabled"); }
  else { pay.href = "#"; }

  const ws = (d.wallets && d.wallets.primi) || [];
  $("wallets").innerHTML = ws.length
    ? "<table><thead><tr><th>Wallet</th><th>Saldo</th></tr></thead><tbody>" +
      ws.map((w) => `<tr><td class="mono" title="${w.wallet}">${w.wallet}</td><td>${nd(w.saldo)}</td></tr>`).join("") +
      "</tbody></table>"
    : "<p class='muted'>Nessun wallet con saldo.</p>";

  const sh = d.sharesRecenti || [];
  $("shares").innerHTML = sh.length
    ? "<table><thead><tr><th>Quando</th><th>Wallet</th><th>Classe</th><th>Diff</th><th>Premio</th></tr></thead><tbody>" +
      sh.map((x) => `<tr><td>${fmtRome(x.ts)}</td><td class="mono">${short(x.wallet)}</td><td>${nd(x.device)}</td><td>${nd(x.diff)}</td><td>${nd(x.reward)}</td></tr>`).join("") +
      "</tbody></table>"
    : "<p class='muted'>Nessuna share ancora.</p>";

  const sc = d.scarti || {};
  const reasons = sc.perMotivo || [];
  const rec = sc.recenti || [];
  $("rej").innerHTML =
    (reasons.length ? "<ul class='list'>" + reasons.map((r) => `<li><span>${nd(r.motivo)}</span><span>${nd(r.n)}</span></li>`).join("") + "</ul>" : "<p class='muted'>Nessuno scarto oggi.</p>") +
    (rec.length ? "<div class='table-wrap'><table><thead><tr><th>Quando</th><th>Wallet</th><th>Motivo</th></tr></thead><tbody>" +
      rec.map((x) => `<tr><td>${fmtRome(x.ts)}</td><td class="mono">${short(x.wallet)}</td><td>${nd(x.reason)}</td></tr>`).join("") +
      "</tbody></table></div>" : "");
}

function authLabel(v) {
  if (v === null) return "revocata";
  if (v === undefined) return "n/d";
  return short(String(v), 8);
}
function mini(title, rows, fonte) {
  return `<article class="mini"><h3>${title}</h3>${rows}${fonte ? `<p class="muted">Fonte: ${fonte}</p>` : ""}</article>`;
}
function renderChain(d) {
  const svc = (d.servizi || []).map((s) => {
    const on = s.stato === "active";
    return `<li><span><i class="dot ${on ? "on" : "off"}"></i>${nd(s.nome)}</span><span>${nd(s.stato)}</span></li>`;
  }).join("");
  const lsd = d.lsd || {}, xz = d.xzdos || {}, dsn = d.dsn || {}, desk = d.deskHighKali || {}, pool = d.poolLsd || {}, pr = d.promo || {};
  const block = (o, extra) => o.disponibile
    ? extra
    : `<p>n/d</p>`;
  const html = [
    mini("Servizi", svc ? `<ul class="list">${svc}</ul>` : "<p>n/d</p>"),
    mini(lsd.etichetta || "L$D", block(lsd, `<p>Supply: <b>${nd(lsd.supply)}</b> · decimali ${nd(lsd.decimali)}</p>
      <p>Mint authority: ${lsd.disponibile ? authLabel(lsd.mintAuthority) : "n/d"} · Freeze: ${lsd.disponibile ? authLabel(lsd.freezeAuthority) : "n/d"}</p>
      <p class="mono">${nd(lsd.mint)}</p>`), lsd.fonte),
    mini(pool.etichetta || "Pool L$D", block(pool, `<p>${nd(pool.nome)}</p><p>Prezzo: <b>${pool.prezzoUsd != null ? Number(pool.prezzoUsd).toLocaleString("it-IT", { maximumFractionDigits: 8 }) + " USD" : "n/d"}</b></p>
      <p>Liquidità: <b>${pool.liquiditaUsd != null ? Number(pool.liquiditaUsd).toLocaleString("it-IT", { maximumFractionDigits: 2 }) + " USD" : "n/d"}</b></p>
      <p class="mono">${nd(pool.pool)}</p>`), pool.fonte),
    mini(xz.etichetta || "xZDOS", block(xz, `<p>Supply: <b>${nd(xz.supply)}</b> · decimali ${nd(xz.decimali)}</p>
      <p>Mint authority: ${xz.disponibile ? authLabel(xz.mintAuthority) : "n/d"} · Freeze: ${xz.disponibile ? authLabel(xz.freezeAuthority) : "n/d"}</p>
      <p class="mono">${nd(xz.mint)}</p>`), xz.fonte),
    mini(dsn.etichetta || "$DSN", block(dsn, `<p>Supply: <b>${itNum(dsn.supply)}</b> · decimali ${nd(dsn.decimali)}</p>
      <p>Rete: ${nd(dsn.rete)}</p><p class="mono">${nd(dsn.contratto)}</p>`), dsn.fonte),
    mini(desk.etichetta || "Desk HighKali", block(desk, `<p>Saldo: <b>${desk.sol != null ? desk.sol + " SOL" : "n/d"}</b></p>
      <p class="mono">${nd(desk.wallet)}</p>`), desk.fonte),
    mini("Spazi promo", pr.disponibile ? `<p>In onda: <b>${nd(pr.inOnda)}</b></p>` +
      ((pr.spazi || []).length ? "<ul class='list'>" + pr.spazi.map((s) => `<li><span>${nd(s.nome || s.id)}</span><span>${nd(s.stato)}</span></li>`).join("") + "</ul>" : "<p class='muted'>Nessuno spazio in onda.</p>")
      : "<p>n/d</p>", pr.fonte),
  ];
  $("chainBody").innerHTML = `<p class="muted">Aggiornato: ${d.aggiornato ? fmtRome(d.aggiornato) : "n/d"}</p><div class="chain-grid">${html.join("")}</div>`;
}

async function load() {
  $("err").hidden = true;
  try {
    const [z, c] = await Promise.all([api(L + "/overview"), api(C)]);
    renderZnote(z);
    renderChain(c);
  } catch (e) {
    $("err").hidden = false;
    $("err").textContent = e.message || "Impossibile caricare i dati";
  }
}

$("btnReload").addEventListener("click", load);
$("btnPause").addEventListener("click", async () => { await api(L + "/pause", { method: "POST" }); load(); });
$("btnResume").addEventListener("click", async () => { await api(L + "/resume", { method: "POST" }); load(); });
$("btnReset").addEventListener("click", () => { $("resetBox").hidden = false; });
$("btnResetNo").addEventListener("click", () => { $("resetBox").hidden = true; });
$("btnResetOk").addEventListener("click", async () => {
  await api(L + "/reset", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
  $("resetBox").hidden = true;
  load();
});
$("btnCopy").addEventListener("click", async () => {
  const t = $("memo").textContent || "";
  if (!t || t === "n/d" || t === "…") return;
  try { await navigator.clipboard.writeText(t); } catch {
    const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
  }
  $("copied").hidden = false; setTimeout(() => { $("copied").hidden = true; }, 2000);
});
load();
