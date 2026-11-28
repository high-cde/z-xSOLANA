# OurVelvet invito (`/invita/`)

Card invito animata con i 4 personaggi di OurVelvet (Mr. Paddle, Miss Wand, Lady Whip, Twin Cuffs), solo su **ourvelvet.online**. Non va su x-zdos.it/app/ né sulle pagine di vendita.

- Pagina: `https://ourvelvet.online/invita/`
- API: `/api/ov-referral/` (servizio `ov-referral`, `127.0.0.1:4230`)
- Dati: `/var/lib/ov-referral/`
- Codice stabile per wallet dopo accesso SIWS (`zdos-firma`), forma `VELVET-XXXX`
- Accredito: 4 punti merito (non token) la prima volta che un altro wallet accede con quel codice
- Tetti: 10 inviti al giorno e 50 a settimana (ora di Roma); niente auto-invito
- `emissionsLive` resta false: nessuna emissione e nessuna promessa di rendimento
- Rollback VPS: `/var/backups/ov-referral/<ts>/rollback.sh`

Il link «Invita» sta nel menu di `/radar18/` e nella nav di `/merito/` su ourvelvet.online, con le classi già in uso.
