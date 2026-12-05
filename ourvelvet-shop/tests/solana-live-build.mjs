// Costruisce (senza inviare) una transazione Solana Pay su mainnet e la simula: nessuna firma, nessun fondo mosso.
import * as sol from "../server/lib/solana.mjs";
import { Keypair, Transaction } from "@solana/web3.js";
const conn = sol.makeConnection(process.env.RPC || "https://api.mainnet-beta.solana.com");
const payer = Keypair.generate().publicKey.toBase58();
for (const token of ["SOL", "USDC"]) {
  const q = { token, total: "1100", creator: "1000", fee: "100", creatorWallet: Keypair.generate().publicKey.toBase58(), feeWallet: Keypair.generate().publicKey.toBase58(), reference: sol.newReference() };
  const b64 = await sol.buildTransaction(conn, payer, q, "testordine");
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  console.log(token, "istruzioni:", tx.instructions.map((i) => i.programId.toBase58().slice(0, 8)).join(","), "reference presente:", tx.instructions.some((i) => i.keys.some((k) => k.pubkey.toBase58() === q.reference)));
  const sim = await conn.simulateTransaction(tx);
  console.log(token, "simulazione (atteso errore fondi, wallet vuoto):", JSON.stringify(sim.value.err));
}
const p = await sol.eurPrices(); console.log("prezzi EUR", p);
