# Lancio e promo (24h in SOL)

Pagine: `https://x-zdos.it/launcher/promo/` e `/launcher/promo/regole/`
API: `zdos-promo` su 127.0.0.1:8922, nginx `/api/promo/`
Config: `/etc/zdos-promo/config.json` (prezzo, destinatario, rete)
Stato: `/var/lib/zdos-promo/state.json`

Pagamento Solana Pay con riferimento univoco, verificato lato server (importo, destinatario, reference, finalized).
Destinatario mainnet: wallet della desk HighKali (indicato da doc). Modalità devnet con destinatario di prova.
L$D è solo in mostra: «paga in SOL; L$D in arrivo».

Rollback VPS: `/var/backups/promo/<ts>/rollback.sh`
