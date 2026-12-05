// ZTag Pay · verifica della logica di riconoscimento su transazioni reali di mainnet (sola lettura).
// Prende trasferimenti SOL e USDC reali di un indirizzo pubblico molto attivo e controlla che
// paysRequest() riconosca l'importo esatto e rifiuti un importo maggiore di 1 unità.
import { Connection, PublicKey } from "@solana/web3.js";
import * as S from "../lib/solana.mjs";
const conn = new Connection(process.env.RPC_MAINNET || "https://api.mainnet-beta.solana.com", "confirmed");
const SRC = process.env.REPLAY_ADDR || "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const sigs = await conn.getSignaturesForAddress(new PublicKey(SRC), { limit: 40 });
let solOk = 0, usdcOk = 0, checked = 0;
for (const s of sigs) {
  if (s.err || (solOk && usdcOk) || checked > 30) continue;
  checked++;
  const ptx = await conn.getParsedTransaction(s.signature, { maxSupportedTransactionVersion: 0 });
  if (!ptx) continue;
  const t = S.sumTransfers(ptx);
  for (const [dest, lam] of t.sol) {
    if (solOk || lam <= 0n) continue;
    const r = { token: "SOL", importo: lam.toString(), recipient_wallet: dest, cluster: "mainnet" };
    if (S.paysRequest(ptx, r) && !S.paysRequest(ptx, { ...r, importo: (lam + 1n).toString() })) { solOk++; console.log("SOL ok", s.signature, dest, lam.toString()); }
  }
  for (const b of ptx.meta.postTokenBalances || []) {
    if (usdcOk || b.mint !== S.MINTS.mainnet.USDC || !b.owner) continue;
    let ata; try { ata = S.ataOf(b.owner, "mainnet"); } catch { continue; }
    const got = t.spl.get(ata + "|" + S.MINTS.mainnet.USDC) || t.spl.get(ata + "|*");
    if (!got) continue;
    const r = { token: "USDC", importo: got.toString(), recipient_wallet: b.owner, cluster: "mainnet" };
    if (S.paysRequest(ptx, r) && !S.paysRequest(ptx, { ...r, importo: (got + 1n).toString() })) { usdcOk++; console.log("USDC ok", s.signature, b.owner, got.toString()); }
  }
  const sum = S.summarize(ptx, SRC, "mainnet", s.signature);
  if (!sum) throw new Error("summarize nullo");
}
console.log(JSON.stringify({ controllate: checked, sol: solOk, usdc: usdcOk }));
if (!solOk) process.exit(2);
