#!/bin/bash
# Template: in deploy viene copiato in /var/backups/ov-referral/<ts>/rollback.sh con B= quel percorso.
set -e
B=${B:-/var/backups/ov-referral/REPLACE_TS}
systemctl stop ov-referral 2>/dev/null || true
systemctl disable ov-referral 2>/dev/null || true
if [ -f "$B/nginx/ourvelvet.online" ]; then
  cp -a "$B/nginx/ourvelvet.online" /etc/nginx/sites-enabled/ourvelvet.online
fi
rm -f /etc/nginx/snippets/ov-referral.conf
if [ -f "$B/www-radar18/index.html" ]; then
  cp -a "$B/www-radar18/index.html" /var/www/ov-radar18/index.html
  chown www-data:www-data /var/www/ov-radar18/index.html
fi
if [ -f "$B/www-merito/index.html" ]; then
  cp -a "$B/www-merito/index.html" /var/www/merito/current/index.html
  chown www-data:www-data /var/www/merito/current/index.html
fi
nginx -t && systemctl reload nginx
# I dati in /var/lib/ov-referral restano; il servizio viene solo fermato.
echo "rollback ov-referral OK"
