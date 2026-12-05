// ZTag Pay · Solana: richieste di trasferimento (Solana Pay), transazioni non firmate, verifica per reference, storico.
// Il server NON ha chiavi e non firma nulla: costruisce solo transazioni che l'utente firma nel suo wallet.
// © 2026 ZDOS1.3
import { Connection, PublicKey, SystemProgram, Transaction, TransactionInstruction, Keypair } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, createAssociatedTokenAccountIdempotentInstruction, createTransferCheckedInstruction } from "@solana/spl-token";
import { fromAtomic, TOKENS } from "./rules.mjs";

export const MINTS = {
  mainnet: { USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" },
  devnet: { USDC: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU" },
};
export const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const SYSTEM = "11111111111111111111111111111111";
const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);

export function isPubkey(s) {
  if (typeof s !== "string" || s.length < 32 || s.length > 44 || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(s)) return false;
  try { return new PublicKey(s).toBytes().length === 32; } catch { return false; }
}
export const pubBytes = (s) => new PublicKey(s).toBytes();
export const newReference = () => Keypair.generate().publicKey.toBase58();
export const makeConnection = (url) => new Connection(url, "confirmed");

// URL Solana Pay (transfer request): il wallet costruisce da sé il trasferimento.
export function solanaPayUrl({ recipient, token, atomic, reference, cluster, label, message }) {
  const q = new URLSearchParams();
  q.set("amount", fromAtomic(atomic, TOKENS[token].decimals));
  if (token === "USDC") q.set("spl-token", MINTS[cluster].USDC);
  q.set("reference", reference);
  if (label) q.set("label", label);
  if (message) q.set("message", message);
  return `solana:${recipient}?` + q.toString().replace(/\+/g, "%20");
}

// Controllo del destinatario: blocca programmi, conti token e mint; avvisa su indirizzi mai usati o fuori curva.
export async function inspectRecipient(conn, addr) {
  const out = { esiste: false, blocco: null, avvisi: [] };
  const pk = new PublicKey(addr);
  if (!PublicKey.isOnCurve(pk.toBytes())) out.avvisi.push("fuori_curva");
  const info = await conn.getAccountInfo(pk, "confirmed");
  if (!info) { out.avvisi.push("mai_usato"); return out; }
  out.esiste = true;
  const owner = info.owner.toBase58();
  if (info.executable) out.blocco = "È un programma, non un wallet.";
  else if (TOKEN_PROGRAMS.has(owner)) out.blocco = "È un conto token o un mint, non un wallet: chiedi l'indirizzo del wallet.";
  else if (owner !== SYSTEM) out.avvisi.push("non_wallet");
  return out;
}

// Transazione non firmata: trasferimento diretto al destinatario, reference come chiave in sola lettura, memo fisso.
export async function buildTransfer(conn, { payer, recipient, token, atomic, reference, cluster }) {
  const p = new PublicKey(payer), to = new PublicKey(recipient), ref = new PublicKey(reference);
  const ixs = [];
  if (token === "SOL") {
    const t = SystemProgram.transfer({ fromPubkey: p, toPubkey: to, lamports: BigInt(atomic) });
    t.keys.push({ pubkey: ref, isSigner: false, isWritable: false });
    ixs.push(t);
  } else {
    const mint = new PublicKey(MINTS[cluster].USDC);
    const src = getAssociatedTokenAddressSync(mint, p, true);
    const dst = getAssociatedTokenAddressSync(mint, to, true);
    const srcInfo = await conn.getAccountInfo(src, "confirmed");
    if (!srcInfo) throw Object.assign(new Error("Il wallet che paga non ha un conto USDC."), { status: 400 });
    if (!(await conn.getAccountInfo(dst, "confirmed"))) ixs.push(createAssociatedTokenAccountIdempotentInstruction(p, dst, to, mint));
    const t = createTransferCheckedInstruction(src, mint, dst, p, BigInt(atomic), 6);
    t.keys.push({ pubkey: ref, isSigner: false, isWritable: false });
    ixs.push(t);
  }
  ixs.push(new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from("ZTag Pay", "utf8") }));
  const tx = new Transaction().add(...ixs);
  tx.feePayer = p;
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  return { tx, base64: tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64"), lastValidBlockHeight };
}

// Somma i trasferimenti di una transazione parsata (istruzioni e istruzioni interne).
export function sumTransfers(ptx) {
  const sol = new Map(), spl = new Map(); // spl: conto destinazione -> importo
  const all = [];
  const msg = ptx && ptx.transaction && ptx.transaction.message;
  if (msg && Array.isArray(msg.instructions)) all.push(...msg.instructions);
  const inner = ptx && ptx.meta && ptx.meta.innerInstructions;
  if (Array.isArray(inner)) for (const g of inner) if (Array.isArray(g.instructions)) all.push(...g.instructions);
  let payer = null;
  for (const ix of all) {
    const p = ix && ix.parsed; if (!p || typeof p !== "object") continue;
    const info = p.info || {};
    if (ix.program === "system" && p.type === "transfer") {
      sol.set(info.destination, (sol.get(info.destination) || 0n) + BigInt(info.lamports));
      payer = payer || info.source;
    } else if ((ix.program === "spl-token") && (p.type === "transferChecked" || p.type === "transfer")) {
      const amt = info.tokenAmount ? info.tokenAmount.amount : info.amount;
      if (amt == null) continue;
      if (p.type === "transferChecked" && info.mint) spl.set(info.destination + "|" + info.mint, (spl.get(info.destination + "|" + info.mint) || 0n) + BigInt(amt));
      spl.set(info.destination + "|*", (spl.get(info.destination + "|*") || 0n) + BigInt(amt));
      payer = payer || info.authority || info.multisigAuthority;
    }
  }
  return { sol, spl, payer };
}

