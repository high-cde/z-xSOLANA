# Genera le pagine HTML di Velvet Shop da un unico modello (stesse intestazioni e piè di pagina). © 2026 ZDOS1.3
import pathlib
V = "3"
HEAD = """<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="robots" content="{robots}">
<meta name="theme-color" content="#14060d">
<link rel="stylesheet" href="/ov-agents/gioco.css?v=1">
<link rel="stylesheet" href="/shop/shop.css?v={v}">
<link rel="icon" href="/favicon.ico">
</head>
<body>
<main class="g-wrap" id="vs">
  <header class="g-top">
    <a class="g-home" href="/">← OurVelvet</a>
    <span class="g-tag">18+ · safeword ROSSO</span>
  </header>
  <nav class="vs-nav" aria-label="Velvet Shop">
    <a href="/shop/" data-k="shop">Shop</a>
    <a href="/shop/vendi/" data-k="vendi">Vendi</a>
    <a href="/shop/libreria/" data-k="libreria">Libreria</a>
    <a href="/shop/termini/" data-k="termini">Regole</a>
  </nav>
"""
FOOT = """  <footer class="vs-foot">Velvet Shop di OurVelvet · prodotti digitali di creator maggiorenni · niente servizi sessuali né incontri a pagamento<br>
  <a href="/shop/termini/">Termini dello Shop</a> · <a href="/termini/">Termini OurVelvet</a> · <a href="/privacy/">Privacy</a><br>© 2026 ZDOS1.3 · P.IVA 11040550961</footer>
</main>
<script src="/shop/shop.js?v={v}"></script>
{scripts}
</body>
</html>
"""
def page(path, title, desc, body, scripts, robots="index, follow"):
    p = pathlib.Path(path); p.parent.mkdir(parents=True, exist_ok=True)
    s = "\n".join(f'<script src="{x}?v={V}"></script>' for x in scripts)
    p.write_text(HEAD.format(title=title, desc=desc, robots=robots, v=V) + body + FOOT.format(v=V, scripts=s), encoding="utf-8")

page("index.html", "Velvet Shop · OurVelvet", "Velvet Shop: il negozio dei creator di OurVelvet. Suoni, immagini, PDF e preset digitali, con download sicuro dopo l'acquisto.", """
  <section class="g-hero">
    <p class="g-eye">OurVelvet · Velvet Shop</p>
    <h1>Il negozio dei creator, file digitali in un tocco</h1>
    <p>Suoni da Z-Sound, immagini da Atelier, PDF, preset e archivi. Paghi, e il file è tuo nella libreria.</p>
    <div class="vs-cta"><a class="vs-btn" href="/shop/vendi/">⚡ Vendi in 60 secondi</a><a class="vs-btn alt" href="/shop/libreria/">La mia libreria</a></div>
  </section>
  <div class="vs-line" id="vsStatus"><span>VELVET SHOP // <b>FILE DIGITALI</b></span><span>CARTA: <b id="stCard">…</b></span><span>SOLANA PAY: <b id="stSol">…</b></span></div>
  <div class="vs-filters" role="group" aria-label="Filtra per tipo">
    <button type="button" class="vs-chip" data-t="" aria-pressed="true">Tutto</button>
    <button type="button" class="vs-chip" data-t="audio" aria-pressed="false">🎧 Audio</button>
    <button type="button" class="vs-chip" data-t="immagine" aria-pressed="false">🖼️ Immagini</button>
    <button type="button" class="vs-chip" data-t="pdf" aria-pressed="false">📄 PDF</button>
    <button type="button" class="vs-chip" data-t="preset" aria-pressed="false">🎛️ Preset</button>
    <button type="button" class="vs-chip" data-t="zip" aria-pressed="false">🗂️ ZIP</button>
  </div>
  <label class="vs-hide" for="q">Cerca</label>
  <input class="vs-in" id="q" type="search" placeholder="Cerca per titolo, tag o @creator" maxlength="60" autocomplete="off">
  <div class="vs-grid" id="grid" aria-live="polite"></div>
  <p class="vs-empty" id="empty" hidden>Ancora nessun prodotto qui. I primi creator stanno preparando i loro file.</p>
  <section class="g-card">
    <h2>Come funziona</h2>
    <ul class="vs-rules">
      <li><b>Compri</b> con la firma del wallet (nessuna spesa per accedere) e trovi i file nella tua <a href="/shop/libreria/">libreria</a>.</li>
      <li><b>Vendi</b>: carichi il file, scegli il prezzo, lo staff controlla e lo pubblica.</li>
      <li><b>Paghi</b> con carta (prodotti ZDOS1.3) oppure con Solana Pay, che manda i soldi direttamente al wallet del creator e la commissione di ZDOS1.3 (5%) nella stessa transazione.</li>
      <li>Solo maggiorenni. Niente servizi sessuali, escort o incontri a pagamento. <a href="/shop/termini/">Regole complete</a>.</li>
    </ul>
  </section>
""", ["/shop/home.js"])

