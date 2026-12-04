/* ZLang Promo 24h — prenotazione con SIWS e pagamento Solana Pay. © ZDOS1.3 */
import { Connection, PublicKey, SystemProgram, Transaction, LAMPORTS_PER_SOL } from "/launcher/chain/core.js";

const $ = (id) => document.getElementById(id);
const API = "/api/promo/";
const ALPHA = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58enc(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const size = Math.ceil(bytes.length * 1.3656) + 1;
  const b = new Uint8Array(size);
  for (const byte of bytes) {
    let c = byte;
    for (let j = size - 1; j >= 0; j--) { c += 256 * b[j]; b[j] = c % 58; c = Math.floor(c / 58); }
  }
  let i = 0; while (i < b.length && b[i] === 0) i++;
  return "1".repeat(zeros) + Array.from(b.slice(i)).map((x) => ALPHA[x]).join("");
}
function phantom() {
  return (window.phantom && window.phantom.solana) || (window.solana && window.solana.isPhantom ? window.solana : null);
}
function say(el, kind, title, lines) {
  if (!el) return;
  el.className = "zl-res on" + (kind ? " " + kind : "");
  el.innerHTML = "";
  const b = document.createElement("b");
  b.textContent = title;
  el.appendChild(b);
  (lines || []).forEach((t) => {
    const p = document.createElement("p");
    if (typeof t === "string") p.textContent = t;
    else { p.className = t.mono ? "mono" : ""; p.textContent = t.t; }
    el.appendChild(p);
  });
}
function clearErr() { ["eName","eUrl","eText","eImg"].forEach((id) => { const e = $(id); if (e) e.textContent = ""; }); }

let cfg = null;
let network = "mainnet-beta";
let session = null;
let booking = null;
let pollTimer = 0;

async function jget(url) {
  const r = await fetch(url, { credentials: "include", cache: "no-store" });
  return r.json();
}
async function jpost(url, body) {
  const r = await fetch(url, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return r.json();
}

function form() {
  return {
    name: $("fName").value,
    url: $("fUrl").value,
    text: $("fText").value,
    image: $("fImg").value,
    mint: $("fMint").value.trim(),
    network: network === "devnet" ? "devnet" : "mainnet-beta",
  };
}

function setNet(dev) {
  network = dev ? "devnet" : "mainnet-beta";
  $("netMain").classList.toggle("on", !dev);
  $("netDev").classList.toggle("on", dev);
  $("netMain").setAttribute("aria-pressed", String(!dev));
  $("netDev").setAttribute("aria-pressed", String(dev));
  $("bandNet").textContent = dev ? "DEVNET" : "MAINNET";
  if ($("netNote")) {
    $("netNote").textContent = dev
      ? "Devnet: pagamento di prova, nessun fondo reale."
      : "Mainnet: " + priceLabel() + " reali, dopo la conferma dello spazio.";
  }
}

function priceLabel() {
  const n = cfg && cfg.priceSol != null ? cfg.priceSol : 0.05;
  return String(n).replace(".", ",") + " SOL";
}

function applyCfg() {
  if (!cfg) return;
  if ($("factPrice")) $("factPrice").textContent = priceLabel();
  if ($("kvPrice")) $("kvPrice").textContent = priceLabel() + " / 24 ore";
  const live = cfg.live || 0;
  const free = Math.max(0, (cfg.maxLive || 3) - live);
  if ($("kvFree")) $("kvFree").textContent = free + " su " + (cfg.maxLive || 3) + (cfg.queued ? " · in coda: " + cfg.queued : "");
  const on = network === "devnet" ? cfg.devnetEnabled : cfg.paymentsEnabled;
  const btn = $("btnBook");
  if (btn) {
    if (!on) { btn.disabled = true; btn.textContent = "Pagamenti in attivazione"; }
    else { btn.disabled = false; btn.textContent = "Prenota e paga"; }
  }
  setNet(network === "devnet");
}

async function loadCfg() {
  try { cfg = await jget(API + "config"); applyCfg(); }
  catch { if ($("bookNote")) $("bookNote").textContent = "Configurazione non raggiungibile."; }
}

async function loadSession() {
  try {
    const s = await jget(API + "session");
    session = s && s.autenticato ? s : null;
  } catch { session = null; }
  const b = $("btnConnect");
  if (b) b.textContent = session ? "Phantom collegato" : "Collega Phantom";
  loadMine();
}

async function loadMine() {
  const ul = $("mineList");
  if (!ul) return;
  ul.innerHTML = "";
  if (!session) { ul.innerHTML = "<li class='zl-note'>Nessuno spazio: collega Phantom per vederli.</li>"; return; }
  try {
    const r = await jget(API + "mine");
    const list = (r && r.bookings) || [];
    if (!list.length) { ul.innerHTML = "<li class='zl-note'>Nessuna prenotazione ancora.</li>"; return; }
    list.forEach((it) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = "/launcher/promo/#s=" + it.id;
      a.textContent = it.name + " · " + (it.status || "") + (it.uniqueClicks != null ? " · " + it.uniqueClicks + " clic unici" : "");
      li.appendChild(a);
      ul.appendChild(li);
    });
  } catch { ul.innerHTML = "<li class='zl-note'>Elenco non disponibile.</li>"; }
}

