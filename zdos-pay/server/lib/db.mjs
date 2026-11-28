// SQLite (node:sqlite, incluso in Node 22). Si salvano SOLO: id cliente Stripe, stato, timestamp, wallet (identita merito).
// Nessun dato di carta, nessun IBAN, nessuna email.
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS verifiche (
      wallet      TEXT PRIMARY KEY,
      customer_id TEXT,
      stato       TEXT NOT NULL DEFAULT 'in_attesa' CHECK (stato IN ('in_attesa','verificato')),
      creato_il   TEXT NOT NULL,
      verificato_il TEXT,
      livemode    INTEGER
    );
    CREATE UNIQUE INDEX IF NOT EXISTS verifiche_customer ON verifiche(customer_id) WHERE customer_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS sessioni (
      session_id TEXT PRIMARY KEY,
      wallet     TEXT NOT NULL,
      creato_il  TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS eventi_stripe (
      event_id TEXT PRIMARY KEY,
      tipo     TEXT NOT NULL,
      ricevuto_il TEXT NOT NULL
    );
  `);
  return db;
}