page("prodotto.html", "Prodotto · Velvet Shop", "Scheda prodotto di Velvet Shop, il negozio dei creator di OurVelvet.", """
  <div id="pd"><p class="vs-empty">Carico…</p></div>
""", ["/shop/prodotto.js"])

page("creator.html", "Creator · Velvet Shop", "Vetrina di un creator su Velvet Shop di OurVelvet.", """
  <div id="st"><p class="vs-empty">Carico…</p></div>
""", ["/shop/negozio.js"])

page("libreria/index.html", "La mia libreria · Velvet Shop", "I tuoi acquisti su Velvet Shop: scarica i file con un link sicuro e temporaneo.", """
  <section class="g-hero"><p class="g-eye">Velvet Shop · Libreria</p><h1>I tuoi file</h1></section>
  <section class="g-card" id="login" hidden><h2>Accedi con il wallet</h2>
    <p>La libreria è legata al wallet con cui compri. Firma di accesso (Sign-In With Solana): <b>non è una transazione</b> e non muove fondi.</p>
    <div id="firmaBox"></div>
  </section>
  <section id="lib" hidden>
    <p class="ova-note">Wallet: <span class="vs-mono" id="who"></span></p>
    <div class="vs-list" id="list"></div>
    <p class="vs-empty" id="empty" hidden>Nessun acquisto per ora. <a href="/shop/">Vai allo Shop</a></p>
    <p class="ova-note">I link di download valgono 10 minuti e si rigenerano qui quando vuoi. Problemi con un file? Scrivi allo staff con il numero d'ordine: <a href="/shop/termini/#rimborsi">garanzie e rimborsi</a>, <a href="/shop/termini/#contatti">contatti</a>.</p>
  </section>
""", ["/shop/libreria/libreria.js"], robots="noindex, nofollow")

