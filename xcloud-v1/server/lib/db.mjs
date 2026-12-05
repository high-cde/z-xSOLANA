// xCLOUD — archivio SQLite (node:sqlite). Contiene solo testo cifrato + metadati minimi.
import { DatabaseSync } from "node:sqlite";
export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, kind TEXT NOT NULL, label TEXT, keyring TEXT, created INTEGER NOT NULL, last_seen INTEGER);
CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name_enc TEXT NOT NULL, wpub TEXT NOT NULL, enc_priv TEXT NOT NULL, created INTEGER NOT NULL, head_seq INTEGER NOT NULL DEFAULT 0, head_hash TEXT NOT NULL DEFAULT 'genesis');
CREATE TABLE IF NOT EXISTS members(ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, uid TEXT NOT NULL, role TEXT NOT NULL, wrapped TEXT NOT NULL, added_by TEXT, created INTEGER NOT NULL, PRIMARY KEY(ws, uid));
CREATE TABLE IF NOT EXISTS ops(ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, seq INTEGER NOT NULL, cid TEXT NOT NULL, kind TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, ct_hash TEXT NOT NULL, prev TEXT NOT NULL, hash TEXT NOT NULL, ts INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY(ws, seq), UNIQUE(ws, cid));
CREATE INDEX IF NOT EXISTS ops_day ON ops(ws, day);
CREATE TABLE IF NOT EXISTS blobs(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, size INTEGER NOT NULL, author TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS automations(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, def TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, hook_token TEXT UNIQUE, last_cron TEXT, runs_day TEXT, runs_count INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL, author TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY AUTOINCREMENT, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, aid TEXT NOT NULL, at INTEGER NOT NULL, trigger TEXT NOT NULL, ok INTEGER NOT NULL, steps TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS runs_aid ON runs(aid, id);
CREATE TABLE IF NOT EXISTS forms(id TEXT PRIMARY KEY, ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, def TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, submissions INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, author TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS anchors(ws TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, day TEXT NOT NULL, root TEXT NOT NULL, sig TEXT NOT NULL, count INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(ws, day));
`);
  // colonne aggiunte dopo la v1 (epoca della chiave di workspace, storico chiavi cifrato, politica di accesso)
  const cols = db.prepare("PRAGMA table_info(workspaces)").all().map((c) => c.name);
  if (!cols.includes("epoch")) db.exec("ALTER TABLE workspaces ADD COLUMN epoch INTEGER NOT NULL DEFAULT 0");
  if (!cols.includes("hist")) db.exec("ALTER TABLE workspaces ADD COLUMN hist TEXT");
  if (!cols.includes("access")) db.exec("ALTER TABLE workspaces ADD COLUMN access TEXT NOT NULL DEFAULT 'any'");
  return db;
}
