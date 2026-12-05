# zdos-x-auth · «Accedi con X»

Servizio Node (nessuna dipendenza) su `127.0.0.1:8930`, dietro nginx a `https://x-zdos.it/auth/x/`.
OAuth 2.0 Authorization Code + PKCE (S256), client confidenziale, app X «ZDOS_Core».
Scope: `users.read tweet.read`. Nessun post, nessun DM, nessun `offline.access`: il token serve una volta per `GET /2/users/me`, poi viene revocato e scartato.

| Percorso | Funzione |
|---|---|
| `GET /auth/x/` | pagina account (stato, esci, collega/scollega wallet) |
| `GET /auth/x/login?next=` | avvia il flusso (`next`: percorso relativo o https su x-zdos.it e sottodomini) |
| `GET /auth/x/callback` | callback registrata nel portale X: `https://x-zdos.it/auth/x/callback` |
| `GET /auth/x/me` | identità `{autenticato,id,username,name,avatar,loggedInAt,wallet}`; CORS con credenziali per x-zdos.it e sottodomini |
| `POST /auth/x/logout`, `/unlink` | solo con `Origin` x-zdos.it e sottodomini |
| `GET /auth/x/link` | collegamento wallet: richiede la sessione `zdos_firma` (verificata presso zdos-firma) all'inizio e al ritorno, più il login X |
| `GET /internal/whoami`, `/internal/by-wallet?address=` | solo locale (nginx risponde 404 a `/auth/x/internal/`); `whoami` legge il cookie o l'header `X-ZDOS-X-Session` |

Cookie di sessione `zdos_x`: HttpOnly, Secure, SameSite=Lax, `Domain=.x-zdos.it`, 7 giorni; valore firmato HMAC, sessione lato server (hash). Cookie di flusso `zdos_x_flow`: 10 minuti, lega lo state al browser.
OurVelvet (ourvelvet.online) è un altro dominio: non riceve il cookie, escluso per ora.

## Segreti
`/etc/zdos-x/oauth.json` (`client_id`, `client_secret`, `redirect_uri`), 640 root:zdosxauth; `/etc/zdos-x/session.secret` generato dal deploy. Il segreto del client si carica solo via ssh stdin, mai in argv o nei log.

## Deploy / rollback
`deploy/deploy.sh` (sul server) fa backup in `/var/backups/x-auth-<ts>/`, genera `rollback.sh`, installa servizio, snippet nginx e modifiche ai siti (`deploy/edit_sites.py`, `deploy/zdesk-x-login.js`).
Test: `node tests/test.mjs` (X e zdos-firma simulati).
Non è un servizio di X Corp. né affiliato a X Corp.