page("vendi/index.html", "Vendi · Velvet Shop", "Apri il tuo negozio su Velvet Shop e vendi file digitali in pochi passaggi.", """
  <section class="g-hero"><p class="g-eye">Velvet Shop · Vendi</p><h1>Vendi in 60 secondi</h1><p>File, titolo, prezzo. Il resto lo puoi aggiungere dopo.</p></section>
  <section class="g-card" id="login" hidden><h2>Accedi con il wallet</h2>
    <p>Il tuo negozio è legato al wallet che firma. Firma di accesso: <b>non è una transazione</b> e non muove fondi.</p>
    <div id="firmaBox"></div>
  </section>
  <section class="g-card" id="onb" hidden><h2>Apri il tuo negozio</h2>
    <form id="onbForm" autocomplete="off">
      <label class="vs-lab" for="oHandle">Handle (indirizzo del negozio)</label>
      <input class="vs-in" id="oHandle" required minlength="3" maxlength="24" pattern="[a-z0-9_]{3,24}" placeholder="es. luna_suoni">
      <small class="ova-note">Il negozio sarà su ourvelvet.online/shop/@<span id="oPrev">handle</span></small>
      <label class="vs-lab" for="oNome">Nome visibile</label>
      <input class="vs-in" id="oNome" maxlength="40" placeholder="Come vuoi apparire">
      <label class="vs-lab" for="oBio">Bio (facoltativa)</label>
      <textarea class="vs-ta" id="oBio" maxlength="400" placeholder="Cosa crei, in due righe"></textarea>
      <label class="vs-lab" for="oPay">Wallet Solana per ricevere i pagamenti</label>
      <input class="vs-in vs-mono" id="oPay" maxlength="44" placeholder="indirizzo pubblico Solana">
      <small class="ova-note">Con Solana Pay chi compra paga direttamente questo wallet. Puoi cambiarlo quando vuoi.</small>
      <h2 class="vs-lab">Regole dello Shop</h2>
      <ul class="vs-rules" id="oRules"></ul>
      <label class="vs-check"><input type="checkbox" id="oOk" required><span>Ho 18 anni o più, accetto le regole e i <a href="/shop/termini/">termini dello Shop</a>.</span></label>
      <button class="vs-btn vs-wide" type="submit">Apri il negozio</button>
    </form>
  </section>
  <section id="dash" hidden>
    <div class="vs-store g-card"><div class="vs-av" id="dAv">V</div><div><b id="dName"></b><br><a id="dLink" href="#"></a><br><small class="ova-note" id="dPay"></small></div></div>
    <nav class="vs-tabs" role="tablist" aria-label="Il tuo negozio">
      <button type="button" class="on" data-p="nuovo">＋ Nuovo</button>
      <button type="button" data-p="prodotti">Prodotti</button>
      <button type="button" data-p="codici">Codici sconto</button>
      <button type="button" data-p="vendite">Vendite</button>
      <button type="button" data-p="profilo">Profilo</button>
    </nav>
    <section class="vs-pane g-card" id="p-nuovo">
      <div class="vs-steps"><span class="on" id="s1">1 · File</span><span id="s2">2 · Titolo e prezzo</span><span id="s3">3 · Invia</span></div>
      <form id="pf" autocomplete="off">
        <input type="hidden" id="pfId">
        <label class="vs-drop" id="drop" for="pfFile"><span aria-hidden="true">⬆️</span><b id="dropT">Tocca o trascina il file da vendere</b><small id="dropS">Audio (WAV, MP3…), immagini, PDF, preset o ZIP</small><input type="file" id="pfFile"></label>
        <label class="vs-lab" for="pfTitolo">Titolo</label>
        <input class="vs-in" id="pfTitolo" required minlength="3" maxlength="80" placeholder="es. 12 loop ambient in Do minore">
        <div class="vs-row">
          <div><label class="vs-lab" for="pfPrezzo">Prezzo (€)</label><input class="vs-in" id="pfPrezzo" inputmode="decimal" placeholder="0 = gratis" value="0"></div>
          <div><label class="vs-lab" for="pfQta">Quantità</label><input class="vs-in" id="pfQta" inputmode="numeric" placeholder="illimitata"></div>
        </div>
        <label class="vs-check"><input type="checkbox" id="pfPwyw"><span>Prezzo libero: chi compra può pagare di più (il prezzo diventa il minimo)</span></label>
        <details><summary class="vs-lab">Copertina, descrizione e tag (facoltativi)</summary>
          <label class="vs-lab" for="pfCover">Copertina (PNG, JPG o WebP, max 2 MB, niente contenuti espliciti)</label>
          <input class="vs-in" type="file" id="pfCover" accept="image/png,image/jpeg,image/webp">
          <label class="vs-lab" for="pfDesc">Descrizione</label>
          <textarea class="vs-ta" id="pfDesc" maxlength="2000" placeholder="Cosa c'è dentro, formato, licenza d'uso"></textarea>
          <label class="vs-lab" for="pfTags">Tag (separati da virgola)</label>
          <input class="vs-in" id="pfTags" maxlength="200" placeholder="ambient, loop, 120bpm">
        </details>
        <label class="vs-check"><input type="checkbox" id="pfOk" required><span>Il file è mio o ne ho i diritti e rispetta le regole dello Shop.</span></label>
        <div class="vs-bar" id="bar" hidden><i id="barI"></i></div>
        <div class="vs-cta"><button class="vs-btn" type="submit" id="pfGo">Invia in revisione</button><button class="vs-btn alt" type="button" id="pfDraft">Salva bozza</button><button class="vs-btn alt vs-hide" type="button" id="pfReset">Annulla modifica</button></div>
        <p class="ova-note">Lo staff controlla ogni prodotto prima della pubblicazione. Suoni da <a href="/creator/z-sound/">Z-Sound</a> e immagini da <a href="/creator/atelier/">Atelier</a>: esportali e caricali qui.</p>
      </form>
    </section>
    <section class="vs-pane g-card" id="p-prodotti" hidden><h2>I tuoi prodotti</h2><div class="vs-list" id="myList"></div><p class="vs-empty" id="myEmpty" hidden>Ancora nessun prodotto.</p></section>
    <section class="vs-pane g-card" id="p-codici" hidden><h2>Codici sconto</h2>
      <form id="cf" autocomplete="off">
        <div class="vs-row"><div><label class="vs-lab" for="cCode">Codice</label><input class="vs-in" id="cCode" required maxlength="20" placeholder="LANCIO"></div><div><label class="vs-lab" for="cPct">Sconto %</label><input class="vs-in" id="cPct" required inputmode="numeric" placeholder="20"></div></div>
        <div class="vs-row"><div><label class="vs-lab" for="cMax">Utilizzi massimi</label><input class="vs-in" id="cMax" inputmode="numeric" placeholder="illimitati"></div><div><label class="vs-lab" for="cProd">Prodotto</label><select class="vs-sel" id="cProd"><option value="">Tutti i miei prodotti</option></select></div></div>
        <div class="vs-cta"><button class="vs-btn" type="submit">Crea codice</button></div>
      </form>
      <div class="vs-list" id="cList"></div>
    </section>
    <section class="vs-pane g-card" id="p-vendite" hidden><h2>Vendite e pagamenti</h2>
      <div class="vs-kv" id="kv"></div>
      <p class="ova-note" id="payNote"></p>
      <div class="vs-list" id="sList"></div><p class="vs-empty" id="sEmpty" hidden>Nessuna vendita per ora.</p>
    </section>
    <section class="vs-pane g-card" id="p-profilo" hidden><h2>Profilo del negozio</h2>
      <form id="prf" autocomplete="off">
        <label class="vs-lab" for="rNome">Nome visibile</label><input class="vs-in" id="rNome" maxlength="40">
        <label class="vs-lab" for="rBio">Bio</label><textarea class="vs-ta" id="rBio" maxlength="400"></textarea>
        <label class="vs-lab" for="rPay">Wallet Solana per i pagamenti</label><input class="vs-in vs-mono" id="rPay" maxlength="44">
        <div class="vs-cta"><button class="vs-btn" type="submit">Salva</button></div>
      </form>
    </section>
  </section>
""", ["/shop/vendi/vendi.js"], robots="noindex, nofollow")

print("ok")
