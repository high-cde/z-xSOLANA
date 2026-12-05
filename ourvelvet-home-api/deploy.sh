#!/usr/bin/env bash
# DSN-X 2026-12-05: API della home OurVelvet + pulizia chiamate velvet-ai/monetary. Eseguire da $PWD come root.
set -euo pipefail
TS=$(date +%Y%m%d-%H%M%S); B=/var/backups/home-api-$TS
mkdir -p "$B/files"
cp -a /etc/nginx/sites-available/ourvelvet.conf "$B/files/ourvelvet.conf"
cp -a /var/www/ourvelvet/index.html "$B/files/ov-index.html"
cp -a /var/www/ourvelvet/assets/home-completa.html "$B/files/home-completa.html"
cp -a /var/www/ourvelvet/creator-hub/creator.js "$B/files/creator.js"
[[ -f /etc/nginx/snippets/ov-home-api.conf ]] && cp -a /etc/nginx/snippets/ov-home-api.conf "$B/files/ov-home-api.conf" || true
[[ -f /etc/systemd/system/ov-home-api.service ]] && cp -a /etc/systemd/system/ov-home-api.service "$B/files/ov-home-api.service" || true
[[ -d /opt/ov-home-api ]] && tar czf "$B/files/ov-home-api.tgz" -C /opt ov-home-api || true
cat > "$B/rollback.sh" <<RB
#!/usr/bin/env bash
set -euo pipefail
D="$B/files"
systemctl stop ov-home-api 2>/dev/null || true
systemctl disable ov-home-api 2>/dev/null || true
rm -f /etc/systemd/system/ov-home-api.service
systemctl daemon-reload
if [[ -f \$D/ov-home-api.conf ]]; then cp -a "\$D/ov-home-api.conf" /etc/nginx/snippets/ov-home-api.conf
else rm -f /etc/nginx/snippets/ov-home-api.conf; fi
cp -a "\$D/ourvelvet.conf" /etc/nginx/sites-available/ourvelvet.conf
cp -a "\$D/ov-index.html" /var/www/ourvelvet/index.html
cp -a "\$D/home-completa.html" /var/www/ourvelvet/assets/home-completa.html
cp -a "\$D/creator.js" /var/www/ourvelvet/creator-hub/creator.js
if [[ -f \$D/ov-home-api.tgz ]]; then rm -rf /opt/ov-home-api; tar xzf \$D/ov-home-api.tgz -C /opt; fi
nginx -t && systemctl reload nginx
echo "Rollback completato."
RB
chmod +x "$B/rollback.sh"
echo "$B" > /var/backups/home-api-LAST

install -d -o www-data -g www-data -m 755 /opt/ov-home-api
install -o root -g www-data -m 644 service/server.mjs /opt/ov-home-api/server.mjs
install -m 644 systemd/ov-home-api.service /etc/systemd/system/ov-home-api.service
install -m 644 nginx/ov-home-api.conf /etc/nginx/snippets/ov-home-api.conf
install -o www-data -g www-data -m 644 live/ourvelvet/index.html /var/www/ourvelvet/index.html
install -o www-data -g www-data -m 644 live/ourvelvet/assets/home-completa.html /var/www/ourvelvet/assets/home-completa.html
install -o www-data -g www-data -m 644 live/creator-hub/creator.js /var/www/ourvelvet/creator-hub/creator.js
if ! grep -q "ov-home-api.conf" /etc/nginx/sites-available/ourvelvet.conf; then
  sed -i 's#^\(\s*\)include /etc/nginx/snippets/ov-hub-complete.conf;#\1include /etc/nginx/snippets/ov-home-api.conf;\n&#' /etc/nginx/sites-available/ourvelvet.conf
fi
nginx -t
systemctl daemon-reload
systemctl enable --now ov-home-api
sleep 1
systemctl is-active ov-home-api
systemctl reload nginx
echo "OK. Rollback: bash $B/rollback.sh"
