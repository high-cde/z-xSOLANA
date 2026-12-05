// Inserisce il negozio ufficiale ZDOS1.3 e UN prodotto demo gratuito, chiaramente marcato. Idempotente.
// Uso: node seed-demo.mjs <wallet_ufficiale> <zip> <cover.png>   (come utente zdosshop)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { openDb } from "./lib/db.mjs";
const [wallet, zip, cover] = process.argv.slice(2);
const DATA = process.env.SHOP_DATA || "/var/lib/zdos-shop";
const db = openDb(path.join(DATA, "shop.db"));
const t = new Date().toISOString();
if (!db.prepare("SELECT 1 FROM creators WHERE wallet=?").get(wallet))
  db.prepare("INSERT INTO creators (wallet, handle, nome, bio, payout_wallet, ufficiale, regole_ok_il, creato_il, aggiornato_il) VALUES (?, 'zdos13', 'ZDOS1.3', ?, ?, 1, ?, ?, ?)")
    .run(wallet, "Negozio ufficiale di ZDOS1.3: strumenti e risorse per i creator di OurVelvet.", wallet, t, t, t);
else db.prepare("UPDATE creators SET payout_wallet=COALESCE(payout_wallet, ?) WHERE wallet=?").run(wallet, wallet);
if (db.prepare("SELECT 1 FROM products WHERE demo=1").get()) { console.log("demo già presente"); process.exit(0); }
const id = "zsdemo" + crypto.randomBytes(2).toString("hex").replace(/[^a-z0-9]/g, "a").slice(0, 4);
const fdir = path.join(DATA, "files", id); fs.mkdirSync(fdir, { recursive: true, mode: 0o700 });
const buf = fs.readFileSync(zip); const dest = path.join(fdir, "starter.zip"); fs.writeFileSync(dest, buf, { mode: 0o600 });
const cname = id + "-cover.png"; fs.mkdirSync(path.join(DATA, "covers"), { recursive: true }); fs.copyFileSync(cover, path.join(DATA, "covers", cname));
db.prepare(`INSERT INTO products (id, creator_wallet, titolo, descrizione, tipo, tags, prezzo_cent, pwyw, quantita, cover, file_nome, file_path, file_size, file_mime, file_sha256, stato, demo, creato_il, aggiornato_il)
  VALUES (?,?,?,?,?,?,0,0,NULL,?,?,?,?,?,?,'approvato',1,?,?)`).run(id, wallet, "Z-Sound Starter · 8 suoni (demo)",
  "Prodotto dimostrativo di ZDOS1.3 per provare lo Shop: 8 suoni sintetici in WAV (kick, snare, hi-hat, basso, tre pluck, pad), creati con sintesi digitale e senza campioni di terzi. Gratis. Uso libero nelle tue produzioni; non rivendere il pack così com'è.",
  "zip", JSON.stringify(["demo", "z-sound", "suoni", "wav"]), cname, "z-sound-starter-demo.zip", dest, buf.length, "application/zip", crypto.createHash("sha256").update(buf).digest("hex"), t, t);
db.prepare("INSERT INTO modlog (product_id, staff, azione, nota, il) VALUES (?, 'DSN-X', 'approvato', 'demo ZDOS1.3', ?)").run(id, t);
console.log("demo inserito:", id);
