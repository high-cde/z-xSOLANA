# Velvet Shop · ourvelvet.online/shop/

Marketplace di prodotti digitali dei creator OurVelvet (ZDOS1.3). 18+, consenso, safeword ROSSO.

## Pezzi
- `server/` — API Node 22 (node:sqlite), porta 127.0.0.1:8925, servizio systemd `zdos-shop` (utente `zdosshop`). Dati in /var/lib/zdos-shop, config in /etc/zdos-shop.
- `web/` — pagine pubbliche generate da `web/build.py` (shop, prodotto, @negozio, vendi, libreria, termini).
- `admin/` — tab Shop della sala staff (/creator-radar/admin/shop/, dietro auth staff).
- `x-zdos-esito/` — pagina neutra di ritorno Stripe su x-zdos.it/pagamenti/esito/.
- `deploy/` — unit systemd, snippet nginx, deploy.sh (backup + rollback.sh automatici), home-links.sh.
- Stripe: passa da zdos-pay (`/api/pay/internal/shop/*`), Checkout solo su dominio x-zdos.it.

## Accesso
- Login: firma wallet (zdos-firma, SIWS).
- Download: link firmati HMAC validi 10 minuti, file privati fuori dalla webroot.

## Config (/etc/zdos-shop/config.json, riletto a caldo)
| chiave | significato |
|---|---|
| `fee_bps` | commissione piattaforma in punti base (500 = 5%, confermata da doc il 05/12/2026) |
| `fee_wallet` | tesoreria ZDOS1.3 `A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ` (stesso indirizzo per l'incasso del negozio ufficiale) |
| `solana_pay` | `"attivo"` (SOL e USDC, non custodial) |
| `stripe` | `"attivo"` / `"spento"` (solo prodotti ZDOS1.3 finché `connect` è false) |
| `connect` | `false`; vedi la checklist CONNECT.md |
| `official_wallets` | wallet dei negozi ufficiali ZDOS1.3 |
| `rpc_url`, `max_file_mb` | RPC Solana e limite di upload |

## Solana Pay
Attivo: chi compra paga nella stessa transazione il wallet del creator (95%) e la tesoreria ZDOS1.3 (5%). Il negozio ufficiale incassa il 100% sulla tesoreria. Il server verifica on-chain (chiave di riferimento) prima di sbloccare il download. Ogni creator imposta il proprio wallet di incasso in /shop/vendi/.

## Rollback
- Solo questa attivazione (config, payout zdos13, statici, app.mjs): `/var/backups/shop-20261205-105235/rollback.sh`
- Disinstallazione completa dello Shop (nginx, home, zdos-pay, servizio): `/var/backups/shop-20261205-020837/rollback.sh`

## Test
`cd server && node --test ../tests/shop.test.mjs` e `cd zdos-pay/server && node --test test/zdos-pay.test.mjs`
