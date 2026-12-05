# ZDOS1.3 Viaggi (SFW)

Pagina https://x-zdos.it/viaggi/ : richieste di preventivo per viaggi di lavoro (business travel) e di piacere. Nessun contenuto 18+, nessun link a OurVelvet/ARIA. Pensata per essere linkata dall'app ZDOS (Play/Seeker).

- Stato legale dichiarato in pagina: ZDOS1.3 NON è agenzia, non vende pacchetti, biglietti o camere; registra richieste e le inoltra a partner abilitati (oggi nessuno convenzionato). Nessun prezzo, recensione, partner o certificazione inventati. Nessun pagamento.
- Backend: servizio esistente zdos-gateway (127.0.0.1:8912), modulo `ourvelvet-gateway/server/biz.mjs`, tabella SQLite `biz_requests` in /var/lib/zdos-gateway. Nginx: `/api/viaggi/` -> `/api/gateway/biz/` (solo POST richiesta/cancella e GET info; admin non esposto).
- Protezioni: origine x-zdos.it + header x-ov-gateway, honeypot, rate limit (6/ora per rete, 3/giorno per email), consenso privacy obbligatorio, P.IVA con cifra di controllo, nessun documento d'identità, conservazione 12 mesi poi cancellazione, cancellazione immediata con codice + email.
- Staff: l'area staff web è chiusa (htpasswd non ripristinato). Dal server: `zdos-viaggi-richieste [stato|BZ-XXXXXXXX]` (solo root).
- Deploy: `deploy/deploy.sh <TS>` (backup in /var/backups/travel-<TS>/, nginx -t, rollback.sh).
