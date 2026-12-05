// ZTag Pay · strumenti staff da riga di comando sul VPS (root). © 2026 ZDOS1.3
// node admin.mjs segnalazioni | sospendi <tag> | riattiva <tag> | elimina <tag> | info <tag> | pulizia-scadute
import path from "node:path";
import { openDb } from "./lib/db.mjs";
const db = openDb(path.join(process.env.ZTAG_DATA || "/var/lib/zdos-ztag", "ztag.db"));
const [cmd, arg] = process.argv.slice(2);
const tag = String(arg || "").replace(/^\$/, "").toLowerCase();
const out = (x) => console.log(JSON.stringify(x, null, 2));
if (cmd === "segnalazioni") out(db.prepare("SELECT * FROM reports ORDER BY id DESC LIMIT 100").all());
else if (cmd === "sospendi") out(db.prepare("UPDATE tags SET stato='sospeso', aggiornato_il=? WHERE tag=?").run(new Date().toISOString(), tag));
else if (cmd === "riattiva") out(db.prepare("UPDATE tags SET stato='attivo', aggiornato_il=? WHERE tag=?").run(new Date().toISOString(), tag));
else if (cmd === "elimina") out(db.prepare("DELETE FROM tags WHERE tag=?").run(tag));
else if (cmd === "info") out(db.prepare("SELECT tag, wallet, nome, x_username, via, stato, creato_il FROM tags WHERE tag=?").get(tag) || null);
else if (cmd === "pulizia-scadute") {
  // richieste e divisioni oltre 12 mesi dalla scadenza (termini di ZTag Pay)
  const lim = new Date(Date.now() - 365 * 86400_000).toISOString();
  out({ richieste: db.prepare("DELETE FROM requests WHERE scade_il < ? AND split_id IS NULL").run(lim).changes, divisioni: db.prepare("DELETE FROM splits WHERE scade_il < ?").run(lim).changes, log: db.prepare("DELETE FROM claims_log WHERE at < ?").run(Date.now() - 7 * 86400_000).changes });
}
else console.log("uso: node admin.mjs segnalazioni | sospendi <tag> | riattiva <tag> | elimina <tag> | info <tag> | pulizia-scadute");
