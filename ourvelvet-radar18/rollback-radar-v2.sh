#!/bin/bash
# Rollback compatto Radar + regola nginx x-zdos.it /radar18.
set -e
B=/var/backups/ov-radar/20261128-2304
cp -a $B/www/. /var/www/ov-radar18/
chown -R www-data:www-data /var/www/ov-radar18
[ -f $B/nginx/x-zdos-unified ] && cp -a $B/nginx/x-zdos-unified /etc/nginx/sites-enabled/x-zdos-unified
nginx -t && systemctl reload nginx
echo "rollback radar v2 OK"
