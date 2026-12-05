# Velvet Shop · checklist Stripe Connect (per doc)

Stato oggi: Connect **spento** (`"connect": false` in /etc/zdos-shop/config.json). Con la carta si vendono solo i prodotti ZDOS1.3. Nessun fondo è stato spostato.

## 1. Account e onboarding
- [ ] Attivare Connect sull'account Stripe di ZDOS1.3 (Dashboard → Connect). Prima va accettata la revisione della piattaforma.
- [ ] Creare gli account dei creator con **Accounts v2** (`POST /v2/core/accounts`), configurazione `recipient` (riceve i trasferimenti) e onboarding ospitato da Stripe (Account Links), con una dashboard semplice in stile Express per i creator.
- [ ] Responsabilità: con le destination charges le perdite (dispute, rimborsi, saldi negativi) restano alla **piattaforma** (`losses_collector: application`). Va messo in conto.
- [ ] Salvare l'`acct_…` di ogni creator in `creators.stripe_account` (DB /var/lib/zdos-shop/shop.db). Va aggiunto un endpoint di onboarding: oggi la colonna c'è ma la UI no.

## 2. Pagamenti
- [ ] **Destination charges**: la Checkout Session (creata da zdos-pay, `/api/pay/internal/shop/session`) passa già, se presenti:
  - `payment_intent_data[transfer_data][destination] = acct_…` del creator
  - `payment_intent_data[application_fee_amount]` = commissione ZDOS1.3 (fee_bps in config, oggi 500 = 5%, confermata da doc il 05/12/2026)
- [ ] Margine: le commissioni Stripe (circa 1,5% + 0,25 € per le carte UE, di più per le extra-UE) le paga la piattaforma. Con la commissione al 5% il margine sulla carta è più stretto: su un prodotto da 2 € ZDOS1.3 incassa 0,10 € e ne spende circa 0,28 € (1,5% + 0,25 €, carte UE). Il pareggio è intorno ai 7,15 €. Serve un **prezzo minimo** per la carta di almeno 8–10 €, oppure una fee minima fissa. Sulle carte extra-UE il costo Stripe è più alto.
- [ ] Mettere `"connect": true` in /etc/zdos-shop/config.json. Il servizio rilegge il file da solo, senza restart. Da quel momento i prodotti dei creator con `stripe_account` mostrano "Carta".

## 3. Webhook
- [ ] Endpoint zdos-pay già attivo: `checkout.session.completed`, `checkout.session.expired`.
- [ ] Da aggiungere per Connect: `account.updated` (onboarding completato / requisiti mancanti), `charge.dispute.created`, `charge.refunded`, `payout.failed` (account connessi: aggiungere "Listen to events on Connected accounts").
- [ ] Al rimborso: segnare l'ordine come rimborsato e revocare la libreria (oggi va fatto a mano, da staff).

## 4. Chiave ristretta (rk_live)
Permessi minimi da aggiungere a quelli attuali:
- Checkout Sessions: write (già presente)
- Accounts (v2 core accounts) e Account Links: write
- Transfers / Application fees: read
- Connect webhook endpoints: write (solo se l'endpoint lo creiamo via API)
Il segreto non va mai in chat né nei log; si aggiorna solo nel file env di zdos-pay sul server.

## 5. Attenzione: policy Stripe e 18+
- Stripe limita i contenuti per adulti ("adult content and services" tra le attività vietate o ristrette). Oggi lo Shop vende con carta solo file ZDOS1.3 non espliciti. La Checkout parte e ritorna su x-zdos.it (pagine neutre /pagamenti/esito/) e il nome prodotto è "ZDOS1.3 · contenuto digitale: …".
- Prima di aprire la carta ai creator: dichiarare a Stripe il modello marketplace, tenere fuori dalla carta ogni contenuto esplicito (eventualmente solo Solana Pay per quelli) e conservare la moderazione (coda staff già attiva).
- Va valutato con Stripe prima di attivare; in caso di rifiuto resta Solana Pay non custodial.

## 6. Test
- [ ] Non esiste una chiave di test: chiedere a Stripe la sandbox, o creare una rk_test con gli stessi permessi, e provare il flusso completo prima della live.
