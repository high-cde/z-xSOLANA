// ZTag Pay · regole: formato dei $tag, nomi riservati, indirizzi bloccati, importi, messaggio di collegamento.
// © 2026 ZDOS1.3 · interfaccia non custodial: nessuna chiave, nessun saldo, nessuna commissione.
import crypto from "node:crypto";

export const TAG_RE = /^[a-z0-9](?:[a-z0-9_]{1,18})[a-z0-9]$/; // 3-20 caratteri, niente _ all'inizio o alla fine
export const RESERVED = new Set([
  "zdos", "zdos13", "zdos1_3", "zdos_13", "zdoscore", "zdos_core", "admin", "administrator", "support", "supporto", "help", "aiuto",
  "velvet", "ourvelvet", "doc", "root", "staff", "team", "official", "ufficiale", "security", "sicurezza", "moderator", "mod",
  "system", "sistema", "api", "www", "pay", "ztag", "ztagpay", "tag", "x", "xzdos", "x_zdos", "zdesk", "zlang", "kira", "aesir",
  "znote", "zpulse", "zswap", "xcloud", "dsn", "netkali", "highkali", "dom", "domcoin", "lsd", "treasury", "tesoreria", "wallet",
  "solana", "phantom", "usdc", "sol", "circle", "cashapp", "zcash", "null", "undefined", "test", "info", "billing", "abuse",
  "legal", "legale", "privacy", "termini", "notifiche", "noreply", "no_reply",
]);

export function normTag(s) {
  if (typeof s !== "string") return "";
  return s.trim().replace(/^[$@]/, "").toLowerCase();
}
export function tagProblem(tag) {
  if (!tag) return "Scrivi un $tag.";
  if (tag.length < 3 || tag.length > 20) return "Il $tag deve avere da 3 a 20 caratteri.";
  if (!TAG_RE.test(tag)) return "Solo lettere minuscole, numeri e _ (non all'inizio o alla fine).";
  if (/__/.test(tag)) return "Niente __ doppio.";
  if (RESERVED.has(tag) || /^zdos/.test(tag) || /(^|_)(admin|support|staff|official)($|_)/.test(tag)) return "Questo $tag è riservato.";
  return null;
}

// Indirizzi a cui non si manda mai: programmi di sistema, sysvar, mint noti, inceneritore.
export const BLOCKED = new Map([
  ["11111111111111111111111111111111", "System Program"],
  ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "Token Program"],
  ["TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", "Token-2022 Program"],
  ["ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", "Associated Token Program"],
  ["MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", "Memo Program"],
  ["Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo", "Memo Program v1"],
  ["ComputeBudget111111111111111111111111111111", "Compute Budget Program"],
  ["Vote111111111111111111111111111111111111111", "Vote Program"],
  ["Stake11111111111111111111111111111111111111", "Stake Program"],
  ["Config1111111111111111111111111111111111111", "Config Program"],
  ["AddressLookupTab1e1111111111111111111111111", "Address Lookup Table Program"],
  ["BPFLoader1111111111111111111111111111111111", "BPF Loader"],
  ["BPFLoader2111111111111111111111111111111111", "BPF Loader 2"],
  ["BPFLoaderUpgradeab1e11111111111111111111111", "BPF Upgradeable Loader"],
  ["Ed25519SigVerify111111111111111111111111111", "Ed25519 Program"],
  ["KeccakSecp256k11111111111111111111111111111", "Secp256k1 Program"],
  ["SysvarC1ock11111111111111111111111111111111", "Sysvar Clock"],
  ["SysvarRent111111111111111111111111111111111", "Sysvar Rent"],
  ["SysvarRecentB1ockHashes11111111111111111111", "Sysvar RecentBlockhashes"],
  ["Sysvar1nstructions1111111111111111111111111", "Sysvar Instructions"],
  ["SysvarStakeHistory1111111111111111111111111", "Sysvar StakeHistory"],
  ["SysvarEpochSchedu1e111111111111111111111111", "Sysvar EpochSchedule"],
  ["SysvarFees111111111111111111111111111111111", "Sysvar Fees"],
  ["SysvarS1otHashes111111111111111111111111111", "Sysvar SlotHashes"],
  ["metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s", "Metaplex Token Metadata"],
  ["1nc1nerator11111111111111111111111111111111", "Inceneritore (burn)"],
  ["So11111111111111111111111111111111111111112", "Mint wSOL"],
  ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "Mint USDC"],
  ["4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU", "Mint USDC devnet"],
]);
export function blockedReason(addr) {
  if (BLOCKED.has(addr)) return BLOCKED.get(addr);
  if (/^Sysvar/.test(addr)) return "Sysvar";
  return null;
}