export function ataOf(owner, cluster) {
  return getAssociatedTokenAddressSync(new PublicKey(MINTS[cluster].USDC), new PublicKey(owner), true).toBase58();
}

// Una transazione paga la richiesta se trasferisce almeno l'importo al destinatario (o al suo conto USDC).
export function paysRequest(ptx, r) {
  if (!ptx || !ptx.meta || ptx.meta.err) return null;
  const s = sumTransfers(ptx);
  const need = BigInt(r.importo);
  let got = 0n;
  if (r.token === "SOL") got = s.sol.get(r.recipient_wallet) || 0n;
  else {
    const dst = ataOf(r.recipient_wallet, r.cluster);
    const mint = MINTS[r.cluster].USDC;
    // transferChecked indica il mint; "transfer" semplice no, ma il conto di destinazione è l'ATA USDC del destinatario
    got = s.spl.get(dst + "|" + mint) || s.spl.get(dst + "|*") || 0n;
  }
  if (got < need) return null;
  return { payer: s.payer || null };
}

export async function findPayment(conn, r) {
  const sigs = await conn.getSignaturesForAddress(new PublicKey(r.reference), { limit: 10 }, "confirmed");
  for (const s of sigs) {
    if (s.err) continue;
    const ptx = await conn.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
    const ok = paysRequest(ptx, r);
    if (ok) return { signature: s.signature, payer: ok.payer, blockTime: s.blockTime || null };
  }
  return null;
}

// Storico: movimenti SOL e USDC del wallet, ricavati da saldi prima/dopo; controparte e reference se riconoscibili.
export function summarize(ptx, wallet, cluster, sig) {
  if (!ptx || !ptx.meta) return null;
  const keys = ptx.transaction.message.accountKeys.map((k) => (typeof k === "string" ? k : k.pubkey.toBase58 ? k.pubkey.toBase58() : String(k.pubkey)));
  const i = keys.indexOf(wallet);
  const fee = BigInt(ptx.meta.fee || 0);
  let solDelta = 0n;
  if (i >= 0) solDelta = BigInt(ptx.meta.postBalances[i]) - BigInt(ptx.meta.preBalances[i]);
  const feePaid = keys[0] === wallet;
  if (feePaid) solDelta += fee; // la commissione di rete si mostra a parte
  const mint = MINTS[cluster].USDC;
  const bal = (arr) => { let t = 0n; for (const b of arr || []) if (b.owner === wallet && b.mint === mint) t += BigInt(b.uiTokenAmount.amount); return t; };
  const usdcDelta = bal(ptx.meta.postTokenBalances) - bal(ptx.meta.preTokenBalances);
  const s = sumTransfers(ptx);
  let counterparty = null;
  if (solDelta < 0n || usdcDelta < 0n) {
    for (const [d, v] of s.sol) if (d !== wallet && v > 0n) { counterparty = d; break; }
    if (!counterparty) for (const [k] of s.spl) { if (k.endsWith("|*")) continue; const acc = k.split("|")[0]; const owner = ownerOfTokenAccount(ptx, acc); if (owner && owner !== wallet) { counterparty = owner; break; } }
  } else if (solDelta > 0n || usdcDelta > 0n) counterparty = s.payer && s.payer !== wallet ? s.payer : null;
  const memos = [];
  for (const ix of ptx.transaction.message.instructions) if (ix.program === "spl-memo" && typeof ix.parsed === "string") memos.push(ix.parsed.slice(0, 80));
  return {
    signature: sig, time: ptx.blockTime || null, ok: !ptx.meta.err, keys,
    sol: solDelta.toString(), usdc: usdcDelta.toString(), fee: feePaid ? fee.toString() : "0",
    controparte: counterparty, memo: memos[0] || null, ztag: memos.includes("ZTag Pay"),
  };
}
function ownerOfTokenAccount(ptx, acc) {
  const keys = ptx.transaction.message.accountKeys.map((k) => (typeof k === "string" ? k : k.pubkey.toBase58()));
  const idx = keys.indexOf(acc);
  for (const b of [...(ptx.meta.postTokenBalances || []), ...(ptx.meta.preTokenBalances || [])]) if (b.accountIndex === idx && b.owner) return b.owner;
  return null;
}

export async function history(conn, wallet, cluster, limit = 15) {
  const ata = ataOf(wallet, cluster);
  const [a, b] = await Promise.all([
    conn.getSignaturesForAddress(new PublicKey(wallet), { limit }, "confirmed"),
    conn.getSignaturesForAddress(new PublicKey(ata), { limit }, "confirmed").catch(() => []),
  ]);
  const seen = new Map();
  for (const s of [...a, ...b]) if (!seen.has(s.signature)) seen.set(s.signature, s);
  const list = [...seen.values()].sort((x, y) => (y.blockTime || 0) - (x.blockTime || 0)).slice(0, limit);
  const out = [];
  for (let i = 0; i < list.length; i += 4) {
    const chunk = list.slice(i, i + 4);
    const res = await Promise.all(chunk.map((s) => conn.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }).catch(() => null)));
    res.forEach((ptx, j) => { const x = summarize(ptx, wallet, cluster, chunk[j].signature); if (x) out.push(x); });
  }
  return out;
}