function siwsMessage(f, address) {
  return f.domain + " wants you to sign in with your Solana account:\n" + address + "\n\n" + f.statement + "\n\n" +
    "URI: " + f.uri + "\nVersion: " + f.version + "\nChain ID: " + f.chainId + "\nNonce: " + f.nonce + "\n" +
    "Issued At: " + f.issuedAt + "\nExpiration Time: " + f.expirationTime;
}

async function connect() {
  const p = phantom();
  if (!p) { say($("payRes"), "bad", "Phantom non trovato", [{ t: "Apri questa pagina nel browser di Phantom, oppure installa l'estensione." }]); return; }
  const n = await jget("/api/firma/nonce");
  if (!n.ok) throw new Error(n.errore || "nonce non disponibile");
  await p.connect();
  const address = p.publicKey.toBase58 ? p.publicKey.toBase58() : String(p.publicKey);
  const message = siwsMessage(n.signIn, address);
  const raw = await p.signMessage(new TextEncoder().encode(message), "utf8");
  const sig = raw && raw.signature ? raw.signature : raw;
  const bytes = sig instanceof Uint8Array ? sig : new Uint8Array(sig);
  const v = await jpost("/api/firma/verify", { message, signature: b58enc(bytes), address });
  if (!v.ok) throw new Error(v.errore || "firma non accettata");
  session = { autenticato: true, address: v.address };
  $("btnConnect").textContent = "Phantom collegato";
  loadMine();
}

async function doCheck() {
  clearErr();
  const r = await jpost(API + "check", form());
  const mod = r.moderazione || {};
  if (mod.errori) {
    mod.errori.forEach((e) => {
      if (/nome/i.test(e) && $("eName")) $("eName").textContent = e;
      else if (/link/i.test(e) && $("eUrl")) $("eUrl").textContent = e;
      else if (/testo/i.test(e) && $("eText")) $("eText").textContent = e;
      else if (/immagine/i.test(e) && $("eImg")) $("eImg").textContent = e;
    });
  }
  if (r.kira) {
    if (r.kira.ok) say($("kiraRes"), "", "Controllo K.I.R.A. superato", ["Mint e freeze authority sono revocate."]);
    else say($("kiraRes"), "bad", "Controllo K.I.R.A. non superato", [r.kira.errore || "autorità non revocate"]);
  } else if (r.ok) {
    say($("kiraRes"), "", "Controllo base superato", ["Nessun mint indicato. Il testo e il link sono ammessi."]);
  } else {
    say($("kiraRes"), "warn", "Da correggere", mod.errori || [r.errore || "controlla i campi"]);
  }
  return r;
}

function showBooking(b) {
  booking = b;
  $("btnPay").disabled = false;
  $("btnConfirm").disabled = false;
  $("kvState").textContent = "In attesa del pagamento";
  say($("payRes"), "", "Prenotazione creata", [
    b.nota || "",
    { t: "Destinatario: " + b.recipient, mono: true },
    { t: "Riferimento: " + b.reference, mono: true },
    "Paga con Phantom oppure apri la richiesta Solana Pay dal tuo wallet. Poi premi «Ho pagato, verifica».",
  ]);
}

