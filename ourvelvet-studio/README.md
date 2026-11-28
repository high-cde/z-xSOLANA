# OurVelvet Creator Studio (`/creator/`)

Studio immagini per creator 18+ su ourvelvet.online.

- UI statica in `site/` (CSS esistente di `/creator-radar/creator.css`, più `studio-bar.css` solo per la barra prompt fissa in basso).
- API in `server/studio-api.mjs` su `127.0.0.1:4193`.
- Immagini: prima AI Horde già presente su `:4188`, se la coda è lunga Pollinations come riserva. I file restano in `/var/www/ourvelvet/creator/gen/`.
- Video: risposta onesta `in_attivazione` (nessun backend video gratuito legittimo).
- Filtro prompt lato server: niente immagini sessuali o esplicite, niente minori, niente deepfake di persone reali.
- Nessun saldo L$D finto e nessun SVG di comodo.

Deploy VPS: copiare `site/` in `/var/www/ourvelvet/creator/`, `studio-api.mjs` in `/opt/ov-studio/`, unità systemd, sostituire il blocco `ZDOS_CREATOR_8868` nel server ourvelvet con `nginx/ov-studio.conf`, `nginx -t` e `systemctl reload nginx`.

Rollback: `/var/backups/ov-studio/<ts>/rollback.sh`.
