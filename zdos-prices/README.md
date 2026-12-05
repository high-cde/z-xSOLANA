# zdos-prices · prezzi DIA + DexScreener (sola lettura)

Servizio Node senza dipendenze (127.0.0.1:8935) dietro nginx. © 2026 ZDOS1.3. Non è consulenza finanziaria.

## Endpoint pubblici
- `GET https://x-zdos.it/api/prices/<mint>` – prezzo USD da DIA (per indirizzo/mint, mai per simbolo) e da DexScreener, con orari, fonti e divergenza (soglia 3 %, `DIVERGENCE_PCT`).
- `GET https://x-zdos.it/api/prices/eur` – SOL e USDC in euro: prezzo DIA × cambio BCE (Frankfurter). Solo indicativo.
- `GET https://x-zdos.it/api/prices/health` – provider, scadenza di DIA v1, ultimi esiti.
Stessi percorsi anche su `zdesk.x-zdos.it` e `ourvelvet.online` (same-origin per i front-end; nessuna chiamata dai browser a DIA).

Esempio: `{"ok":true,"mint":"…","fonti":{"dia":{"stato":"ok","priceUsd":…,"time":"…","etaMin":2},"dexscreener":{"stato":"ok","priceUsd":…}},"divergenzaPct":0.23,"sogliaPct":3,"divergenza":false}`
`stato`: `ok` | `nd` (DIA/DexScreener non coprono il mint) | `errore`. Valori mancanti = `null`, mai inventati.
Cache lato server ~90 s (`CACHE_SEC`): non servono chiamate più frequenti. Limite nginx: 30 richieste/min per IP.

## Copertura DIA
DIA quota un elenco ristretto di token Solana (`/quotedAssets?blockchain=Solana`, ~11). Per i mint fuori elenco il servizio risponde `nd` senza chiamare DIA.
Alias 1:1 documentati in `lib/aliases.mjs`: wSOL → SOL nativo; USDC (Circle) → USDC su Ethereum (marcato "tramite").

## DIA v1 → Lumina (scadenza 20/12/2026)
Il REST ospitato `https://api.diadata.org/v1` e il GraphQL chiudono il **20 dicembre 2026**. Lumina è l'infrastruttura oracle on-chain di DIA: non esiste un endpoint REST pubblico senza chiavi nella documentazione; DIA chiede di scrivere a support@diadata.org per concordare il percorso di migrazione.
Il servizio parla con DIA solo attraverso `lib/providers/*`:
- `DIA_PROVIDER=v1` (attuale) con `DIA_BASE_URL` (+ `DIA_API_KEY` opzionale) in `/etc/zdos-prices/env`. Se DIA fornirà un endpoint REST compatibile basta cambiare `DIA_BASE_URL` e riavviare: `systemctl restart zdos-prices`.
- `DIA_PROVIDER=lumina`: segnaposto (`lib/providers/dia-lumina.mjs`) da implementare se l'accesso sarà in lettura on-chain; finché non è pronto DIA risulta "n/d" e non si inventa nulla.
`/api/prices/health` mostra i giorni rimanenti e un avviso finché il provider è v1.

## i18n (chiavi nuove, italiano predefinito)
ZDESK (`public/overlays/dia.js`): `dia.fonte1`, `dia.fonte2`, `dia.nd`, `dia.err`, `dia.scarto`, `dia.soglia`, `dia.minfa`, `dia.dato`, `dia.obsoleto`, `dia.via`, `dia.info`, `dia.divTitolo`, `dia.divTesto`, `dia.nota`.
Shop (`shop/dia-eur.js`): `shop.eurIndicativo`, `shop.eurCambio`, `shop.eurFonte`, `shop.eurAggiornato`, `shop.eurNd`.
Gli elementi hanno `data-i18n="<chiave>"`; se esiste `window.ZI18N.t(chiave)` viene usato, altrimenti il testo italiano.

## Installazione (VPS)
Copiare questa cartella sul server (es. `/root/dia-stage`) e lanciare `DIA_SRC=/root/dia-stage bash deploy.sh`: crea backup + `rollback.sh` in `/var/backups/dia-<timestamp>/`, installa il servizio `zdos-prices`, gli overlay ZDESK/Shop e gli include nginx, poi `nginx -t` (rollback automatico se fallisce) e reload.
Struttura: `server.mjs` + `lib/` (servizio), `nginx/` (snippet + zona di limite), `overlays/zdesk/` (Fonte 2: DIA in K.I.R.A. e dettaglio token), `overlays/shop/` (equivalente € indicativo al checkout dello Shop).
Test: `node test.mjs`.
