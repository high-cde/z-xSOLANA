// SQLite (node:sqlite, incluso in Node 22). Si salvano SOLO: id cliente Stripe, stato, timestamp, wallet (identita merito).
// Nessun dato di carta, nessun IBAN, nessuna email. ZDESK Pro: wallet, piano, scadenza, id Stripe (cs_/cus_/sub_).
// Velvet Shop: id sessione Checkout, id ordine dello Shop, importo, stato (nessun dato dell'acquirente).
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
    CREATE TABLE IF NOT EXISTS pro (
      wallet      TEXT PRIMARY KEY,
      piano       TEXT NOT NULL,
      fino_al     TEXT NOT NULL,
      customer_id TEXT,
      subscription_id TEXT,
      stato       TEXT NOT NULL DEFAULT 'attivo' CHECK (stato IN ('attivo','disdetto')),
      aggiornato_il TEXT NOT NULL,
      livemode    INTEGER
    );
    CREATE INDEX IF NOT EXISTS pro_sub ON pro(subscription_id) WHERE subscription_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS pro_acquisti (
      session_id  TEXT PRIMARY KEY,
      piano       TEXT NOT NULL,
      wallet      TEXT,
      customer_id TEXT,
      subscription_id TEXT,
      creato_il   TEXT NOT NULL,
      livemode    INTEGER
    );
    CREATE TABLE IF NOT EXISTS shop_pagamenti (
      session_id  TEXT PRIMARY KEY,
      order_id    TEXT NOT NULL UNIQUE,
      importo_cent INTEGER NOT NULL,
      stato       TEXT NOT NULL DEFAULT 'in_attesa' CHECK (stato IN ('in_attesa','pagato','scaduto')),
      creato_il   TEXT NOT NULL,
      pagato_il   TEXT,
      livemode    INTEGER
    );
    CREATE TABLE IF NOT EXISTS xcloud_sessioni (
      session_id TEXT PRIMARY KEY,
      ws         TEXT NOT NULL,
      piano      TEXT NOT NULL,
      posti      INTEGER NOT NULL,
      creato_il  TEXT NOT NULL,
      livemode   INTEGER
    );
    CREATE TABLE IF NOT EXISTS xcloud_abbonamenti (
      subscription_id TEXT PRIMARY KEY,
      ws          TEXT NOT NULL,
      piano       TEXT NOT NULL,
      posti       INTEGER NOT NULL,
      fino_al     TEXT NOT NULL,
      stato       TEXT NOT NULL DEFAULT 'attivo' CHECK (stato IN ('attivo','disdetto')),
      customer_id TEXT,
      creato_il   TEXT NOT NULL,
      aggiornato_il TEXT NOT NULL,
      livemode    INTEGER
    );
    CREATE INDEX IF NOT EXISTS xcloud_ws ON xcloud_abbonamenti(ws);
    CREATE TABLE IF NOT EXISTS eventi_stripe (
      event_id TEXT PRIMARY KEY,
      tipo     TEXT NOT NULL,
      ricevuto_il TEXT NOT NULL
    );
  `);
  return db;
}
