// xCLOUD by ZDOS — primitive crittografiche condivise (browser + Node >= 20, solo WebCrypto).
// Nessuna dipendenza. Il server usa solo seal() (chiave pubblica del workspace) e gli hash.
const C = globalThis.crypto;
const S = C.subtle;
const te = new TextEncoder(), td = new TextDecoder();

export const b64u = {
  enc(u8) { u8 = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8); let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  dec(s) { s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; },
};
export const utf8 = { enc: (s) => te.encode(s), dec: (u) => td.decode(u) };
export const randomBytes = (n) => C.getRandomValues(new Uint8Array(n));
export const randomId = (n = 12) => b64u.enc(randomBytes(n));

export async function sha256(bytes) { return new Uint8Array(await S.digest("SHA-256", typeof bytes === "string" ? te.encode(bytes) : bytes)); }
export async function sha256hex(bytes) { return [...await sha256(bytes)].map((b) => b.toString(16).padStart(2, "0")).join(""); }

// ---- AES-GCM simmetrica (chiave del workspace) ----
export async function genAesKey(extractable = true) { return S.generateKey({ name: "AES-GCM", length: 256 }, extractable, ["encrypt", "decrypt"]); }
export async function importAesRaw(raw, extractable = false) { return S.importKey("raw", raw, { name: "AES-GCM" }, extractable, ["encrypt", "decrypt"]); }
export async function exportRaw(key) { return new Uint8Array(await S.exportKey("raw", key)); }
export async function encBytes(key, bytes, aad) {
  const iv = randomBytes(12);
  const p = { name: "AES-GCM", iv }; if (aad) p.additionalData = te.encode(aad);
  return { iv: b64u.enc(iv), ct: b64u.enc(new Uint8Array(await S.encrypt(p, key, bytes))) };
}
export async function decBytes(key, box, aad) {
  const p = { name: "AES-GCM", iv: b64u.dec(box.iv) }; if (aad) p.additionalData = te.encode(aad);
  return new Uint8Array(await S.decrypt(p, key, b64u.dec(box.ct)));
}
export async function encJSON(key, obj, aad) { return encBytes(key, te.encode(JSON.stringify(obj)), aad); }
export async function decJSON(key, box, aad) { return JSON.parse(td.decode(await decBytes(key, box, aad))); }

// ---- ECDH P-256 (chiavi utente e chiave pubblica del workspace) ----
export async function genEcdh(extractable = true) { return S.generateKey({ name: "ECDH", namedCurve: "P-256" }, extractable, ["deriveKey", "deriveBits"]); }
export async function exportJwk(key) { const j = await S.exportKey("jwk", key); delete j.key_ops; delete j.ext; return j; }
export async function importPubJwk(jwk) { return S.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDH", namedCurve: "P-256" }, true, []); }
export async function importPrivJwk(jwk, extractable = false) { return S.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, extractable, ["deriveKey", "deriveBits"]); }
async function hkdfAes(secretBits, salt, info) {
  const base = await S.importKey("raw", secretBits, "HKDF", false, ["deriveKey"]);
  return S.deriveKey({ name: "HKDF", hash: "SHA-256", salt, info: te.encode(info) }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// seal: cifra per una chiave pubblica (ECDH effimera + HKDF + AES-GCM). Solo chi ha la privata apre.
export async function seal(pubJwk, bytes, info = "xcloud-seal-v1") {
  const pub = await importPubJwk(pubJwk);
  const eph = await genEcdh(true);
  const bits = new Uint8Array(await S.deriveBits({ name: "ECDH", public: pub }, eph.privateKey, 256));
  const epk = await exportJwk(eph.publicKey);
  const salt = te.encode(epk.x + "." + epk.y);
  const k = await hkdfAes(bits, salt, info);
  const box = await encBytes(k, bytes);
  return { epk: { kty: epk.kty, crv: epk.crv, x: epk.x, y: epk.y }, ...box };
}
export async function unseal(privKey, sealed, info = "xcloud-seal-v1") {
  const pub = await importPubJwk(sealed.epk);
  const bits = new Uint8Array(await S.deriveBits({ name: "ECDH", public: pub }, privKey, 256));
  const k = await hkdfAes(bits, te.encode(sealed.epk.x + "." + sealed.epk.y), info);
  return decBytes(k, sealed);
}
export const sealJSON = async (pubJwk, obj) => seal(pubJwk, te.encode(JSON.stringify(obj)));
export const unsealJSON = async (privKey, s) => JSON.parse(td.decode(await unseal(privKey, s)));

// ---- chiavi di sblocco (KEK) ----
export const PBKDF2_ITER = 310000;
export async function kekFromPass(pass, salt, iter = PBKDF2_ITER) {
  const base = await S.importKey("raw", te.encode(pass.normalize("NFKC")), "PBKDF2", false, ["deriveKey"]);
  return S.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
// Firma Ed25519 deterministica del wallet -> HKDF -> KEK. Stesso wallet, stesso messaggio = stessa chiave.
export async function kekFromSignature(sigBytes, salt) { return hkdfAes(sigBytes, salt, "xcloud-wallet-kek-v1"); }
export function walletKeyMessage(address) {
  return "xCLOUD by ZDOS - chiave di cifratura v1\n" +
    "Firma solo su https://x-zdos.it/xcloud/app/\n" +
    "Questa firma sblocca i tuoi workspace cifrati. Non costa nulla e non autorizza pagamenti.\n" +
    "Wallet: " + address;
}

// ---- registro verificabile: catena di hash + Merkle ----
export async function chainHash(prev, seq, author, ctHash) { return sha256hex(prev + "|" + seq + "|" + author + "|" + ctHash); }
export async function merkleRoot(hexLeaves) {
  if (!hexLeaves.length) return null;
  let level = hexLeaves.slice();
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(await sha256hex(level[i] + (level[i + 1] ?? level[i])));
    level = next;
  }
  return level[0];
}
