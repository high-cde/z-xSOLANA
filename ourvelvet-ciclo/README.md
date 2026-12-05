# Velvet Ciclo · ourvelvet.online/ciclo/

Calendario del ciclo mestruale, PWA in JavaScript puro (nessuna dipendenza, nessun tracker). Progetto ZDOS1.3, licenza MIT.
Grafica, testi e icone originali; non riproduce nome, logo o testi di altre app.

## Privacy
- Dati (giorni, flusso, sintomi, umore, note, impostazioni) solo in IndexedDB sul dispositivo. Nessun account, nessun backend.
- nginx serve la pagina con `connect-src 'none'`: la pagina non può aprire connessioni di rete (fetch/XHR/WebSocket). Il service worker (ambito `/ciclo/`) ha `connect-src 'self'` solo per aggiornare la cache dei file dell'app.
- Backup: `.vciclo` = JSON con AES-256-GCM, chiave PBKDF2-SHA256 (250.000 iterazioni) dalla passphrase scelta.
- PIN opzionale (PBKDF2, blocco a tempo dopo 5 errori): protegge l'apertura dell'app, non cifra il database.
- Cancellazione totale: elimina il database IndexedDB.

## Stime (metodo del calendario)
Media degli ultimi 6 cicli validi (18–60 giorni); con meno di 3 cicli si usa anche il valore iniziale. Ovulazione = inizio ciclo successivo − 14 giorni (regolabile 10–16); finestra fertile = da −5 a +1 giorni dall'ovulazione. Sempre indicate come stime, non è contraccezione né dispositivo medico.

## Struttura
- `www/` file serviti (index.html, app.js, engine.js, idb.js, crypto.js, sw.js, manifest, icone)
- `nginx/` snippet inclusi da `ourvelvet.conf` (`include /etc/nginx/snippets/ov-ciclo.conf;`)
- `tests/engine.test.js` test del motore (`node tests/engine.test.js`)
- `deploy.sh` backup + deploy + rollback automatico in `/var/backups/ciclo-<timestamp>/rollback.sh`

## Programmi di terze parti
Solo link a Superteam Earn, KuCoin Learn & Earn, Zealy e Galxe (verificati il 2026-12-05), con avviso: ZDOS1.3 non assegna premi, nessun legame con dati o uso dell'app.
