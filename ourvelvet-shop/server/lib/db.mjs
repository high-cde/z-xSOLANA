// Velvet Shop · schema SQLite (node:sqlite, Node 22). © 2026 ZDOS1.3 · P.IVA 11040550961
// Si salvano: wallet pubblici, handle, testi dei prodotti, ordini con importi e riferimenti di pagamento.
// Nessun numero di carta, nessuna email, nessuna chiave privata.
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS creators (
      wallet        TEXT PRIMARY KEY,
      handle        TEXT NOT NULL UNIQUE,
      nome          TEXT NOT NULL,
      bio           TEXT NOT NULL DEFAULT '',
      payout_wallet TEXT,
      stripe_account TEXT,
      ufficiale     INTEGER NOT NULL DEFAULT 0,
      stato         TEXT NOT NULL DEFAULT 'attivo' CHECK (stato IN ('attivo','sospeso')),
      regole_ok_il  TEXT NOT NULL,
      creato_il     TEXT NOT NULL,
      aggiornato_il TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS products (
      id            TEXT PRIMARY KEY,
      creator_wallet TEXT NOT NULL REFERENCES creators(wallet),
      titolo        TEXT NOT NULL,
      descrizione   TEXT NOT NULL DEFAULT '',
      tipo          TEXT NOT NULL DEFAULT 'altro',
      tags          TEXT NOT NULL DEFAULT '[]',
      prezzo_cent   INTEGER NOT NULL DEFAULT 0,
      pwyw          INTEGER NOT NULL DEFAULT 0,
      quantita      INTEGER,
      cover         TEXT,
      file_nome     TEXT,
      file_path     TEXT,
      file_size     INTEGER,
      file_mime     TEXT,
      file_sha256   TEXT,
      stato         TEXT NOT NULL DEFAULT 'bozza' CHECK (stato IN ('bozza','in_revisione','approvato','rifiutato','ritirato')),
      nota_mod      TEXT,
      demo          INTEGER NOT NULL DEFAULT 0,
      creato_il     TEXT NOT NULL,
      aggiornato_il TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS products_stato ON products(stato);
    CREATE INDEX IF NOT EXISTS products_creator ON products(creator_wallet);
    CREATE TABLE IF NOT EXISTS codes (
      id            TEXT PRIMARY KEY,
      creator_wallet TEXT NOT NULL REFERENCES creators(wallet),
      product_id    TEXT,
      codice        TEXT NOT NULL,
      percento      INTEGER NOT NULL CHECK (percento BETWEEN 1 AND 100),
      max_usi       INTEGER,
      usi           INTEGER NOT NULL DEFAULT 0,
      attivo        INTEGER NOT NULL DEFAULT 1,
      creato_il     TEXT NOT NULL,
      UNIQUE (creator_wallet, codice)
    );
    CREATE TABLE IF NOT EXISTS orders (
      id            TEXT PRIMARY KEY,
      product_id    TEXT NOT NULL REFERENCES products(id),
      buyer_wallet  TEXT NOT NULL,
      creator_wallet TEXT NOT NULL,
      prezzo_cent   INTEGER NOT NULL,
      sconto_cent   INTEGER NOT NULL DEFAULT 0,
      importo_cent  INTEGER NOT NULL,
      fee_cent      INTEGER NOT NULL DEFAULT 0,
      codice        TEXT,
      metodo        TEXT NOT NULL CHECK (metodo IN ('gratis','stripe','solana')),
      stato         TEXT NOT NULL DEFAULT 'in_attesa' CHECK (stato IN ('in_attesa','pagato','scaduto','annullato','rimborsato')),
      stripe_session TEXT,
      sol_reference TEXT UNIQUE,
      sol_quote     TEXT,
      sol_sig       TEXT UNIQUE,
      consenso_il   TEXT NOT NULL,
      creato_il     TEXT NOT NULL,
      scade_il      TEXT NOT NULL,
      pagato_il     TEXT
    );
    CREATE INDEX IF NOT EXISTS orders_buyer ON orders(buyer_wallet, stato);
    CREATE INDEX IF NOT EXISTS orders_product ON orders(product_id, stato);
    CREATE TABLE IF NOT EXISTS ledger (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id      TEXT NOT NULL UNIQUE REFERENCES orders(id),
      creator_wallet TEXT NOT NULL,
      metodo        TEXT NOT NULL,
      lordo_cent    INTEGER NOT NULL,
      fee_cent      INTEGER NOT NULL,
      netto_cent    INTEGER NOT NULL,
      stato         TEXT NOT NULL CHECK (stato IN ('piattaforma','in_preparazione','pagato_onchain','trasferito_connect')),
      nota          TEXT,
      creato_il     TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS modlog (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id    TEXT NOT NULL,
      staff         TEXT,
      azione        TEXT NOT NULL,
      nota          TEXT,
      il            TEXT NOT NULL
    );
  `);
  return db;
}
