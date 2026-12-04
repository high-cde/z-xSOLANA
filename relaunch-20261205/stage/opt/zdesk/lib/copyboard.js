'use strict';

/**
 * Read-only copy board for ZDESK Phase 0.
 * Parses desk markdown (copy-wallets, copy-signals, copy-live).
 * No trading, no replication, no keys.
 */

const fs = require('fs');
const path = require('path');
const copypanels = require('./copypanels');
const { cache } = require('./cache');

const DESK_DIR = process.env.DESK_DIR || '/workspace/highkali-desk';
const DISCLAIMER =
  'Solo informativo, non consulenza. I risultati passati non predicono i risultati futuri. Nessuna replica automatica e nessun trade da questa dashboard.';

const PUBKEY_RE = /[1-9A-HJ-NP-Za-km-z]{32,44}/;
const TTL_MS = 15_000;

function deskFile(name) {
  return path.join(DESK_DIR, name);
}

function readDesk(name) {
  try {
    return fs.readFileSync(deskFile(name), 'utf8');
  } catch {
    return null;
  }
}

function statDesk(name) {
  try {
    const st = fs.statSync(deskFile(name));
    return { mtime: st.mtime.toISOString(), size: st.size };
  } catch {
    return null;
  }
}

function splitTableRow(line) {
  if (!line || line[0] !== '|') return null;
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map((c) => c.trim());
}

function isSepRow(cells) {
  return cells && cells.length && cells.every((c) => /^:?-{3,}:?$/.test(c.replace(/\s/g, '')));
}

function extractPubkey(text) {
  const m = String(text || '').match(PUBKEY_RE);
  return m ? m[0] : null;
}

function stripMd(s) {
  return String(s || '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function parseSignals(limit = 40) {
  const raw = readDesk('copy-signals.md');
  const st = statDesk('copy-signals.md');
  if (raw == null) return { missing: true, file: st, count: 0, rows: [] };
  const rows = [];
  for (const line of raw.split('\n')) {
    const cells = splitTableRow(line);
    if (!cells || isSepRow(cells)) continue;
    if (/Quando/i.test(cells[0] || '') && /Wallet/i.test(cells[1] || '')) continue;
    const when = stripMd(cells[0] || '');
    if (!/^\d{4}-\d{2}-\d{2}/.test(when)) continue;
    rows.push({
      when,
      wallet: extractPubkey(cells[1]),
      mint: extractPubkey(cells[2]),
      size: stripMd(cells[3] || '') || null,
      price: stripMd(cells[4] || '') || null,
      tx: extractPubkey(cells[5]),
      source: stripMd(cells[6] || '') || null,
    });
  }
  const recent = rows.slice(-limit).reverse();
  return {
    missing: false,
    file: st,
    count: rows.length,
    shown: recent.length,
    lastWhen: rows.length ? rows[rows.length - 1].when : null,
    rows: recent,
  };
}

function parseLiveHistory() {
  const raw = readDesk('copy-live.md');
  const st = statDesk('copy-live.md');
  if (raw == null) {
    return { missing: true, file: st, updatedAt: null, open: [], closed: [], notes: [] };
  }
  const updatedMatch = raw.match(/Aggiornato:\s*\*\*([^*]+)\*\*/i)
    || raw.match(/Aggiornato:\s*([^\n]+)/i);
  const updatedAt = updatedMatch ? stripMd(updatedMatch[1]) : null;

  function section(heading) {
    const idx = raw.indexOf(heading);
    if (idx < 0) return '';
    const rest = raw.slice(idx);
    const next = rest.search(/\n## /);
    return next > 0 ? rest.slice(0, next) : rest;
  }

  function parseOfficialTable(sec) {
    const out = [];
    let headers = null;
    for (const line of sec.split('\n')) {
      const cells = splitTableRow(line);
      if (!cells) continue;
      if (isSepRow(cells)) continue;
      if (!headers) {
        if (cells.some((c) => /symbol|mint|quando/i.test(c))) {
          headers = cells.map((c) => stripMd(c).toLowerCase());
        }
        continue;
      }
      const rec = {};
      cells.forEach((cell, i) => {
        rec[headers[i] || ('c' + i)] = stripMd(cell);
      });
      rec.mint = extractPubkey(cells.join(' '));
      if (rec.mint || rec.symbol) out.push(rec);
    }
    return out;
  }

  const openSec = section('## OPEN');
  const closedSec = section('## CLOSED');
  const open = parseOfficialTable(openSec);
  const closed = parseOfficialTable(closedSec);

  // Legacy one-line fills (e.g. GATO 13/11) that are not in the official table.
  // Skip routine logs ("no buys", "0 open → no exits") — they are not trades.
  if (!closed.length) {
    for (const line of closedSec.split('\n')) {
      if (/no buys|no exits|nessun buy|nessuna chiusura|0 open/i.test(line)) continue;
      if (!/\bBUY\b|\bSELL\b|\bFILL\b/.test(line)) continue;
      const mint = extractPubkey(line);
      if (!mint) continue;
      const when = (line.match(/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?:\s*CET)?)/) || [])[1];
      const cells = splitTableRow(line) || [];
      const skipTz = /^(CET|CEST|UTC|GMT)$/;
      const symCell = cells.map(stripMd).find((c, i) => i > 0 && /^[A-Z][A-Z0-9]{1,10}$/.test(c) && !skipTz.test(c));
      const sym = symCell || (line.match(/\b([A-Z]{2,12})\b/g) || []).find((s) => !skipTz.test(s) && s !== 'BUY' && s !== 'SELL' && s !== 'SOL');
      const pnl = (line.match(/([−+\-]\s?[\d.,]+\s*SOL[^\|]*)/) || [])[1];
      closed.push({
        when: when || null,
        symbol: sym || null,
        mint,
        pnl: pnl ? pnl.trim() : null,
        raw: stripMd(line).slice(0, 280),
      });
    }
  }

  return {
    missing: false,
    file: st,
    updatedAt,
    wallet: '5qke6mW7k3uEw4Bk67xSyGAk5zDgsLnpLK8P8J3V7dww',
    openCount: open.length,
    closedCount: closed.length,
    open,
    closed,
  };
}

function getCopyBoard() {
  const fresh = cache.fresh('copy-board');
  if (fresh) return fresh;

  const book = copypanels.parseCopyWallets();
  const approved = (book.wallets || []).filter((w) => w.status === 'APPROVED');
  const watch = (book.wallets || []).filter((w) => w.status === 'WATCH');
  const excluded = (book.wallets || []).filter((w) => w.status === 'EXCLUDED');

  const payload = {
    disclaimer: DISCLAIMER,
    paperOnly: true,
    trading: false,
    replication: false,
    tz: 'Europe/Rome',
    now: new Date().toISOString(),
    leaderboard: {
      updatedAt: book.updatedAt,
      fileMtime: book.fileMtime,
      counts: book.counts,
      criteria: book.criteria,
      approved,
      watch,
      excluded: excluded.map((w) => ({
        address: w.address,
        status: w.status,
        closed: w.closed,
        pnl: w.pnl,
        wr: w.wr,
        hold: w.hold,
        reason: w.reason ? String(w.reason).slice(0, 180) : null,
      })),
    },
    signals: parseSignals(40),
    deskLive: parseLiveHistory(),
  };
  cache.set('copy-board', payload, TTL_MS);
  return payload;
}

module.exports = { getCopyBoard, DISCLAIMER };
