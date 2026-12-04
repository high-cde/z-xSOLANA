(function () {
  const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  function toB58(bytes) {
    let digits = [0];
    for (let i = 0; i < bytes.length; i++) {
      let carry = bytes[i];
      for (let j = 0; j < digits.length; j++) {
        carry += digits[j] << 8;
        digits[j] = carry % 58;
        carry = (carry / 58) | 0;
      }
      while (carry > 0) { digits.push(carry % 58); carry = (carry / 58) | 0; }
    }
    let out = "";
    for (let k = 0; k < bytes.length && bytes[k] === 0; k++) out += "1";
    for (let q = digits.length - 1; q >= 0; q--) out += B58[digits[q]];
    return out;
  }
  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  async function generateSolanaAccount(alias) {
    // FIX 28/11/2026: prima la "pubkey" era lo SHA-256 del seed (indirizzo senza chiave: i fondi inviati lì sarebbero persi).
    // Ora si usa un vero keypair Ed25519 Solana generato nel browser.
    if (!window.solanaWeb3 || !window.solanaWeb3.Keypair) throw new Error("Libreria Solana Web3 non caricata: ricarica la pagina.");
    const kp = window.solanaWeb3.Keypair.generate();
    const pubkey = kp.publicKey.toBase58();
    const secretB58 = toB58(kp.secretKey); // 64 byte (formato importabile in Phantom)
    const acct = { v: 2, alias: alias || "ZDOS-" + pubkey.slice(0, 4), pubkey, secretB58, createdAt: new Date().toISOString() };
    localStorage.setItem("zdos_sovereign_account", JSON.stringify(acct));
    return acct;
  }
  function getStoredAccount() {
    try {
      const a = JSON.parse(localStorage.getItem("zdos_sovereign_account") || "null");
      if (a && a.v !== 2) { // account generato dalla vecchia versione: indirizzo non valido, lo metto da parte senza cancellarlo
        localStorage.setItem("zdos_sovereign_account_legacy", JSON.stringify(a));
        localStorage.removeItem("zdos_sovereign_account");
        return null;
      }
      return a;
    } catch (_) { return null; }
  }
  async function signWithZdosValidator(actionLabel, payloadObj) {
    const acct = getStoredAccount() || await generateSolanaAccount("ZDOS-Validator");
    const ts = new Date().toISOString();
    const digestHex = await sha256Hex(JSON.stringify({ system: "ZDOS-VALIDATOR", signer: acct.pubkey, action: actionLabel, ts, payload: payloadObj }) + ":" + acct.secretB58);
    const sigBytes = new Uint8Array(digestHex.match(/.{2}/g).map(h => parseInt(h, 16)));
    return { signer: acct.pubkey, action: actionLabel, signature: "zSig" + toB58(sigBytes).slice(0, 82), receiptHash: digestHex, ts };
  }
  window.ZDOS_KIT = {
    MINTS: {
      LSD: "FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP",
      OV: "2EN6Y1zM4yyt41gE2muzdJSAgRCAZiXqnmkgpbrspump",
      DSN: "35w74RT77BPSYNpmzpvxmR9wu2ihpgzubKy4bkGHR3F4",
      TREASURY: "6C61wDacAtx3QHQYVw17fnm5GEaEAnc1XienNJKn2bsD"
    },
    DEX_TOOLS: [
      { name: "zSWAP Sovereign DEX", tag: "Nativo ZDOS", url: "https://swap.x-zdos.it/" },
      { name: "Jupiter Aggregator", tag: "Swap SPL", url: "https://jup.ag/swap/SOL-FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP" },
      { name: "Raydium AMM / CLMM", tag: "Liquidity Pool", url: "https://raydium.io/swap/?inputMint=sol&outputMint=FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP" },
      { name: "Orca Whirlpools", tag: "Concentrated DEX", url: "https://www.orca.so/" },
      { name: "Meteora DLMM", tag: "Dynamic Pools", url: "https://app.meteora.ag/" },
      { name: "Solscan VELVET ($OV)", tag: "Mainnet Explorer", url: "https://solscan.io/token/2EN6Y1zM4yyt41gE2muzdJSAgRCAZiXqnmkgpbrspump" },
      { name: "Solscan Token L$D", tag: "Mainnet Explorer", url: "https://solscan.io/token/FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP" },
      { name: "DexScreener Live", tag: "Charts & Pairs", url: "https://dexscreener.com/solana/FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP" }
    ],
    SOCIALS: [
      { name: "X (@ZDOS_Core)", url: "https://x.com/ZDOS_Core" },
      { name: "Discord Velvet & ZDOS", url: "https://discord.com/invite/velvethub" },
      { name: "VelvetHub Portal", url: "https://velvet.x-zdos.it/" },
      { name: "OurVelvet Magazine", url: "https://ourvelvet.online/" },
      { name: "unMineable BONK", url: "https://unmineable.com/coins/BONK" }
    ],
    generateSolanaAccount, getStoredAccount, signWithZdosValidator,
    openValidatorModal(actionLabel, payloadObj, onApproved) {
      let modal = document.getElementById("zdosValidatorModal");
      if (!modal) {
        modal = document.createElement("div");
        modal.id = "zdosValidatorModal";
        modal.style.cssText = "position:fixed;inset:0;background:rgba(2,5,14,0.88);backdrop-filter:blur(12px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;";
        document.body.appendChild(modal);
      }
      const acct = getStoredAccount();
      modal.innerHTML = `<div style="width:100%;max-width:430px;background:#0b1121;border:1px solid rgba(34,211,238,0.45);border-radius:18px;padding:18px;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;">
        <div style="display:flex;justify-content:space-between;margin-bottom:10px;"><span style="font-size:11.5px;font-weight:700;color:#22d3ee;">ZDOS VALIDATOR · RICEVUTA LOCALE</span><span style="font-size:10.5px;color:#6ee7b7;">NON È UNA TX SOLANA</span></div>
        <div style="font-size:14px;font-weight:700;margin-bottom:6px;">${actionLabel}</div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:10px;word-break:break-all;">Firmatario: <span style="font-family:monospace;color:#facc15;">${acct ? acct.pubkey : "Auto-generato"}</span></div>
        <pre style="background:#040711;border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:10px;font-size:11px;color:#cbd5e1;max-height:130px;overflow:auto;margin-bottom:14px;white-space:pre-wrap;word-break:break-all;">${JSON.stringify(payloadObj, null, 2)}</pre>
        <div style="display:flex;gap:8px;">
          <button id="zValCancel" style="flex:1;padding:10px;border-radius:10px;border:1px solid rgba(148,163,184,0.25);background:rgba(255,255,255,0.04);color:#cbd5e1;font-weight:600;cursor:pointer;">Annulla</button>
          <button id="zValApprove" style="flex:1.4;padding:10px;border-radius:10px;border:1px solid rgba(34,211,238,0.5);background:linear-gradient(135deg,#0891b2,#7c3aed);color:#fff;font-weight:700;cursor:pointer;">Firma &amp; Valida Ora</button>
        </div></div>`;
      modal.style.display = "flex";
      document.getElementById("zValCancel").onclick = () => { modal.style.display = "none"; };
      document.getElementById("zValApprove").onclick = async () => {
        const receipt = await signWithZdosValidator(actionLabel, payloadObj);
        modal.style.display = "none";
        if (onApproved) onApproved(receipt);
      };
    }
  };
})();