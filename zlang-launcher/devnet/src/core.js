// ZLang by ZDOS — modulo catena (caricato solo quando serve). Web3 + SPL Token + verifica firme.
import { Connection, PublicKey, Keypair, Transaction, TransactionInstruction, SystemProgram, ComputeBudgetProgram, LAMPORTS_PER_SOL } from '@solana/web3.js';
import * as spl from '@solana/spl-token';
import nacl from 'tweetnacl';
import { Buffer } from 'buffer';

export { Connection, PublicKey, Keypair, Transaction, TransactionInstruction, SystemProgram, ComputeBudgetProgram, LAMPORTS_PER_SOL, spl, nacl, Buffer };

export const TOKEN_PROGRAM = spl.TOKEN_PROGRAM_ID;
export const TOKEN_2022_PROGRAM = spl.TOKEN_2022_PROGRAM_ID;
export const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
export const METADATA_PROGRAM = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');

/** Istruzioni di priorità (unità di calcolo e prezzo). */
export function priorityIxs(settings) {
  const ixs = [];
  if (settings && settings.cuLimit > 0) ixs.push(ComputeBudgetProgram.setComputeUnitLimit({ units: settings.cuLimit }));
  if (settings && settings.cuPrice > 0) ixs.push(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: settings.cuPrice }));
  return ixs;
}

/** Chiude i conti token vuoti indicati (istruzioni closeAccount). */
export function closeAccountIxs(owner, accounts) {
  return accounts.map(a => spl.createCloseAccountInstruction(new PublicKey(a.pubkey), owner, owner, [], new PublicKey(a.program)));
}

/** Verifica una firma ed25519 su un messaggio. */
export function verifySignature(msgBytes, sigBytes, pubkeyBytes) {
  return nacl.sign.detached.verify(msgBytes, sigBytes, pubkeyBytes);
}

/** Attende la conferma di una firma, solo via HTTP (nessun websocket). */
export async function confirmSig(conn, sig, { timeoutMs = 60000 } = {}) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const r = await conn.getSignatureStatuses([sig], { searchTransactionHistory: false });
    const s = r && r.value && r.value[0];
    if (s) {
      if (s.err) throw new Error('Transazione rifiutata: ' + JSON.stringify(s.err));
      if (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized') return s;
    }
    await new Promise(r2 => setTimeout(r2, 1200));
  }
  throw new Error('Conferma non arrivata entro ' + Math.round(timeoutMs / 1000) + ' secondi (la transazione potrebbe comunque andare a buon fine: controlla l\'explorer).');
}
