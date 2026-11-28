#!/bin/bash
# Rollback Lancio e promo (__TS__). Ripristina nginx, pagine launcher/home/zdesk e ferma il servizio.
# Non tocca auth, htpasswd o ACCESS. Copia integrale pre-modifica in questa cartella.
set -e
B=/var/backups/promo/__TS__
F=/etc/nginx/sites-enabled/x-zdos-unified
cp -a "$F" "$B/x-zdos-unified.pre-rollback"
sed -i '/include \/etc\/nginx\/snippets\/zdos-promo.conf;/d' "$F"
rm -f /etc/nginx/snippets/zdos-promo.conf
if [ -f "$B/zdos-launcher.conf" ]; then cp -a "$B/zdos-launcher.conf" /etc/nginx/snippets/zdos-launcher.conf; fi
nginx -t
if [ -f "$B/zlang-launcher.tgz" ]; then
  rm -rf /var/www/zlang-launcher
  mkdir -p /var/www/zlang-launcher
  tar -C /var/www/zlang-launcher -xzf "$B/zlang-launcher.tgz"
fi
if [ -f "$B/portal-index.html" ]; then cp -a "$B/portal-index.html" /var/www/x-zdos-portal/current/index.html; fi
if [ -f "$B/site-nav.js" ]; then cp -a "$B/site-nav.js" /var/www/x-zdos-portal/current/assets/hub/site-nav.js; fi
if [ -f "$B/zdesk-index.html" ]; then cp -a "$B/zdesk-index.html" /opt/zdesk/public/index.html; fi
rm -f /opt/zdesk/public/overlays/promo-widget.js
systemctl reload nginx
systemctl stop zdos-promo 2>/dev/null || true
systemctl disable zdos-promo 2>/dev/null || true
echo "rollback promo completato"
