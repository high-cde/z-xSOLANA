# Piano di rilancio ZDOS1.3. 5/12/2026, sola lettura, niente deploy
## 1. Stato attuale (curl ore 00:25 ora di Roma; VPS reinstallato il 2/12, ripristinato 3-5/12)
- x-zdos.it: VIVO (hub nuovo). /app, /launcher, /launcher/promo, /launcher/znote, /merito/verifica, /ecosistema: VIVI
- x-zdos.it/legale/: ROTTO (403, manca l'index); /legale/termini/ ok
- ourvelvet.online: VIVO (hub 18+, 24 pagine, ARIA in /aria/)
- zdesk.x-zdos.it: STUB (pagina singola da 4,6 KB «Copytrader & Telemetry», senza backend)
- swap.x-zdos.it: VIVO (stub); zswap: MORTO (manca il DNS), DUPLICATO di swap
- basket, zx: VIVI ma stub da ~4 KB; mind: VIVO (VelvetMind, 16 KB)
- agency, velvet, quest, api, beta, velvethub.art: MORTI (non rispondono, DNS o vhost assenti)
- Servizi attivi: nginx, ov-radar, ov-referral, zdos-firma, zdos-gateway, zdos-promo, zdos-social, znote-ledger; pm2: velvetmind
- Persi: database, segreti (Stripe, Discord, Groq/AI, GA4), password dello staff, backup precedenti al 2/12; ZNOTE ripartito da zero
- Sorgenti ZDESK sul box: /workspace/zdesk-radar-build/lib (copytrader.js, ninja.js, wallet.js, sources.js) + backup del 14/11; radar e K.I.R.A. da riattaccare
## 2. Nuovo progetto uEQ (valutazione in corso)
Repo github.com/high-cde/uEQ (Python, aggiornato il 4/12 alle 23:32 ora di Roma): worker.py, verifier.py, stats.py, deploy.sh. È un miner/verifier Equihash(48,3) leggero, ispirato a Zcash. L'app ufficiale (orchid-prairie-oasis-clear.grok.me) mina nel browser di chi la apre, ha una corsia XMR, punta al pool rimosso e usa ancora $OV. Così non è compatibile con la regola «niente mining nel browser o sul server». Va portata sull'hardware di chi mina, come ZNOTE. Privacy schermata in stile Zcash: ancora da verificare, non dichiararla.
## 3. Struttura nuova
- x-zdos.it = hub unico (servizi, Dom-Coin, ZDESK, ZNOTE/uEQ, legale, community); niente 18+
- X @ZDOS_Core = canale primario per annunci e traffico: io preparo le bozze, doc pubblica
- Restano: x-zdos.it, zdesk, swap (zswap fa redirect 301 a swap), ourvelvet.online (18+, separato)
- Da unire: velvet e velvethub.art → ourvelvet.online; quest → ourvelvet/aria; basket e zx → sezioni di x-zdos.it (redirect); mind → x-zdos.it/mind
- Da spegnere: agency (finché non c'è contenuto reale), beta, api pubblico (resta interno al gateway)
## 4. ZDESK Pro
- Stripe Checkout + webhook firmato (checkout.session.completed, invoice.paid, customer.subscription.deleted) → Pro attivato e revocato in automatico
- Accesso Pro: magic link via email oppure wallet collegato con SIWS → sessione firmata (cookie HttpOnly)
- Brief AI giornaliero tramite zdos-ai-gw (Groq, serve la chiave)
- Radar e K.I.R.A. con dati veri: Solana RPC, GeckoTerminal e DexScreener; «n/d» dichiarato quando il dato manca
- Trading SPENTO: copytrader solo in lettura e simulazione, nessuna esecuzione
- Prezzi: Free / Pro €__/mese / Team €__/mese (decide doc)
## 5. Fasi e tempi (ogni fase con backup e rollback.sh)
- F0 (1 giorno): pulizia (legale/ 403, redirect zswap, quest, velvet, basket, zx), monitor uptime
- F1 (2-3 giorni): ZDESK v2 in sola lettura (radar, K.I.R.A., dati veri) + SIWS
- F2 (2-3 giorni): Stripe Pro + webhook in modalità test → live dopo l'ok + brief AI
- F3 (1 settimana): uEQ/ZNOTE miner su hardware, kit di lancio X (bozze), GA4 + Search Console
## 6. Cosa serve da doc
- Chiavi Stripe + webhook secret (campo protetto), prodotto e prezzo Pro
- Chiave Groq, nuovo token Discord, ID GA4, password dello staff (campo protetto)
- DNS su register.it: zswap, velvet, agency, quest, api, beta → 5.189.180.13 (o eliminarli); velvethub.art
- Decisione su uEQ: togliere il mining nel browser e la corsia XMR dall'app grok.me
- Ok per ogni fase prima del deploy
