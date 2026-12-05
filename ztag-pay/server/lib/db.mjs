// ZTag Pay · schema SQLite (node:sqlite, Node 22). © 2026 ZDOS1.3
// Si salvano: $tag, wallet pubblici, prova firmata del collegamento, richieste e divisioni con importi e reference.
// Nessuna chiave privata, nessun saldo, nessuna email. Le note private dello storico restano solo nel browser.
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS tags (
      tag            TEXT PRIMARY KEY,
      wallet         TEXT NOT NULL UNIQUE,
      nome           TEXT NOT NULL DEFAULT '',
      x_id           TEXT UNIQUE,
      x_username     TEXT,
      x_avatar       TEXT,
      via            TEXT NOT NULL CHECK (via IN ('wallet','x')),
      proof_message  TEXT NOT NULL,
      proof_signature TEXT NOT NULL,
      stato          TEXT NOT NULL DEFAULT 'attivo' CHECK (stato IN ('attivo','sospeso')),
      ip_hash        TEXT,
      creato_il      TEXT NOT NULL,
      aggiornato_il  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS claims_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ip_hash TEXT NOT NULL, wallet TEXT NOT NULL, tag TEXT NOT NULL, at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS claims_ip ON claims_log(ip_hash, at);
    CREATE TABLE IF NOT EXISTS splits (
      id            TEXT PRIMARY KEY,
      cluster       TEXT NOT NULL,
      creator_wallet TEXT NOT NULL,
      creator_tag   TEXT,
      titolo        TEXT NOT NULL,
      token         TEXT NOT NULL,
      totale        TEXT NOT NULL,
      creato_il     TEXT NOT NULL,
      scade_il      TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS requests (
      id            TEXT PRIMARY KEY,
      reference     TEXT NOT NULL UNIQUE,
      cluster       TEXT NOT NULL,
      recipient_wallet TEXT NOT NULL,
      recipient_tag TEXT,
      token         TEXT NOT NULL,
      importo       TEXT NOT NULL,
      memo          TEXT NOT NULL DEFAULT '',
      split_id      TEXT REFERENCES splits(id) ON DELETE CASCADE,
      payer_tag     TEXT,
      stato         TEXT NOT NULL DEFAULT 'aperta' CHECK (stato IN ('aperta','pagata','scaduta','annullata')),
      signature     TEXT,
      payer_wallet  TEXT,
      creato_il     TEXT NOT NULL,
      scade_il      TEXT NOT NULL,
      pagata_il     TEXT,
      checked_at    INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS req_recipient ON requests(recipient_wallet, creato_il);
    CREATE INDEX IF NOT EXISTS req_open ON requests(stato, scade_il);
    CREATE INDEX IF NOT EXISTS req_split ON requests(split_id);
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tag TEXT NOT NULL, motivo TEXT NOT NULL, dettagli TEXT NOT NULL DEFAULT '', ip_hash TEXT, at TEXT NOT NULL,
      stato TEXT NOT NULL DEFAULT 'nuova'
    );
  `);
  return db;
}
