#!/bin/bash
# Rollback Radar 18+: toglie la pagina, l'API e il servizio. Con --dati cancella anche il database.
set -e
B=/var/backups/ov-radar/20261128-2236
systemctl disable --now ov-radar 2>/dev/null || true
cp -a $B/nginx/sites-enabled/ourvelvet.online /etc/nginx/sites-enabled/ourvelvet.online
rm -f /etc/nginx/snippets/zdos-radar18.conf
nginx -t && systemctl reload nginx
rm -f /etc/systemd/system/ov-radar.service && systemctl daemon-reload
rm -rf /opt/ov-radar /var/www/ov-radar18
[ "$1" = "--dati" ] && rm -rf /var/lib/ov-radar
echo "rollback radar OK"
