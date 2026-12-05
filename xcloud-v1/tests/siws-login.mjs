// Accesso di prova con un wallet usa e getta: genera una chiave Ed25519, firma il messaggio SIWS di zdos-firma
// e restituisce il cookie di sessione. Nessun fondo, nessuna transazione.
import crypto from "node:crypto";
import { b58enc } from "../shared/engine.mjs";
export async function siwsLogin(site = "https://x-zdos.it") {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const address = b58enc(new Uint8Array(raw));
  const n = await fetch(site + "/api/firma/nonce").then((r) => r.json());
  const f = n.signIn;
  const message = `${f.domain} wants you to sign in with your Solana account:\n${address}\n\n${f.statement}\n\nURI: ${f.uri}\nVersion: ${f.version}\nChain ID: ${f.chainId}\nNonce: ${f.nonce}\nIssued At: ${f.issuedAt}\nExpiration Time: ${f.expirationTime}`;
  const sig = crypto.sign(null, Buffer.from(message, "utf8"), privateKey);
  const r = await fetch(site + "/api/firma/verify", { method: "POST", headers: { "Content-Type": "application/json", Origin: site }, body: JSON.stringify({ message, signature: sig.toString("base64"), address }) });
  const j = await r.json();
  if (!j.ok) throw new Error("SIWS: " + j.errore);
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
  return { address, cookie, token: j.token, privateKey };
}
if (import.meta.url === "file://" + process.argv[1]) { const s = await siwsLogin(); console.log(JSON.stringify({ address: s.address, cookie: s.cookie })); }
