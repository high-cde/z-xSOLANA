# ourvelvet-premi — sezione «Premi» di OurVelvet (ANTEPRIMA)

© 2026 ZDOS1.3. Stato: **preview**. Nessun premio è erogato, nessun account fornitore esiste, nessuna chiave è nel codice.

- Pagina pubblica: `https://ourvelvet.online/premi/` (noindex, CSP `script-src 'self'`).
- Staff: `/creator-radar/admin/premi/` (htpasswd `htpasswd-velvet-staff` + chiave admin iniettata da nginx).
- Servizio: `zdos-premi` (systemd, 127.0.0.1:8950, Node 22 `node:sqlite`, zero dipendenze). Dati in `/var/lib/zdos-premi`, config in `/etc/zdos-premi/config.json`.
- Identità: firma SIWS di `zdos-firma` (wallet = identità unica). Nessun tracker.

## Schema
Punti = contributi verificati dallo staff (radar, creator, merito, staff), mai acquisto/scambio di token, nessun rendimento.
Budget mensile fisso (default 50 €), tetto a persona 5 €/mese, attesa 72 h, anzianità 7 giorni, una richiesta aperta alla volta.
In `preview` le richieste sono marcate `demo`, non consumano budget e `eroga` è bloccato.

| Premio | Valore | Punti |
|---|---|---|
| Buono Amazon.it | 2 € | 40 |
| Buono Amazon.it | 5 € | 100 |
| Buono Google Play (in valutazione, disattivo) | 5 € | 100 |
| PayPal (in valutazione, disattivo) | 5 € | 100 |

## Attivazione (solo dopo ok di doc)
1. Aprire account fornitore con email aziendale ZDOS1.3, dichiarare sito 18+ e che esiste un token; ottenere conferma scritta.
2. Finanziare il saldo (bonifico SEPA).
3. Salvare la chiave API in `/etc/zdos-premi/provider.key` (root:zdospremi 0640) — mai in chat né nel repo.
4. In `config.json`: `"provider":"tremendous"`, `provider_prodotti` (id premio → id prodotto fornitore), `"programma":"attivo"`; `systemctl restart zdos-premi`.
   Con `provider:"manuale"` lo staff invia il buono dal pannello fornitore e registra solo il riferimento ordine (mai il codice).
L'adattatore Tremendous è testato solo con fetch finto: prima del lancio fare un ordine di prova in sandbox.

## Deploy / rollback
`bash deploy/deploy.sh` (root): backup in `/var/backups/premi-<ts>/`, `nginx -t`, rollback automatico se fallisce.
Rollback manuale: `bash /var/backups/premi-<ts>/rollback.sh`.

## Test
`node --test tests/premi.test.mjs` (10 test).

Ricerca fornitori e offerwall: `docs/ricerca.md`.
