# ZLang Launcher by ZDOS (demo + devnet + Hub)

Lanciatore di token su Solana, identità **ZLang by ZDOS**. © ZDOS1.3, P.IVA 11040550961. Pagina statica: nessun backend, **nessuna chiave sul server**.

- `site/` → pubblicato su `https://x-zdos.it/launcher/` (+ `/launcher/piano/`).
  - **Demo**: simulazione nel browser (nessuna rete, nessuna firma).
  - **Devnet**: tre transazioni vere sulla rete di prova, costruite nel browser e firmate dal wallet (`plugins/launch-devnet.js`, `chain/`).
  - **Hub Solana**: moduli caricati a richiesta (`plugins/manifest.json`): wallet e token, chiudi conti vuoti, storico, ispettore (controlli in stile K.I.R.A.), verifica firme e ricevute ZLang, airdrop Merkle, vesting (anteprima), priorità, opzioni avanzate. Mainnet è **solo lettura**: ogni firma richiede un'azione esplicita.
- `devnet/` → sorgenti del bundle `site/chain/` (`./build.sh`, richiede `npm i`), `e2e.mjs` (flusso completo da riga di comando), `verify-lock.mjs`. Le chiavi di prova vanno in `devnet/test-keys/` (ignorata da git, **solo devnet**).
- `PIANO.md` → piano con **appendice interna** (non pubblicare). La pagina pubblica si genera con `python3 build_piano.py`.
- `snippet.conf` → snippet nginx (CSP: `connect-src` solo RPC pubblici Solana). `rollback.sh` toglie tutto il launcher; `rollback-devnet.sh` torna alla demo v1 (sostituire `__TS__`).
- `test_demo.py`, `test_devnet.py` → Playwright (412×915). `test_devnet.py` inoltra le chiamate devnet a un validator locale con i programmi clonati; `devserver.py` serve `/tmp/srv` con la stessa CSP.

## Provare su devnet vera
```
cd devnet && npm i && ./build.sh
node gen-addrs.cjs            # crea chiavi devnet-only per party pool e servizio (poi aggiorna config.json e site/config.json)
node keygen.cjs               # chiave di prova devnet-only
# carica SOL devnet sull'indirizzo (faucet.solana.com), poi:
node e2e.mjs https://api.devnet.solana.com test-keys/DEVNET-ONLY-throwaway.json spl --lock
```
`e2e.mjs` rifiuta RPC che contengano «mainnet».

## Deploy
Copiare `site/` in `/var/www/zlang-launcher/`, installare lo snippet, `nginx -t` e reload. Backup/rollback sul VPS: `/var/backups/launcher/<ts>/`.
