// Premi OurVelvet · schema SQLite (node:sqlite, Node 22). © 2026 ZDOS1.3 · P.IVA 11040550961
// Si salvano: wallet pubblici, punti con motivo, richieste di premio. L'email serve solo a spedire il buono
// e viene cancellata appena la richiesta è chiusa. Mai codici regalo, mai chiavi.
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS punti (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      wallet    TEXT NOT NULL,
      fonte     TEXT NOT NULL CHECK (fonte IN ('staff','radar','creator','merito')),
      punti     INTEGER NOT NULL CHECK (punti BETWEEN -500 AND 500 AND punti <> 0),
      motivo    TEXT NOT NULL,
      staff     TEXT,
      creato_il TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS punti_wallet ON punti(wallet);
    CREATE TABLE IF NOT EXISTS richieste (
      id          TEXT PRIMARY KEY,
      wallet      TEXT NOT NULL,
      premio      TEXT NOT NULL,
      valore_cent INTEGER NOT NULL,
      punti       INTEGER NOT NULL,
      email       TEXT,
      stato       TEXT NOT NULL DEFAULT 'in_coda' CHECK (stato IN ('in_coda','approvato','erogato','rifiutato','annullato')),
      mese        TEXT NOT NULL,
      creato_il   TEXT NOT NULL,
      approvabile_dal TEXT NOT NULL,
      deciso_il   TEXT,
      deciso_da   TEXT,
      nota        TEXT,
      rif_fornitore TEXT,
      demo        INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS richieste_wallet ON richieste(wallet);
    CREATE INDEX IF NOT EXISTS richieste_stato ON richieste(stato);
    CREATE INDEX IF NOT EXISTS richieste_mese ON richieste(mese);
  `);
  return db;
}
