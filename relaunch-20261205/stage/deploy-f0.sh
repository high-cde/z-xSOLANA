#!/usr/bin/env bash
# F0 relaunch 2026-12-05 (DSN-X): legale index, hub riordinato, redirect sottodomini, certificato, uptime.
set -euo pipefail
ST=/root/relaunch-20261205/stage
TS=$(date +%Y%m%d-%H%M%S)
BK=/var/backups/relaunch-20261205/$TS-f0
mkdir -p "$BK"
echo "[backup] $BK"
cp -a /etc/nginx/sites-available/x-zdos.conf "$BK/"
cp -a /etc/nginx/snippets/zdos-restore-xzdos.conf "$BK/"
cp -a /var/www/x-zdos-portal/current/index.html "$BK/portal-index.html"
cp -a /var/www/zbasket-xzdos "$BK/zbasket-xzdos"; cp -a /var/www/zx-store "$BK/zx-store"; cp -a /var/www/zdesk "$BK/zdesk-stub"
[ -e /var/www/zdos-sales/legale/index.html ] && cp -a /var/www/zdos-sales/legale/index.html "$BK/legale-index.html" || true
ls /etc/nginx/sites-enabled > "$BK/sites-enabled.txt"

cat > "$BK/rollback.sh" <<RB
#!/usr/bin/env bash
# Rollback F0 $TS: ripristina nginx x-zdos.conf + snippet, home hub, legale; toglie redirect sottodomini e timer uptime.
set -euo pipefail
cp -a "$BK/x-zdos.conf" /etc/nginx/sites-available/x-zdos.conf
cp -a "$BK/zdos-restore-xzdos.conf" /etc/nginx/snippets/zdos-restore-xzdos.conf
cp -a "$BK/portal-index.html" /var/www/x-zdos-portal/current/index.html
if [ -e "$BK/legale-index.html" ]; then cp -a "$BK/legale-index.html" /var/www/zdos-sales/legale/index.html; else rm -f /var/www/zdos-sales/legale/index.html; fi
rm -f /etc/nginx/sites-enabled/zdos-relaunch-80.conf /etc/nginx/sites-enabled/zdos-relaunch-443.conf
systemctl disable --now zdos-uptime.timer 2>/dev/null || true
nginx -t && systemctl reload nginx
echo "rollback F0 completato ($BK). Il certificato zdos-relaunch resta (innocuo); il servizio zdos-pay/zdesk si gestisce col rollback F1."
RB
chmod 755 "$BK/rollback.sh"

echo "[1] legale index + hub"
install -m 644 -o www-data -g www-data "$ST/www/zdos-sales/legale/index.html" /var/www/zdos-sales/legale/index.html
install -m 644 -o www-data -g www-data "$ST/www/x-zdos-portal/index.html" /var/www/x-zdos-portal/current/index.html

echo "[2] uptime"
install -m 755 "$ST/bin/zdos-uptime.sh" /usr/local/sbin/zdos-uptime.sh
install -m 644 "$ST/systemd/zdos-uptime.service" /etc/systemd/system/zdos-uptime.service
install -m 644 "$ST/systemd/zdos-uptime.timer" /etc/systemd/system/zdos-uptime.timer
install -m 644 "$ST/systemd/zdos-uptime.logrotate" /etc/logrotate.d/zdos-uptime
install -d -m 755 -o root -g root /var/www/zdos-status

echo "[3] nginx: porta 80 per i sottodomini, poi certificato"
install -m 644 "$ST/nginx/zdos-pay-api.conf" /etc/nginx/snippets/zdos-pay-api.conf
install -m 644 "$ST/nginx/zdos-restore-xzdos.conf" /etc/nginx/snippets/zdos-restore-xzdos.conf
install -m 644 "$ST/nginx/x-zdos.conf" /etc/nginx/sites-available/x-zdos.conf
install -m 644 "$ST/nginx/zdos-relaunch-80.conf" /etc/nginx/sites-available/zdos-relaunch-80.conf
install -m 644 "$ST/nginx/zdos-relaunch-443.conf" /etc/nginx/sites-available/zdos-relaunch-443.conf
ln -sfn /etc/nginx/sites-available/zdos-relaunch-80.conf /etc/nginx/sites-enabled/zdos-relaunch-80.conf
if ! nginx -t 2>"$BK/nginx-t.log"; then cat "$BK/nginx-t.log"; bash "$BK/rollback.sh"; exit 1; fi
systemctl reload nginx
if [ ! -e /etc/letsencrypt/live/zdos-relaunch/fullchain.pem ]; then
  certbot certonly --webroot -w /var/www/letsencrypt --cert-name zdos-relaunch -d velvet.x-zdos.it -d quest.x-zdos.it -d agency.x-zdos.it -d api.x-zdos.it --non-interactive --agree-tos --keep-until-expiring -q
fi
ln -sfn /etc/nginx/sites-available/zdos-relaunch-443.conf /etc/nginx/sites-enabled/zdos-relaunch-443.conf
if ! nginx -t 2>"$BK/nginx-t.log"; then cat "$BK/nginx-t.log"; bash "$BK/rollback.sh"; exit 1; fi
systemctl reload nginx
systemctl daemon-reload
systemctl enable --now zdos-uptime.timer
systemctl start zdos-uptime.service || true
echo "ok F0: backup $BK"
