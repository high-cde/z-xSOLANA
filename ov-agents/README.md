# OV Agents · personaggi IA e gioco «punti merito»

© 2026 ZDOS1.3 · P.IVA 11040550961

I due robottini di x-zdos.it (ZDOS, la guida, e OV♥, la community) e i quattro personaggi di Velvet Pay
(Mr. Paddle, Miss Wand, Lady Whip, Twin Cuffs) rispondono davvero, tramite IA su Groq, ognuno con il suo compito.
In più c'è un gioco di missioni che dà **punti merito, che non sono token**, più lo sfondo a stelle colorate e una radio lofi CC0.

## Pezzi
- `gateway/chat.mjs` (+ `gateway/server.mjs`): endpoint `/v1/chat` di zdos-ai-gw (solo 127.0.0.1:8091, segreto interno).
  Prompt di sistema per personaggio, regole fisse (18+, niente contenuti espliciti, niente consigli finanziari,
  mai seed phrase o chiavi, nessuna affiliazione dichiarata, safeword ROSSO). Budget su finestra mobile di 24 ore come Groq:
  la chat usa prima `openai/gpt-oss-120b` (quota Groq separata), poi `openai/gpt-oss-20b` lasciando sempre 30k token al brief ZDESK;
  tetto chat 140k token/24h, al massimo 6000 token al minuto, `max_completion_tokens` 300, `reasoning_effort` low, ultimi 6 turni.
  Se il budget finisce: battute di riserva «i personaggi riposano». Ogni chiamata registra i token nel journal.
- `service/server.mjs`: servizio `ov-agents` (127.0.0.1:4210, utente `ovagents`). API pubblica `/api/ov-agents/`:
  `chat`, `rosso`, `me`, `mission`, `leaderboard`. Limiti: 15 messaggi IA al giorno per giocatore, 25 per rete, 12 al minuto in totale.
  Filtri prima dell'IA: ROSSO (azzera subito), richieste esplicite, minori, seed phrase o chiavi private (mai inoltrate né salvate).
- Missioni (assegnate dal server, tetto 60 punti al giorno): check-in +5, quiz dei 4 personaggi +10 ciascuno (2 tentativi),
  verifica di una firma ed25519 +10 (1 tentativo, si può controllare in /verifica/), indovinello di OV +10 (3 tentativi),
  accesso con firma del wallet (SIWS via zdos-firma) +20 una volta. Chattare non dà punti.
- Registro «punti gioco» append-only con hash a catena in `/var/lib/ov-agents/punti-gioco.jsonl`, separato dai premi merito:
  nessun pagamento, `emissionsLive=false` e lo STOP dei premi restano come sono.
- `web/`: bottom sheet della chat (`ov-agents.js/css`), sfondo stelle + micro-animazioni + radio lofi (`ov-ambient.js/css`), pagina `/gioco/`.
- `web/musica/LICENZE.txt`: brani di HoliznaCC0 («Public Domain Lofi», Free Music Archive), CC0 1.0. Gli MP3 stanno solo sul server.
- `nginx/ov-agents.conf`, `systemd/ov-agents.service`.

Rollback sul VPS: `/var/backups/ov-agents/20261128-2131/rollback.sh`.
