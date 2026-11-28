# OurVelvet Radar 18+ (solo web: ourvelvet.online/radar18/)

Profili di adulti in stile dating app (handle, ruolo, micro profilo, avatar ZNFT generato SVG, distanza in km a livello di città,
like / match / richiesta chat con accettazione reciproca, safeword ROSSO, segnala / blocca). Nessun incontro a pagamento, nessun contatto esterno.

- `service/server.mjs` — API su 127.0.0.1:4220 (node:sqlite in /var/lib/ov-radar, identità = login SIWS di zdos-firma, rate limit, filtri testo).
- `service/radar-admin.mjs` — moderazione da riga di comando (segnalazioni, nascondi profilo).
- `web/` — pagina statica /radar18/ e /radar18/regole/ (riusa /ov-agents/gioco.css e ov-agents.css; solo componenti rv-* nuovi).
- `nginx/zdos-radar18.conf` — da includere SOLO nel server 443 di ourvelvet.online. Mai in x-zdos.it, /app/, pagine di vendita o ZDESK.
- `systemd/ov-radar.service`, `rollback-radar.sh` (con `--dati` cancella anche il database).
- Non è linkato da nessuna pagina: accesso solo da URL diretto. Solo profili demo etichettati come tali.
