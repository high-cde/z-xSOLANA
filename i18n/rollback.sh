#!/bin/bash
# Rollback i18n ZDOS (20261205-1330). Default: toglie solo il tag zi18n dalle pagine e gli asset i18n
# (preserva modifiche successive di altri). Restore completo: $0 --full (ripristina www.tgz/nginx.tgz del 20261205-1330).
set -e
B=/var/backups/i18n-20261205-1330
if [ "$1" = "--full" ]; then tar -xzf $B/www.tgz -C /; tar -xzf $B/nginx.tgz -C /; nginx -t && systemctl reload nginx; echo "restore completo"; exit 0; fi
for f in $(cat $B/files.txt); do [ -f "$f" ] && sed -i '/assets\/i18n\/zi18n\.js/d' "$f"; done
rm -rf /var/www/x-zdos-portal/current/assets/i18n
[ -f $B/extra-rollback.sh ] && bash $B/extra-rollback.sh
echo "rollback i18n completato"
