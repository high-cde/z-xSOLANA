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
| `fee_bps` | commissione piattaforma in punti base (1000 = 10%, segnaposto) |
| `fee_wallet` | wallet Solana che riceve la commissione ZDOS1.3 (vuoto finché doc non conferma) |
| `solana_pay` | `"in_attesa"` / `"attivo"` |
| `stripe` | `"attivo"` / `"spento"` (solo prodotti ZDOS1.3 finché `connect` è false) |
| `connect` | `false`; vedi la checklist CONNECT.md |
| `official_wallets` | wallet dei negozi ufficiali ZDOS1.3 |
| `rpc_url`, `max_file_mb` | RPC Solana e limite di upload |

## Attivare Solana Pay (dopo l'ok di doc)
1. Mettere in `fee_wallet` l'indirizzo confermato da doc.
2. Impostare `"solana_pay": "attivo"`.
3. Ogni creator imposta il proprio wallet di incasso nel profilo (/shop/vendi/). Per il negozio ZDOS1.3 serve il `payout_wallet` del creator `zdos13`.
4. Non custodial: una sola transazione con creator + fee + reference. Il server verifica on-chain prima di sbloccare.

## Rollback
`/var/backups/shop-20261205-020837/rollback.sh` (ripristina nginx, home, zdos-pay, rimuove servizio e file shop).

## Test
`cd server && node --test ../tests/shop.test.mjs` e `cd zdos-pay/server && node --test test/zdos-pay.test.mjs`
