// Velvet Shop · Solana Pay non custodial (transaction request). © 2026 ZDOS1.3 · P.IVA 11040550961
// Il server NON ha chiavi: costruisce una transazione non firmata in cui chi compra paga
// direttamente il wallet del creator e, nella stessa transazione, la commissione ZDOS1.3.
// Lo sblocco avviene solo dopo la verifica on-chain tramite la chiave di riferimento (reference).
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction, Keypair } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction, TOKEN_PROGRAM_ID } from "@solana/spl-token";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
export const TOKENS = { SOL: { decimals: 9 }, USDC: { decimals: 6, mint: USDC_MINT } };

export function isPubkey(s) {
  if (typeof s !== "string" || s.length < 32 || s.length > 44) return false;
  try { new PublicKey(s); return true; } catch { return false; }
}
export function newReference() { return Keypair.generate().publicKey.toBase58(); }

// Prezzi EUR da CoinGecko (cache 60 s). Il preventivo vale per la durata dell'ordine.
let priceCache = { t: 0, v: null };
export async function eurPrices(fetchImpl = fetch) {
  if (priceCache.v && Date.now() - priceCache.t < 60_000) return priceCache.v;
  const r = await fetchImpl("https://api.coingecko.com/api/v3/simple/price?ids=solana,usd-coin&vs_currencies=eur", { signal: AbortSignal.timeout(8000), headers: { accept: "application/json" } });
  if (!r.ok) throw new Error("prezzo non disponibile (" + r.status + ")");
  const j = await r.json();
  const sol = Number(j && j.solana && j.solana.eur), usdc = Number(j && j["usd-coin"] && j["usd-coin"].eur);
  if (!(sol > 0) || !(usdc > 0)) throw new Error("prezzo non valido");
  priceCache = { t: Date.now(), v: { SOL: sol, USDC: usdc, il: new Date().toISOString() } };
  return priceCache.v;
}

// importo in centesimi di euro -> unità atomiche del token (arrotondato per eccesso a favore del venditore)
export function quoteAtomic(cent, eurPerToken, decimals) {
  const units = (cent / 100) / eurPerToken;
  return BigInt(Math.ceil(units * 10 ** decimals));
}
export function splitFee(total, feeBps, skipFee) {
  const fee = skipFee ? 0n : (total * BigInt(feeBps)) / 10000n;
  return { creator: total - fee, fee };
}

export function makeConnection(rpcUrl) { return new Connection(rpcUrl, "confirmed"); }

// q = { token, total, creator, fee, creatorWallet, feeWallet, reference }  (importi come stringhe)
export async function buildTransaction(conn, payerStr, q, orderId) {
  const payer = new PublicKey(payerStr);
  const ref = new PublicKey(q.reference);
  const creator = new PublicKey(q.creatorWallet);
  const fee = BigInt(q.fee);
  const tx = new Transaction();
  const ixs = [];
  if (q.token === "SOL") {
    const a = SystemProgram.transfer({ fromPubkey: payer, toPubkey: creator, lamports: BigInt(q.creator) });
    a.keys.push({ pubkey: ref, isSigner: false, isWritable: false });
    ixs.push(a);
    if (fee > 0n) ixs.push(SystemProgram.transfer({ fromPubkey: payer, toPubkey: new PublicKey(q.feeWallet), lamports: fee }));
  } else {
    const mint = new PublicKey(USDC_MINT);
    const src = getAssociatedTokenAddressSync(mint, payer, true);
    const dst = getAssociatedTokenAddressSync(mint, creator, true);
    const dstInfo = await conn.getAccountInfo(dst);
    if (!dstInfo) ixs.push(createAssociatedTokenAccountIdempotentInstruction(payer, dst, creator, mint));
    const t = createTransferCheckedInstruction(src, mint, dst, payer, BigInt(q.creator), 6);
    t.keys.push({ pubkey: ref, isSigner: false, isWritable: false });
    ixs.push(t);
    if (fee > 0n) {
      const feeOwner = new PublicKey(q.feeWallet);
      const fdst = getAssociatedTokenAddressSync(mint, feeOwner, true);
      const fInfo = await conn.getAccountInfo(fdst);
      if (!fInfo) ixs.push(createAssociatedTokenAccountIdempotentInstruction(payer, fdst, feeOwner, mint));
      ixs.push(createTransferCheckedInstruction(src, mint, fdst, payer, fee, 6));
    }
  }
  ixs.push(new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from("Velvet Shop ordine " + orderId, "utf8") }));
  tx.add(...ixs);
  tx.feePayer = payer;
  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  return tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
}

// Somma i trasferimenti verso ogni destinazione in una transazione parsata.
export function sumTransfers(ptx) {
  const out = { sol: new Map(), spl: new Map() };
  const all = [];
  const msg = ptx && ptx.transaction && ptx.transaction.message;
  if (msg && Array.isArray(msg.instructions)) all.push(...msg.instructions);
  const inner = ptx && ptx.meta && ptx.meta.innerInstructions;
  if (Array.isArray(inner)) for (const g of inner) if (Array.isArray(g.instructions)) all.push(...g.instructions);
  for (const ix of all) {
    const p = ix && ix.parsed; if (!p || typeof p !== "object") continue;
    const info = p.info || {};
    if (ix.program === "system" && p.type === "transfer") {
      out.sol.set(info.destination, (out.sol.get(info.destination) || 0n) + BigInt(info.lamports));
    } else if (ix.program === "spl-token" && p.type === "transferChecked" && info.tokenAmount) {
      const k = info.destination + "|" + info.mint;
      out.spl.set(k, (out.spl.get(k) || 0n) + BigInt(info.tokenAmount.amount));
    }
  }
  return out;
}

export function checkPaid(ptx, q) {
  if (!ptx || !ptx.meta || ptx.meta.err) return false;
  const s = sumTransfers(ptx);
  const fee = BigInt(q.fee);
  if (q.token === "SOL") {
    if ((s.sol.get(q.creatorWallet) || 0n) < BigInt(q.creator)) return false;
    if (fee > 0n && (s.sol.get(q.feeWallet) || 0n) < fee) return false;
    return true;
  }
  const mint = new PublicKey(USDC_MINT);
  const dst = getAssociatedTokenAddressSync(mint, new PublicKey(q.creatorWallet), true).toBase58();
  if ((s.spl.get(dst + "|" + USDC_MINT) || 0n) < BigInt(q.creator)) return false;
  if (fee > 0n) {
    const fdst = getAssociatedTokenAddressSync(mint, new PublicKey(q.feeWallet), true).toBase58();
    if ((s.spl.get(fdst + "|" + USDC_MINT) || 0n) < fee) return false;
  }
  return true;
}

// Cerca una transazione confermata che contiene la reference e paga gli importi attesi.
export async function findPayment(conn, q) {
  const sigs = await conn.getSignaturesForAddress(new PublicKey(q.reference), { limit: 10 }, "confirmed");
  for (const s of sigs) {
    if (s.err) continue;
    const ptx = await conn.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
    if (checkPaid(ptx, q)) return s.signature;
  }
  return null;
}
export { TOKEN_PROGRAM_ID };
