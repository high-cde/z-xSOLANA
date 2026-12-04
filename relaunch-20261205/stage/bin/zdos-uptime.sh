#!/usr/bin/env bash
# zdos-uptime (relaunch 2026-12-05, DSN-X): controlla gli URL chiave ogni 5 minuti.
# Log: /var/log/zdos-uptime.log (una riga per URL). Stato pubblico: https://x-zdos.it/status.json (solo codici e tempi).
set -u
LOG=/var/log/zdos-uptime.log
OUT=/var/www/zdos-status/status.json
URLS=(
  https://x-zdos.it/
  https://x-zdos.it/app/
  https://x-zdos.it/launcher/
  https://x-zdos.it/launcher/znote/
  https://x-zdos.it/legale/
  https://x-zdos.it/servizi/
  https://x-zdos.it/ecosistema/
  https://ourvelvet.online/
  https://ourvelvet.online/aria/
  https://zdesk.x-zdos.it/
  https://zdesk.x-zdos.it/api/v2
  https://swap.x-zdos.it/
  https://mind.x-zdos.it/
  https://x-zdos.it/api/pay/status
  https://x-zdos.it/launcher/znote/api/stats
)
TS=$(date -u +%Y-%m-%dT%H:%M:%SZ)
mkdir -p "$(dirname "$OUT")"
tmp=$(mktemp)
echo "{\"checkedAt\":\"$TS\",\"note\":\"controllo automatico ogni 5 minuti: codice HTTP e tempo di risposta\",\"checks\":[" > "$tmp"
first=1; down=0
for u in "${URLS[@]}"; do
  r=$(curl -s -o /dev/null -m 15 -w '%{http_code} %{time_total}' "$u" 2>/dev/null || echo "000 0")
  code=${r%% *}; t=${r##* }
  ok=false; [[ "$code" =~ ^(2|3)[0-9][0-9]$ ]] && ok=true
  [ "$ok" = false ] && down=$((down+1))
  printf '%s %s %s %ss\n' "$TS" "$code" "$u" "$t" >> "$LOG"
  [ $first -eq 1 ] || echo "," >> "$tmp"; first=0
  printf '{"url":"%s","http":%d,"ok":%s,"secondi":%s}' "$u" "$((10#$code))" "$ok" "$t" >> "$tmp"
done
echo "],\"down\":$down}" >> "$tmp"
chmod 644 "$tmp"; mv -f "$tmp" "$OUT"
