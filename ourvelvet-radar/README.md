# OurVelvet · Radar della Carne (gioco) — ripristino 2026-12-05

Il gioco (ruoli Mistress/Slave Fedele/Curioso, accesso con ID + codice di recupero o Phantom, codici invito con limiti 10/5/5/3, palco, contatti, segnale opt-in) vive su `https://ourvelvet.online/radar/`.
Dopo la reinstallazione del 2 dic la pagina statica c'era ancora, ma il servizio API (`velvet-radar`, 127.0.0.1:8763, route `/radar-api/`) era sparito e il pulsante "Radar della Carne" della home puntava a `/creator-radar/`.

- `service/server.py` — API Python (sqlite, stdlib + PIL per la card + PyNaCl per Phantom). Ripreso da zSWAP `deploy-velvet-tg` con: link palco X @ZDOS_Core al posto di Discord, dominio SIWS = ourvelvet.online, immagine og via `/radar-api/`.
- `systemd/velvet-radar.service`, `nginx/ov-radar-game.conf` (da includere nel solo server 443 di ourvelvet.online).
- `web/` — pagina /radar/ (campo Discord nascosto, nessun link Discord, chip "Creator Radar").
- `live/` — pulsanti: home OurVelvet e menu apre `/radar/`; Creator Radar (`/creator-radar/`, hub e moderazione) resta e ha il link al gioco.
- `deploy.sh` — backup in `/var/backups/radar-restore-<ts>/` con `rollback.sh`.
- `tests/test_flow.py` — registrazione, login, inviti, palco con profili usa-e-getta (poi cancellati); `tests/shots.py` screenshot 360/1280.
Dati: il database originale (profili del 21 nov–2 dic) non e' recuperabile: nessun backup fuori server.
