# i18n ZDOS (IT · EN · ES · FR · DE)

Auto-adattamento lingua per i siti ZDOS1.3. Italiano = fonte e default; nessun servizio esterno, nessun tracciamento.

- `src/assets/i18n/zi18n.js` · core (~CSP `script-src 'self'`): lingua da `?lang=xx` > scelta salvata (`localStorage zdos_lang`) > `navigator.languages` > en (it per chi ha l'italiano). Imposta `<html lang>`, switcher IT·EN·ES·FR·DE nel menu esistente, `window.ZI18N.t(key|testo)`, chiavi `data-i18n`, MutationObserver per il contenuto dinamico. Senza JS la pagina resta in italiano.
- `src/assets/i18n/d/*.js` · dizionari generati (`python3 build.py xz pages-xz.json collect-xz.json src/assets/i18n/d`, `python3 build.py zd pages-zd.json collect-zd.json src/assets/i18n/d`).
- `tr/<sito>/*.json` · traduzioni `"testo italiano": [en, es, fr, de]`, più `__rx__`, `__keep__`, `__keys__` (chiavi stabili: `dia.*`, `shop.eur*`, `ztag.*`).
- Pagine legali: nota "traduzione di cortesia, prevale l'italiano" (`data-legal`).
- Verifica: `python3 check.py pages-xz.json en-US,es-ES,fr-FR,de-DE "" 360,1280 <dir>`.

Deploy: x-zdos.it `/assets/i18n/` (/var/www/x-zdos-portal/current/assets/i18n), ZDESK `/overlays/i18n/` (/opt/zdesk/public/overlays/i18n). Rollback: `/var/backups/i18n-20261205-1330/rollback.sh` (toglie il tag e gli asset; `--full` ripristina i backup).
