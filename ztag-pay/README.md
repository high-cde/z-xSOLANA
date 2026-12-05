# ZTag Pay · ZDOS1.3

Pagamenti tra persone con un **$tag** legato al proprio wallet Solana: invia, richiedi, dividi, storico.
Interfaccia **non custodial**: nessuna chiave, nessun saldo, nessun conto in euro, nessuna carta, nessun rendimento, **nessuna commissione**.

- Pagine: `https://x-zdos.it/pay/tag/` · profilo pubblico `https://x-zdos.it/$nome` (anche `/pay/tag/u/nome`) · richiesta `/pay/tag/r/<id>` · divisione `/pay/tag/s/<id>` · termini `/pay/tag/termini/`
- API: `https://x-zdos.it/api/tag/` → servizio `zdos-ztag` su `127.0.0.1:8947` (Node 22, `node:sqlite`)
- Identità: firma wallet ZDOS (`zdos-firma`, SIWS, cookie `zdos_firma`) oppure Accedi con X (`zdos-x-auth`, cookie `zdos_x` su `.x-zdos.it`) **più** firma del wallet sul messaggio di collegamento `ZTag Pay v1 - collegamento` (ASCII, nonce monouso 5 min). La prova firmata è pubblica nel profilo.
- Pagamenti: il server costruisce una transazione **non firmata** (SOL `SystemProgram.transfer` o USDC `transferChecked` verso l'ATA del destinatario, reference come chiave in sola lettura, memo fisso `ZTag Pay`). L'utente la firma nel wallet (Wallet Standard `solana:signAndSendTransaction`; ripiego `signTransaction` + `/api/tag/submit`, o provider Phantom). Ogni richiesta ha anche un link/QR **Solana Pay transfer request** (`solana:<wallet>?amount=…&spl-token=…&reference=…`).
- Stato delle richieste: `getSignaturesForAddress(reference)` + controllo che la transazione paghi almeno l'importo al destinatario (SOL o ATA USDC).
- Storico: firme del wallet e del suo ATA USDC, variazioni da saldi prima/dopo, controparte con $tag se nota, richieste riconosciute dalla reference. Note private solo in `localStorage`.
- € indicativo da `/api/prices/eur` (zdos-prices).
- Sicurezza: conferma con $tag + indirizzo completo + importo prima della firma; avviso al primo pagamento verso un destinatario (elenco locale); blocco di programmi, sysvar, mint, inceneritore e conti token; freni per IP (nginx 5 r/s + limiti per funzione; massimo 3 nuovi $tag al giorno per IP); segnalazioni (`/api/tag/report`) e sospensione da staff (`node /opt/zdos-ztag/admin.mjs sospendi <tag>`); uso vietato per servizi sessuali/escort nei termini.
- Rete di prova: con `devnet_enabled` nel config, `?rete=devnet` nell'indirizzo mostra un banner DEVNET e usa devnet (USDC devnet `4zMMC9…DncDU`).

## Sviluppo e prove
```
cd server && npm ci
node --test test/ztag.test.mjs            # claim, regole, freni, richieste, divisioni; simulazione mainnet; pagamenti reali sulla rete "devnet"
node test/replay-mainnet.mjs              # riconoscimento su trasferimenti reali di mainnet (sola lettura)
```
Il faucet pubblico di devnet è chiuso: per i pagamenti veri si usa `solana-test-validator` con il mint USDC devnet clonato con autorità di prova
(`RPC_DEVNET=http://127.0.0.1:18899 LOCAL_MINT_AUTH=…/mint-auth.json`). Per la simulazione mainnet serve un pagante pubblico con SOL/USDC (`SIM_PAYER`, `SIM_USDC_PAYER`); nulla viene firmato né inviato.

Pagine: modificare `web/src/*.html` e `web/*.inc`, poi `python3 web/build.py`. Testi con `data-i18n="ztag.*"` e `ZTag.T(chiave, testo italiano)` (usa `window.ZI18N` se presente).

## Installazione
`bash deploy/deploy.sh` (root sul VPS): backup + `/var/backups/ztag-<ts>/rollback.sh`, utente `zdosztag`, `/etc/zdos-ztag/config.json`, servizio systemd, pagine in `/var/www/zdos-ztag`, voce nel menu del logo, paragrafi in `/legale/termini/` e `/legale/privacy/`, `nginx -t` e reload.

Non è un servizio di Cash App, Block, X Corp o Solana Foundation, né affiliato a loro. © 2026 ZDOS1.3
