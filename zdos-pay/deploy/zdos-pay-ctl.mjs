#!/usr/bin/env node
// zdos-pay-ctl: modifica sicura di /etc/zdos-pay/links.json (non contiene segreti).
// Uso: zdos-pay-ctl show | activate | deactivate | set-link <id> <url> | set-email <email>
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const DIR = process.env.ZDOS_PAY_CONF || "/etc/zdos-pay";
const FILE = path.join(DIR, "links.json");
const IDS = ["zdesk_pass7","zdesk_mensile","zdesk_annuale","xcloud_starter","xcloud_pro","xcloud_business","social_audit","social_base","social_plus","social_pro","social_grafiche"];
const LINK_RE = /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_\-]{8,64}$/;
const EMAIL_RE = /^[^\s@<>"']{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{2,24}$/;

function load() { try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return { active: false, contact_email: "", links: {} }; } }
function save(j) {
  const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const bdir = "/var/backups/zdos-pay"; try { fs.mkdirSync(bdir, { recursive: true }); if (fs.existsSync(FILE)) fs.copyFileSync(FILE, path.join(bdir, `links-${ts}.json`)); } catch {}
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(j, null, 2) + "\n", { mode: 0o640 });
  try { execFileSync("chown", ["root:zdospay", tmp]); } catch {}
  fs.renameSync(tmp, FILE);
}
const [cmd, a, b] = process.argv.slice(2);
const j = load(); j.links = j.links || {};
if (cmd === "show") {
  console.log(JSON.stringify({ active: j.active === true, contact_email: j.contact_email || "", links: Object.fromEntries(IDS.map((i) => [i, j.links[i] ? "impostato" : "mancante"])) }, null, 2));
} else if (cmd === "activate" || cmd === "deactivate") {
  j.active = cmd === "activate";
  if (j.active) { const miss = IDS.filter((i) => !j.links[i]); if (miss.length) console.error("Attenzione: link mancanti (i pulsanti relativi mostreranno 'In arrivo'): " + miss.join(", ")); }
  save(j); console.log(`active = ${j.active}. Effetto immediato, nessun riavvio.`);
} else if (cmd === "set-link") {
  if (!IDS.includes(a)) { console.error("id sconosciuto. Validi: " + IDS.join(", ")); process.exit(2); }
  if (!LINK_RE.test(b || "")) { console.error("URL non valido: deve essere https://buy.stripe.com/..."); process.exit(2); }
  j.links[a] = b; save(j); console.log("ok " + a);
} else if (cmd === "set-email") {
  if (!EMAIL_RE.test(a || "")) { console.error("email non valida"); process.exit(2); }
  j.contact_email = a; save(j); console.log("ok email di contatto");
} else {
  console.error("Uso: zdos-pay-ctl show | activate | deactivate | set-link <id> <url> | set-email <email>"); process.exit(1);
}