// Importi: stringa decimale -> unità atomiche, senza virgola mobile.
export const TOKENS = {
  SOL: { decimals: 9, max: "1000" },
  USDC: { decimals: 6, max: "50000" },
};
export function toAtomic(str, decimals) {
  if (typeof str === "number") str = String(str);
  if (typeof str !== "string") return null;
  const s = str.trim().replace(",", ".");
  if (!/^\d{1,9}(\.\d+)?$/.test(s)) return null;
  const [i, f = ""] = s.split(".");
  if (f.length > decimals) return null;
  return BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}
export function fromAtomic(a, decimals) {
  a = BigInt(a);
  const d = 10n ** BigInt(decimals);
  const i = a / d, f = (a % d).toString().padStart(decimals, "0").replace(/0+$/, "");
  return f ? `${i}.${f}` : `${i}`;
}
export function amountProblem(token, str) {
  const t = TOKENS[token];
  if (!t) return { err: "Token non supportato (SOL o USDC)." };
  const a = toAtomic(str, t.decimals);
  if (a === null) return { err: `Importo non valido (massimo ${t.decimals} decimali).` };
  if (a <= 0n) return { err: "L'importo deve essere maggiore di zero." };
  if (a > toAtomic(t.max, t.decimals)) return { err: `Importo oltre il limite di ${t.max} ${token} per singolo pagamento.` };
  return { atomic: a };
}

// Messaggio firmato che collega un $tag a un wallet (ASCII stampabile: Phantom mobile rifiuta altri caratteri).
export function linkMessage({ tag, wallet, site, nonce, issuedAt }) {
  return `ZTag Pay v1 - collegamento\nTag: $${tag}\nWallet: ${wallet}\nSito: ${site}\nNonce: ${nonce}\nIssued At: ${issuedAt}\n` +
    `Questa firma collega il tag al wallet. Non e una transazione e non muove fondi.`;
}
export function parseLinkMessage(m) {
  const r = /^ZTag Pay v1 - collegamento\nTag: \$([a-z0-9_]{3,20})\nWallet: ([1-9A-HJ-NP-Za-km-z]{32,44})\nSito: ([a-z0-9.-]+)\nNonce: ([a-f0-9]{32})\nIssued At: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)\nQuesta firma collega il tag al wallet\. Non e una transazione e non muove fondi\.$/.exec(String(m || ""));
  return r ? { tag: r[1], wallet: r[2], site: r[3], nonce: r[4], issuedAt: r[5] } : null;
}

// Verifica Ed25519 con node:crypto (chiave pubblica grezza di 32 byte).
const SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
export function verifyEd25519(message, sig, pub32) {
  try {
    const key = crypto.createPublicKey({ key: Buffer.concat([SPKI_PREFIX, Buffer.from(pub32)]), format: "der", type: "spki" });
    return crypto.verify(null, Buffer.from(message, "utf8"), key, Buffer.from(sig));
  } catch { return false; }
}
export function decodeSig(s) {
  if (typeof s !== "string") return null;
  s = s.trim();
  if (!s || s.length > 200) return null;
  try { const b = Buffer.from(s, "base64"); if (b.length === 64) return b; } catch {}
  return null;
}
export const newId = (n = 10) => { const a = "abcdefghijkmnpqrstuvwxyz23456789"; const b = crypto.randomBytes(n); let o = ""; for (let i = 0; i < n; i++) o += a[b[i] % a.length]; return o; };
export const ipHash = (ip, salt) => crypto.createHash("sha256").update(String(salt) + "|" + String(ip)).digest("hex").slice(0, 24);
