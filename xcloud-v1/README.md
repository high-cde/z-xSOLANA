# xCLOUD by ZDOS · v1

App di lavoro per team e freelance: task, documenti, automazioni, moduli pubblici, tempo e fatture.
Tutto è cifrato nel browser prima di arrivare al server. Progetto di ZDOS1.3.

- Landing: https://x-zdos.it/xcloud/
- App (PWA): https://x-zdos.it/xcloud/app/
- Modulo pubblico: `https://x-zdos.it/xcloud/app/modulo.html?f=<id>`
- Webhook in ingresso: `POST https://x-zdos.it/xcloud/api/hook/<token>`

## Funzioni

- Workspace, progetti, task con vista kanban, lista e calendario; assegnatari, scadenze, priorità, sottotask, commenti, allegati.
- Documenti Markdown collegati ai task.
- Automazioni visuali **Quando → Se → Allora**
  - trigger: cambio di stato, cron (Europe/Rome), webhook in ingresso, invio modulo;
  - condizioni su campi del task o del payload;
  - azioni: crea/aggiorna task, chiama webhook (solo https pubblico, anti-SSRF), richiesta Solana Pay, notifica interna, bozza X come link intent (mai pubblicazione automatica);
  - registro delle esecuzioni per ogni automazione.
- Moduli pubblici che creano task; time tracking con export CSV.
- Assistente IA via zdos-ai-gw (Groq), output sempre etichettato come IA.

## Punti di forza

- **Cifratura end-to-end (WebCrypto).** Chiave di workspace AES-GCM-256 (AAD = id workspace). È sigillata per ogni membro con ECDH P-256 + HKDF. La chiave privata dell'utente è protetta da passphrase (PBKDF2 310k) e/o da una firma deterministica del wallet. Il server riceve e restituisce solo `{iv, ct}`: le operazioni in chiaro vengono rifiutate.
  - Task, notifiche e dati generati dal server (moduli, webhook, cron) sono sigillati con la chiave pubblica del workspace.
- **Local-first.** Le operazioni vengono applicate in locale (IndexedDB) e sincronizzate quando torna la rete (last-writer-wins per campo).
- **Login senza password né tracciamento.** SIWS tramite zdos-firma oppure Accedi con X tramite zdos-x-auth.
- **Registro verificabile.** Catena di hash `sha256(prev|seq|autore|sha256(body))`, ricalcolata dal browser a ogni sync, con radice di Merkle giornaliera. L'ancoraggio su Solana è un Memo `xCLOUD|<ws>|<giorno>|<radice>` firmato dall'utente nel proprio Phantom: nessuna chiave sul server.
- **Fatture Solana Pay non custodial.** Il pagamento va direttamente al wallet dell'utente. La verifica usa la reference via RPC pubblico.

## Struttura

| Cartella | Contenuto |
|---|---|
| `shared/` | crypto-core e motore delle automazioni (copiati in `web/app/js/`) |
| `server/` | servizio Node 22 (node:sqlite) su 127.0.0.1:8940 |
| `web/app/` | PWA; testi in `web/app/i18n/it.json` e `en.json` (chiavi `data-i18n` / `t()`) |
| `web/landing/` | pagina /xcloud/ (chiavi `l.*`, inglese in `landing-en.json`) |
| `deploy/` | unit systemd con hardening, backup giornaliero (03:40, 14 giorni), snippet nginx con CSP e rate limit, `deploy.sh` con backup e `rollback.sh` in `/var/backups/xcloud-<timestamp>/` |
| `tests/` | test API (locale e produzione con account usa e getta), E2E browser (Playwright, 360 e 1280 px), test anti-SSRF |

## Piani e pagamenti

| Piano | Prezzo | Include |
|---|---|---|
| Gratis | 0 € | tutte le funzioni, 25 membri, 200 MB, 50 automazioni, 1000 esecuzioni/giorno, 20 moduli |
| Pro | 7 € per utente al mese | posti = membri, 5 GB, 100 moduli, automazioni ed esecuzioni senza limiti di piano, rotazione della chiave |
| Team | 12 € per utente al mese | tutto Pro, 20 GB, esportazione del registro (CSV + JSON), criterio di accesso solo X / solo wallet |

- Il piano è per workspace; il piano effettivo è il più alto tra i periodi attivi, i posti dello stesso livello si sommano. Vista in app: `#/plan`; listino pubblico: https://x-zdos.it/xcloud/prezzi/.
- **Carta**: sessioni Stripe Checkout in abbonamento create da `zdos-pay` (endpoint interno, mai esposto da nginx); la chiave Stripe resta in zdos-pay. Eventi gestiti: `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted`.
- **USDC / SOL**: Solana Pay non custodial verso la tesoreria; il server genera una `reference` casuale, blocca il cambio per 45 minuti e verifica on-chain (RPC pubblico, sola lettura) una transazione finalizzata che contiene la reference e accredita almeno l'importo; la firma della transazione è UNIQUE (anti-replay). Nessuna chiave sul server: il server non firma né invia nulla.
- **Rotazione della chiave** (Pro/Team): `POST /ws/:id/rotate` con nuova chiave ricifrata per i soli membri rimasti; le operazioni portano l'epoca (`k`); chi scrive con una chiave vecchia riceve 409 e ricifra.
- Test: `tests/billing-test.mjs` (API, servizi finti), `tests/browser-plan-e2e.py` con `tests/local-stack.mjs` (browser, pagamento finto e rotazione), `tests/browser-plan-prod.py` (produzione, nessun addebito).

## Limiti noti (v1)

- La configurazione delle automazioni è leggibile dal server, perché deve eseguirle. L'app lo dice in chiaro.
- Nel piano Gratis la rimozione di un membro non ruota la chiave (Pro e Team sì). La rotazione protegge ciò che si scrive dopo: non può togliere a un ex membro ciò che aveva già letto.
- Nessuno snapshot: al caricamento viene decifrato tutto l'op-log.
- Piano Gratis: 20 workspace per utente, 25 membri, 200 MB per workspace, 50 automazioni, 1000 esecuzioni al giorno, 20 moduli.

Licenza: vedi LICENSE del repository · © ZDOS1.3