async function doBook() {
  const chk = await doCheck();
  if (!chk.ok) return;
  if (!session) {
    try { await connect(); } catch (e) { say($("payRes"), "bad", "Accesso non riuscito", [e.message || String(e)]); return; }
  }
  const r = await jpost(API + "book", form());
  if (!r.ok) {
    if (r.code === "payments_off") {
      $("btnBook").disabled = true;
      $("btnBook").textContent = "Pagamenti in attivazione";
    }
    say($("payRes"), "bad", "Prenotazione non accettata", [r.errore || "errore"]);
    return;
  }
  showBooking(r);
  startPoll();
}

async function doPay() {
  if (!booking) return;
  const p = phantom();
  if (!p) { say($("payRes"), "bad", "Phantom non trovato"); return; }
  try {
    await p.connect();
    const rpc = network === "devnet" ? "https://api.devnet.solana.com" : "https://solana-rpc.publicnode.com";
    const conn = new Connection(rpc, "confirmed");
    const from = new PublicKey(p.publicKey.toBase58 ? p.publicKey.toBase58() : String(p.publicKey));
    const to = new PublicKey(booking.recipient);
    const ref = new PublicKey(booking.reference);
    const ix = SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports: booking.amountLamports });
    ix.keys.push({ pubkey: ref, isSigner: false, isWritable: false });
    const tx = new Transaction().add(ix);
    tx.feePayer = from;
    const bh = await conn.getLatestBlockhash("finalized");
    tx.recentBlockhash = bh.blockhash;
    const sent = await p.signAndSendTransaction(tx);
    const sig = sent && (sent.signature || sent);
    say($("payRes"), "", "Transazione inviata", [{ t: String(sig), mono: true }, "Attendo la finalizzazione sulla chain…"]);
    startPoll();
  } catch (e) {
    say($("payRes"), "bad", "Pagamento non inviato", [e.message || String(e)]);
  }
}

async function doConfirm() {
  if (!booking) return;
  const r = await jpost(API + "confirm", { id: booking.id });
  if (r.ok) {
    stopPoll();
    const msg = r.status === "queued"
      ? "Pagamento confermato. I tre spazi sono occupati: il tuo è in coda e partirà quando si libera un posto."
      : "Pagamento confermato. Lo spazio è in evidenza per 24 ore.";
    $("kvState").textContent = r.status === "queued" ? "In coda" : "In evidenza";
    say($("payRes"), "", msg, r.sig ? [{ t: r.sig, mono: true }] : []);
    loadCfg(); loadMine();
    return true;
  }
  if (r.inAttesa) {
    $("kvState").textContent = "Verifica in corso";
    say($("payRes"), "warn", "Pagamento non ancora finalizzato", [r.errore || "riprovo tra poco"]);
    return false;
  }
  say($("payRes"), "bad", "Verifica non riuscita", [r.errore || "errore"]);
  return false;
}

function startPoll() {
  stopPoll();
  let n = 0;
  pollTimer = setInterval(async () => {
    n++;
    const ok = await doConfirm();
    if (ok || n > 40) stopPoll();
  }, 4000);
}
function stopPoll() { if (pollTimer) { clearInterval(pollTimer); pollTimer = 0; } }

function bind() {
  $("txtCount").textContent = String(($("fText").value || "").length);
  $("fText").addEventListener("input", () => { $("txtCount").textContent = String($("fText").value.length); });
  $("netMain").addEventListener("click", () => { setNet(false); applyCfg(); });
  $("netDev").addEventListener("click", () => { setNet(true); applyCfg(); });
  $("btnConnect").addEventListener("click", () => connect().catch((e) => say($("payRes"), "bad", "Accesso non riuscito", [e.message || String(e)])));
  $("btnCheck").addEventListener("click", () => doCheck().catch((e) => say($("kiraRes"), "bad", "Controllo non riuscito", [e.message || String(e)])));
  $("btnBook").addEventListener("click", () => doBook().catch((e) => say($("payRes"), "bad", "Errore", [e.message || String(e)])));
  $("btnPay").addEventListener("click", () => doPay());
  $("btnConfirm").addEventListener("click", () => doConfirm());
  $("frm").addEventListener("submit", (e) => { e.preventDefault(); doBook(); });
}

bind();
loadCfg();
loadSession();
