# OurVelvet · API della home (404 del 5 dic 2026)

Dopo la reinstallazione del 2 dicembre la home e alcune pagine collegate chiamavano API sparite.

| Chiamata | Cos'era | Cosa ho fatto |
|---|---|---|
| `GET /api/vchain/anchors` | Fascia «ZLANG / SOLANA ANCHOR RECEIPT»: leggeva l'ultima ancora del ledger interno vBLOCKCHAIN (`:8899`). Il servizio e i dati non hanno una copia fuori dal vecchio server. | Endpoint onesto `{ ok: true, latest: null }`: la fascia resta, mostra «NO RECEIPT». Nessun dato inventato, nessun miner. |
| `GET /api/domcoin/lsd-live` | Widget L$D (home-completa, /pay/, Creator Radar): supply e saldo on-chain. Il backend non era in repo; esiste lo snapshot `domcoin-snapshot` (`data.json`, sola lettura). | Servizio `ov-home-api` che legge lo snapshot e, se il wallet non è nella top, interroga la RPC pubblica. Nessun euro, nessun rendimento. |
| `GET /api/velvet-pay/health` | Controllo «Velvet Pay pronto» sulla home. | Proxy a `zdos-pay` già attivo (`/api/pay/status` su 127.0.0.1:8921). |
| `POST /api/velvet-ai/chat`, `GET /api/velvet-ai/status` | Chat rapida in home e chat/stato nel Creator Radar. Backend (`velvet-ai` su :4195) assente, nessuna copia in repo. | Tolte le chiamate. Stile invariato; messaggi «in allestimento / non raggiungibile» e link al Creator Studio. |
| `https://x-zdos.it/api/monetary/sdk.js` | Script nella home-completa (archivio). Anche su x-zdos.it risponde 404. | Rimosso lo script dalla home-completa. |

Rollback: `bash /var/backups/home-api-<ts>/rollback.sh`.
