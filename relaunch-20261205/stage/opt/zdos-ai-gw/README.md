# zdos-ai-gw (fase 0)

Gateway LLM interno di ZDOS1.3. Ascolta solo su `127.0.0.1:8091`.
Non sostituisce e non modifica `zdos-grok2` / `zdos-llm-bridge` (`127.0.0.1:8080`).

## Endpoint

| Metodo | Percorso | Auth | Note |
|---|---|---|---|
| GET | `/health` | no | Stato, `hasProviderKey` (booleano). Nessun segreto. |
| GET | `/v1/status` | segreto interno | Rate limit, tetto giornaliero, cache. |
| POST | `/v1/explain` | segreto interno | Sintesi. Risposta sempre con `model` (nome o `"template"`), `backend`, `degraded`, `cached`. |

Auth: intestazione `X-ZDOS-AI-Secret` oppure `Authorization: Bearer …`.
Chiamante: `X-ZDOS-Caller` (usato per il rate limit).

Senza chiave provider, con tetto giornaliero esaurito, in errore provider o se il testo viene filtrato, la risposta è un template deterministico con `model: "template"`.

## File

- `/etc/zdos-ai-gw/internal.secret` — segreto condiviso interno (600, root:zdosaigw). Una copia per ZDESK sta in `/etc/zdesk/ai-gw.internal` (640, root:zdesk).
- `/etc/zdos-ai-gw/key` — chiave provider, la crea doc. Vedi `KEY.FORMAT`. Non viene mai scritta nei log.
- `/etc/zdos-ai-gw/config.json` — rate limit, tetto giornaliero, cache, `max_tokens`.
- `/var/lib/zdos-ai-gw/` — stato del tetto giornaliero (Europe/Rome).
- Unità systemd: `zdos-ai-gw.service`, utente `zdosaigw`.

## Rate limit e tetti (predefiniti)

- 10 richieste al minuto per chiamante
- 200 chiamate LLM al giorno (Europe/Rome); oltre, risponde in template
- Cache 6 ore, chiave = fatti + data + modello

## Rollback

Vedi `/var/backups/grokkino2/<timestamp>/rollback.sh`.
