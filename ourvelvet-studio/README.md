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

## 5 dicembre 2026 · Studio, Z-Sound e Atelier potenziati (tutto nel browser, nessuna chiave a pagamento)
- **Z-Sound · Produzione** (`/creator/z-sound/`, interruttore DJ / Produzione): sequencer a passi con 4 pattern e catena, batteria sintetica, synth con preset, arpeggiatore, effetti (filtro, delay, riverbero, compressore), registrazione da microfono, ritaglio forma d'onda, rilevamento BPM e tonalità (indicativo), esportazione WAV e MP3 (lamejs 1.2.1 LGPL, locale), salvataggio/caricamento progetto come file, libreria locale.
- **Atelier** (`/creator/atelier/`): editor foto (ritaglio, rotazione, filtri, regolazioni, testo; esportazione senza EXIF), didascalie e hashtag da modelli di testo (non AI, rifiuta riferimenti a minori), slideshow video WebM con la musica di Z-Sound (MediaRecorder), bozze con promemoria .ics e libreria in IndexedDB. Pubblica solo su richiesta dell'utente, con la stessa firma e la stessa moderazione di Creator.
- Nessuna pubblicazione automatica; l'hook AI resta spento finché non viene fornita una chiave tramite campo protetto.
- nginx: `nginx/ov-creator-studio.conf` (upload audio fino a 25 MB) incluso in `ourvelvet.conf`; Permissions-Policy di Z-Sound con `microphone=(self)`.
- Rollback mirato: `rollback-20261205-0112.sh` (sul VPS: `/var/backups/creator-20261205-0112/rollback.sh`).
