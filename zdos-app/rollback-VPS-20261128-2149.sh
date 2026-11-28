#!/bin/bash
# Rollback app ZDOS (PWA /app/ + /.well-known/assetlinks.json) — 20261128-2149
# Toglie solo la riga include di zdos-app.conf (non sovrascrive modifiche di altri lavori al file del sito).
set -e
B=/var/backups/app/20261128-2149
sed -i '\#include /etc/nginx/snippets/zdos-app.conf;#d' /etc/nginx/sites-enabled/x-zdos-unified
mv /etc/nginx/snippets/zdos-app.conf "$B/zdos-app.conf.removed" 2>/dev/null || true
nginx -t && systemctl reload nginx
rm -rf /var/www/zdos-app /var/www/zdos-app-wellknown
echo "Rollback app ZDOS 20261128-2149 completato (copia del file sito prima della modifica: $B/x-zdos-unified)"
