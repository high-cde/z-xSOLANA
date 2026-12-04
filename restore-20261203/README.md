# Ripristino e completamento hub · 3-5 dicembre 2026 (ZDOS1.3)

Il server è stato reinstallato il 2 dicembre 2026. Il 3 dicembre sono stati rimessi OurVelvet, la rivista ARIA, le pagine Dom-Coin L$D, nginx e i servizi radar, invita, firma e znote (vedi `index-clean/prodready-20261128` e `/var/backups/restore-20261203/rollback-master.sh` sul server).

Il 4-5 dicembre:
- `stage-hub-20261204/`: file distribuiti sul server (stessi percorsi), installati con `deploy-hub-20261204.sh`.
  - ourvelvet.online: menu con ARIA (`/aria/`), Gateway v1, Social v1 (Creator Radar, Pool Party, Z-Sound), pagine «in arrivo» per le sezioni senza sorgente (bacheca, videoteca, card, Velvet AGI, zNFT), 404, favicon, nome VELVET al posto di $OV, X @ZDOS_Core.
  - x-zdos.it: home riordinata con il tema del 2 dicembre (CSS in `assets/xz-hub.css`), un solo menu, 404, favicon, immagine OG, robots e sitemap. Tolti i moduli con branding di terzi e la scheda mining.
  - servizi: zdos-social (:8910), zdos-gateway (:8912), zdos-promo (:8922). Aree staff e admin chiuse (404) finché non vengono rimesse le password.
- `stage-assets-20261205/`: asset mancanti delle sottopagine x-zdos.it (font, menu, file lsd-*), pulizia dei link morti; installati con `deploy-assets-20261205.sh`, che non sovrascrive file esistenti nei dir lsd-*.
- `gen_soon.py`: genera le pagine «in arrivo» e la 404 di OurVelvet. `crawl.py`: controllo dei link.

Rollback sul server: `/var/backups/restore-20261203/rollback-hub-20261204.sh` (annulla solo il 4-5 dicembre).
Nessuna chiave, password o token in questo repo. © 2026 ZDOS1.3 · P.IVA 11040550961
